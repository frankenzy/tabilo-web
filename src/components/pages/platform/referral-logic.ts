import type { InfluencerStatus, Payout, PayoutStatus, PaymentMethod, ReferralCode, ReferralSettings, ReferralSource, ReferralStatus } from '@/contracts';
import { percent } from '@/utils/referral';

export const REFERRALS_KEY = ['platform', 'referrals'] as const;

type Tone = 'neutral' | 'wait' | 'late' | 'progress' | 'done' | 'muted';

export const MOBILE_MONEY: PaymentMethod[] = ['wave', 'orange_money', 'mtn_momo', 'moov_money'];

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  signed_up: 'Inscrit',
  active: 'Payant',
  ended: 'Terminé',
  under_review: 'À vérifier',
  rejected: 'Refusé',
};
export const REFERRAL_STATUS_TONES: Record<ReferralStatus, Tone> = { signed_up: 'progress', active: 'done', ended: 'muted', under_review: 'wait', rejected: 'late' };

export const SOURCE_LABELS: Record<ReferralSource, string> = { link: 'par lien', typed_code: 'code tapé', admin: 'rattaché à la main' };

export const INFLUENCER_STATUS_LABELS: Record<InfluencerStatus, string> = { pending: 'En attente', active: 'Actif', suspended: 'Suspendu', rejected: 'Refusé' };

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = { draft: 'À valider', approved: 'À envoyer', paid: 'Versé', failed: 'Échoué' };
export const PAYOUT_STATUS_TONES: Record<PayoutStatus, Tone> = { draft: 'wait', approved: 'progress', paid: 'done', failed: 'late' };

export const referralLink = (origin: string, code: string) => `${origin}/p/${code}`;

const CODE_MIN_LENGTH = 4;
const CODE_MAX_LENGTH = 12;

/** Spec 059, R24 : le nombre du code est la réduction que lit le restaurant, pas la commission. */
export function suggestCode(name: string, discountRateBps: number, takenCodes: ReadonlySet<string>): string {
  const stem = name.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!stem) return '';
  const discount = discountRateBps > 0 && discountRateBps % 100 === 0 ? String(discountRateBps / 100) : '';
  for (let attempt = 1; ; attempt++) {
    const ending = attempt === 1 ? discount : `${discount}${attempt}`;
    const code = stem.slice(0, CODE_MAX_LENGTH - ending.length) + ending;
    if (code.length >= CODE_MIN_LENGTH && !takenCodes.has(code)) return code;
  }
}

export function shareMessage(
  influencerName: string,
  code: Pick<ReferralCode, 'code' | 'customRateBps' | 'customDurationMonths'>,
  link: string,
  settings: Pick<ReferralSettings, 'rateBps' | 'durationMonths' | 'discountRateBps'>,
): string {
  const lines = [`Bonjour ${influencerName}, voici votre code TABILO : ${code.code}`, `Votre lien à partager : ${link}`];
  if (settings.discountRateBps > 0) lines.push(`Un restaurant qui s’inscrit avec ce code a ${percent(settings.discountRateBps)} de réduction sur son premier paiement.`);
  lines.push(`Vous gagnez ${percent(code.customRateBps ?? settings.rateBps)} de ses paiements pendant ${code.customDurationMonths ?? settings.durationMonths} mois.`);
  return lines.join('\n\n');
}

const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function payoutObstacle(payout: Pick<Payout, 'status' | 'influencerActive' | 'blockedUntil'>): string | null {
  if (payout.status === 'paid') return null;
  if (!payout.influencerActive) return 'Influenceur suspendu';
  if (payout.blockedUntil) return `Numéro changé récemment, bloqué jusqu’au ${dayFormat.format(new Date(payout.blockedUntil))}`;
  return null;
}
