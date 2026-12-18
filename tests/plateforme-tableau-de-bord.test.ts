import { describe, expect, it } from 'vitest';
import {
  conversionRate, monthLabel, todoDetail, todoMessage, trendPercent, whatsappUrl,
} from '@/components/pages/platform/platform-dashboard-logic';
import type { PlatformTodoItem } from '@/contracts';

const item = (patch: Partial<PlatformTodoItem>): PlatformTodoItem => ({
  tenantId: 't1', name: 'Chez Tantie Awa', reason: 'past_due', days: 3, daysBeforeSuspension: 4, phone: '07 07 07 07 07', ...patch,
});

describe('Spec 050 — tableau de bord de la plateforme', () => {
  it('CA-050-07 — un numéro ivoirien à 10 chiffres reçoit l’indicatif 225, le message est encodé', () => {
    const url = whatsappUrl('07 07 07 07 07', 'Bonjour à vous');
    expect(url).toBe('https://wa.me/2250707070707?text=Bonjour%20%C3%A0%20vous');
    expect(whatsappUrl('+225 07 07 07 07 07', 'x')).toContain('wa.me/2250707070707');
    expect(whatsappUrl('00225 0707070707', 'x')).toContain('wa.me/2250707070707');
  });

  it('CA-050-07 — sans numéro utilisable, pas de lien', () => {
    expect(whatsappUrl(null, 'x')).toBeNull();
    expect(whatsappUrl('12 34', 'x')).toBeNull();
  });

  it('CA-050-07 — le message dépend du motif', () => {
    expect(todoMessage(item({}))).toContain('arrivé à échéance il y a 3 jours');
    expect(todoMessage(item({ reason: 'trial_ending', days: 2 }))).toContain('L’essai de Chez Tantie Awa se termine dans 2 jours');
    expect(todoMessage(item({ reason: 'inactive', days: 16 }))).toContain('depuis 16 jours');
  });

  it('CA-050-06 — chaque motif se lit en une ligne', () => {
    expect(todoDetail(item({}))).toBe('Échéance dépassée de 3 jours, suspension dans 4 jours');
    expect(todoDetail(item({ daysBeforeSuspension: 0 }))).toBe('Échéance dépassée de 3 jours, suspension aujourd’hui');
    expect(todoDetail(item({ reason: 'trial_ending', days: 1 }))).toBe('L’essai se termine dans 1 jour');
    expect(todoDetail(item({ reason: 'near_limit', days: 0, limit: { kind: 'tables', used: 14, max: 15 } }))).toBe('14 tables sur 15 permis par sa formule');
  });

  it('CA-050-02 — évolution et conversion, sans base de comparaison', () => {
    expect(trendPercent(420_000, 380_000)).toBe(11);
    expect(trendPercent(1000, 0)).toBeNull();
    expect(conversionRate({ ended: 4, converted: 3 })).toBe(75);
    expect(conversionRate({ ended: 0, converted: 0 })).toBeNull();
    expect(monthLabel('2026-03')).toBe('mars');
  });
});
