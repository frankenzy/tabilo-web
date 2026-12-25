import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { payoutObstacle, referralLink } from '@/components/pages/platform/referral-logic';
import { influencerSchema, referralCodeSchema, referralSettingsSchema } from '@/contracts';
import { applyLinkMemory, forgetLink, percent, rateOf, referralEntry, rememberedLink, rememberLink } from '@/utils/referral';

const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 1);

describe('Spec 059 — parrainage', () => {
  beforeEach(() => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('CA-059-03 — le lien mène à l’inscription avec le code', async () => {
    expect(await nextConfig.redirects!()).toContainEqual({ source: '/p/:code', destination: '/inscription?code=:code', permanent: false });
    expect(referralLink('https://tabilo.ci', 'AWA20')).toBe('https://tabilo.ci/p/AWA20');
  });

  it('CA-059-03 — le code est gardé 30 jours, pas plus', () => {
    rememberLink('awa20', NOW);
    expect(rememberedLink(NOW + 7 * DAY)?.code).toBe('AWA20');
    expect(rememberedLink(NOW + 30 * DAY)).toBeNull();
  });

  it('CA-059-03 — la durée réglée dans la console s’applique au lien déjà cliqué', () => {
    rememberLink('AWA20', NOW);
    applyLinkMemory(rememberedLink(NOW)!, 10);
    expect(rememberedLink(NOW + 9 * DAY)?.code).toBe('AWA20');
    expect(rememberedLink(NOW + 10 * DAY)).toBeNull();
  });

  it('le dernier lien cliqué remplace le précédent, un contenu illisible est ignoré', () => {
    rememberLink('AWA20', NOW);
    rememberLink('KOFFI', NOW);
    expect(rememberedLink(NOW)?.code).toBe('KOFFI');
    forgetLink();
    expect(rememberedLink(NOW)).toBeNull();
    localStorage.setItem('tabilo.referral', '{"code":');
    expect(rememberedLink(NOW)).toBeNull();
  });

  it('CA-059-04 — un code tapé passe avant le lien cliqué', () => {
    rememberLink('AWA20', NOW);
    const link = rememberedLink(NOW);
    expect(referralEntry('AWA20', link)).toEqual({ referralCode: 'AWA20', referralSource: 'link' });
    expect(referralEntry(' koffi ', link)).toEqual({ referralCode: 'KOFFI', referralSource: 'typed_code' });
    expect(referralEntry('  ', link)).toBeNull();
  });

  it('CA-059-08 — même réduction que l’API', () => {
    expect(rateOf(35_000, 1000)).toBe(3500);
    expect(rateOf(999, 1000)).toBe(99);
    expect(percent(1000)).toBe('10 %');
  });

  it('CA-059-23 — un numéro changé ou une suspension empêche le versement', () => {
    const payout = { status: 'draft', influencerActive: true, blockedUntil: null } as const;
    expect(payoutObstacle(payout)).toBeNull();
    expect(payoutObstacle({ ...payout, blockedUntil: '2027-01-08T00:00:00.000Z' })).toContain('8 janvier');
    expect(payoutObstacle({ ...payout, influencerActive: false })).toBe('Influenceur suspendu');
    expect(payoutObstacle({ ...payout, status: 'paid', influencerActive: false })).toBeNull();
  });

  it('lit les saisies de la console', () => {
    expect(referralCodeSchema.parse({ code: ' awa20 ', label: '', customRateBps: '12,5', customDurationMonths: '', expiresAt: '' })).toEqual({ code: 'AWA20', customRateBps: 1250 });
    expect(referralCodeSchema.safeParse({ code: 'AWA-20', label: '' }).success).toBe(false);
    expect(influencerSchema.parse({
      fullName: 'Awa Koné', displayName: 'Awa', phone: '+2250708091011', email: '', socials: '', payoutOperator: 'wave', payoutPhone: '07 08 09 10 11', payoutName: 'Awa Koné',
    })).toMatchObject({ phone: '0708091011', payoutPhone: '0708091011' });
    const settings = { rateBps: '20', durationMonths: '12', discountRateBps: '10', withholdingRateBps: '2', linkMemoryDays: '30', holdDays: '14', minPayoutMinor: '5 000' };
    expect(referralSettingsSchema.parse(settings)).toMatchObject({ rateBps: 2000, withholdingRateBps: 200, minPayoutMinor: 5000 });
    expect(referralSettingsSchema.safeParse({ ...settings, rateBps: '60' }).success).toBe(false);
  });
});
