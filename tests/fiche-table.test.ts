import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RequestCard } from '@/components/pages/requests/request-card';
import type { ServiceRequest } from '@/contracts';

vi.mock('@/hooks/use-establishment', async (importActual) => ({
  ...(await importActual<typeof import('@/hooks/use-establishment')>()),
  useEstablishmentId: () => 'e1',
}));

const NOW = Date.parse('2026-12-12T12:00:00Z');
const viewer = { id: 'gerant', can: () => true };

const lateOrder = (extra: Partial<ServiceRequest> = {}): ServiceRequest =>
  ({
    id: 'r1',
    status: 'pending',
    priority: 'normal',
    source: 'customer',
    note: null,
    quantity: null,
    type: { id: 'order', label: 'Commande', icon: 'utensils', kind: 'order' },
    table: { id: 't2', label: '2' },
    area: { id: 'a', name: 'Terrasse' },
    items: [{ menuItemId: 'garba', name: 'Garba', quantity: 1, unitPriceMinor: 1500 }],
    totalMinor: 1500,
    createdAt: new Date(NOW - 600_000).toISOString(),
    dueAt: new Date(NOW - 60_000).toISOString(),
    assignee: null,
    escalationStatus: 'none',
    marker: 2,
    ...extra,
  }) as ServiceRequest;

function render(request: ServiceRequest, inTableWindow: boolean): string {
  const card = createElement(RequestCard, { request, now: NOW, viewer, busy: false, onAction: () => {}, onDialog: () => {}, inTableWindow });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, card));
}

const visibleText = (html: string) => html.replace(/<[^>]+>/g, ' ');

/** Spec 020, R3 révisée le 2026-12-12 (specs/020-fiche-table/spec.md). */
describe('Spec 020 — carte dans la fenêtre de table', () => {
  it('CA-020-06 — la carte ne répète ni la table ni la zone, montre le repère et un chronomètre rouge', () => {
    const html = render(lateOrder(), true);
    expect(visibleText(html)).not.toMatch(/\b2\b|Terrasse|En retard/);
    expect(html).toContain('Repère :');
    expect(html).toMatch(/bg-late text-white[^>]*><span[^>]*aria-label="Ancienneté">10:00/);
    expect(html).toMatch(/aria-label="Table 2, Commande, [^"]*en retard/);
  });

  it('CA-020-06 — une demande du personnel, sans repère, montre le pictogramme de son type à gauche', () => {
    const html = render(lateOrder({ marker: null, source: 'staff' }), true);
    expect(html).not.toContain('Repère :');
    expect(html).toContain('size-14 place-items-center rounded-full bg-sunken');
  });

  it('CA-020-06 — dans la liste du tableau de bord, la carte garde la table et la zone', () => {
    const text = visibleText(render(lateOrder(), false));
    expect(text).toMatch(/\b2\b/);
    expect(text).toContain('Terrasse');
  });
});
