import { describe, expect, it } from 'vitest';
import { accountBanner, daysLeft, firstPaymentSaving, hasFeature, paymentMessage, whatsappLink } from '@/components/pages/subscription/subscription-logic';
import { visibleNav } from '@/components/layouts/navigation';
import type { AccountInfo } from '@/contracts';

/** Specs 034 et 035 — cadenas, bandeaux d'échéance, accès à la page « Abonnement ». */

const now = Date.parse('2026-12-01T10:00:00Z');
const account = (extra: Partial<AccountInfo> = {}): AccountInfo => ({
  plan: 'pro', planName: 'Pro', state: 'trial', paidUntil: '2026-12-08T10:00:00Z', graceUntil: '2026-12-15T10:00:00Z',
  features: ['bundles', 'promotions', 'yearly_stats', 'custom_roles'], contact: '+225 05 84 77 73 67', ...extra,
});

describe('Specs 034 et 035 — abonnement', () => {
  it('CA-034-04 — un module hors formule est fermé ; sans information, rien n’est fermé', () => {
    expect(hasFeature(account({ plan: 'essentiel', features: [] }), 'bundles')).toBe(false);
    expect(hasFeature(account(), 'bundles')).toBe(true);
    expect(hasFeature(undefined, 'bundles')).toBe(true);
  });

  it('CA-035-02 — bandeau 7 jours avant : dates pour le propriétaire, message générique pour l’équipe', () => {
    expect(daysLeft('2026-12-08T10:00:00Z', now)).toBe(7);
    const owner = accountBanner(account(), true, now);
    expect(owner).toMatchObject({ tone: 'warn' });
    expect(owner?.title).toContain('8 décembre');
    expect(owner?.detail).toContain('+225 05 84 77 73 67');
    expect(accountBanner(account(), false, now)?.title).toBe('Abonnement à renouveler : voir le responsable.');
    expect(accountBanner(account({ state: 'active', paidUntil: '2027-01-08T10:00:00Z' }), true, now)).toBeNull();
  });

  it('CA-035-03 — en retard : bandeau rouge avec la date d’arrêt ; suspendu : bandeau rouge', () => {
    expect(accountBanner(account({ state: 'past_due' }), true, now)).toMatchObject({ tone: 'danger' });
    expect(accountBanner(account({ state: 'past_due' }), true, now)?.title).toContain('15 décembre');
    expect(accountBanner(account({ state: 'suspended' }), false, now)).toMatchObject({ tone: 'danger' });
  });

  it('CA-070-09 — essai : commandes utilisées, limite atteinte, numéro déjà utilisé', () => {
    expect(accountBanner(account({ trialOrders: { used: 4, max: 10 } }), true, now)?.title).toBe('Essai : 4/10 commandes, fin le 8 décembre.');
    expect(accountBanner(account({ trialOrders: { used: 10, max: 10 } }), true, now)).toMatchObject({ tone: 'danger', title: 'Vos 10 commandes d’essai sont passées. Choisissez une formule ou un pass.' });
    expect(accountBanner(account({ state: 'suspended', trialOrders: { used: 0, max: 0 } }), true, now)?.title).toBe('Ce numéro a déjà eu un essai gratuit. Choisissez une formule ou un pass.');
    expect(accountBanner(account({ trialOrders: { used: 10, max: 10 } }), false, now)?.title).toBe('Abonnement à renouveler : voir le responsable.');
  });

  it('CA-034-06 — « Abonnement » dans le menu du seul propriétaire ; lien WhatsApp', () => {
    expect(visibleNav(['roles.manage']).map((item) => item.label)).toContain('Abonnement');
    expect(visibleNav(['establishment.update', 'analytics.read']).map((item) => item.label)).not.toContain('Abonnement');
    expect(whatsappLink('+225 05 84 77 73 67')).toBe('https://wa.me/2250584777367');
  });

  it('CA-059-33 — économie du premier paiement, sur toute la durée payée', () => {
    const available = { referralBenefit: { status: 'available', code: 'AWA10', discountRateBps: 1000 } } as const;
    expect(firstPaymentSaving(available, 35_000, 1)).toBe(3_500);
    expect(firstPaymentSaving(available, 35_000, 12)).toBe(42_000);
    expect(firstPaymentSaving({ referralBenefit: { status: 'under_review', code: 'AWA10' } }, 35_000, 1)).toBe(0);
    expect(firstPaymentSaving({ referralBenefit: null }, 35_000, 1)).toBe(0);
  });

  it('CA-059-34 — message WhatsApp avec le compte, la formule et le code, seulement s’il y a un avantage', () => {
    const account = { tenantName: 'Chez Koffi', planName: 'Pro' };
    const message = paymentMessage({ ...account, referralBenefit: { status: 'available', code: 'AWA10', discountRateBps: 1000 } });
    for (const detail of ['Chez Koffi', 'Pro', 'AWA10']) expect(message).toContain(detail);
    expect(whatsappLink('+225 05 84 77 73 67', message)).toMatch(/^https:\/\/wa\.me\/2250584777367\?text=.*AWA10/);
    expect(paymentMessage({ ...account, referralBenefit: null })).toBeUndefined();
  });
});
