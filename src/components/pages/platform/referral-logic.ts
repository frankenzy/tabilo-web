import type { InfluencerStatus, Payout, PayoutStatus, PaymentMethod, ReferralSource, ReferralStatus } from '@/contracts';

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

const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function payoutObstacle(payout: Pick<Payout, 'status' | 'influencerActive' | 'blockedUntil'>): string | null {
  if (payout.status === 'paid') return null;
  if (!payout.influencerActive) return 'Influenceur suspendu';
  if (payout.blockedUntil) return `Numéro changé récemment, bloqué jusqu’au ${dayFormat.format(new Date(payout.blockedUntil))}`;
  return null;
}
