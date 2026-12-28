import { describe, expect, it } from 'vitest';
import { eventBanner, fromDateInput, offerLines, timeLeft, toDateInput } from '@/components/pages/event-pass/event-pass-logic';
import { collectedDetail } from '@/components/pages/platform/finance-logic';
import type { EventPass } from '@/contracts';

const pass = {
  id: 'p', offerKey: 'EVENEMENT_25', name: 'Événement 25', priceMinor: 5000, maxTables: 25, maxStaff: 5, durationHours: 48, status: 'active',
  desiredStartAt: '2027-01-02T18:00:00.000Z', startsAt: '2027-01-02T18:00:00.000Z', endsAt: '2027-01-04T18:00:00.000Z', cancelReason: null, createdAt: '2027-01-01T00:00:00.000Z',
} satisfies EventPass;
const at = (iso: string) => Date.parse(iso);

describe('Spec 069 — pass Événement', () => {
  it('R15 — l’heure saisie est celle d’Abidjan, donc UTC', () => {
    expect(fromDateInput('2027-01-02T18:00')).toBe('2027-01-02T18:00:00.000Z');
    expect(toDateInput(at(pass.startsAt))).toBe('2027-01-02T18:00');
  });

  it('CA-069-20 — le bandeau dit où en est le pass', () => {
    expect(eventBanner('preparing', { ...pass, startsAt: null, endsAt: null }, 0)).toEqual({ tone: 'warn', text: 'Paiement du pass attendu. Les commandes sont fermées.' });
    expect(eventBanner('preparing', pass, 0).text).toBe('Les commandes ouvrent samedi 2 janvier à 18:00.');
    expect(eventBanner('open', pass, at('2027-01-03T18:00:00Z'))).toEqual({ tone: 'info', text: 'Événement en cours, encore 24 h 00.' });
    expect(eventBanner('open', pass, at('2027-01-04T12:00:00Z')).tone).toBe('warn');
    expect(eventBanner('closing', pass, at('2027-01-04T18:30:00Z')).text).toBe('Commandes arrêtées. Encaissez avant lundi 4 janvier à 20:00.');
    expect(eventBanner('paused', null, 0).tone).toBe('danger');
  });

  it('R1 — le contenu et le temps restant se lisent en clair', () => {
    expect(offerLines(pass)).toEqual(['25 tables', '5 personnes, propriétaire compris', '48 heures']);
    expect(timeLeft(pass.endsAt, at('2027-01-04T17:15:00Z'))).toBe('45 min');
    expect(timeLeft(pass.endsAt, at('2027-01-05T00:00:00Z'))).toBe('0 min');
  });

  it('CA-069-16 — l’encaissé distingue les pass', () => {
    expect(collectedDetail({ subscriptionsMinor: 1, eventsMinor: 0, otherMinor: 0, totalMinor: 1 })).toBe('abonnements');
    expect(collectedDetail({ subscriptionsMinor: 0, eventsMinor: 5000, otherMinor: 0, totalMinor: 5000 })).toMatch(/^dont 5.000.*de pass Événement$/);
  });
});
