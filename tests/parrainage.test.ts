import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { whatsappUrl } from '@/components/pages/platform/platform-dashboard-logic';
import { payoutObstacle, referralLink, shareMessage, suggestCode } from '@/components/pages/platform/referral-logic';
import { influencerSchema, newInfluencerSchema, referralCodeSchema, referralSettingsSchema } from '@/contracts';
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

  const creation = {
    displayName: 'Awa', fullName: 'Awa Koné', phone: '01 01 01 01 01', payoutOperator: 'wave', code: 'AWA10',
    payoutPhone: '', payoutName: '', email: '', socials: '', customRateBps: '', customDurationMonths: '', expiresAt: '',
  };

  it('CA-059-27 et CA-059-30 — compte de versement repris du téléphone, sauf compte différent', () => {
    expect(newInfluencerSchema.parse(creation)).toMatchObject({ payoutPhone: '0101010101', payoutName: 'Awa Koné', firstCode: { code: 'AWA10' } });
    expect(newInfluencerSchema.parse({ ...creation, payoutPhone: '0505050505', payoutName: 'Yao Koné' })).toMatchObject({ phone: '0101010101', payoutPhone: '0505050505', payoutName: 'Yao Koné' });
  });

  it('CA-059-29 — code proposé d’après le nom et la réduction', () => {
    expect(suggestCode('Awa Koné', 1000, new Set())).toBe('AWAKONE10');
    expect(suggestCode('Awa Koné', 1000, new Set(['AWAKONE10']))).toBe('AWAKONE102');
    expect(suggestCode('Mariam la Gourmande', 1000, new Set())).toBe('MARIAMLAGO10');
    expect(suggestCode('Awa', 0, new Set())).toBe('AWA2');
    expect(suggestCode(' ', 1000, new Set())).toBe('');
  });

  it('CA-059-31 — message WhatsApp avec les conditions du code', () => {
    const settings = { rateBps: 2000, durationMonths: 12, discountRateBps: 1000 };
    const general = shareMessage('Awa', { code: 'AWA10', customRateBps: null, customDurationMonths: null }, 'https://tabilo.ci/p/AWA10', settings);
    expect(general).toContain('https://tabilo.ci/p/AWA10');
    expect(general).toContain('10 % de réduction');
    expect(general).toContain('20 % de ses paiements pendant 12 mois');
    expect(shareMessage('Awa', { code: 'AWA10', customRateBps: 2500, customDurationMonths: 6 }, '', settings)).toContain('25 % de ses paiements pendant 6 mois');
    expect(whatsappUrl('+2250101010101', general)).toMatch(/^https:\/\/wa\.me\/2250101010101\?text=/);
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
