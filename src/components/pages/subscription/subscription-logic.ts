import type { AccountInfo, AccountState, PaymentMethod, PlanFeature, SubscriptionOverview } from '@/contracts';
import { rateOf } from '@/utils/referral';

/** Specs 034 à 037 : logique pure de l'abonnement côté interface (testée sans navigateur). */

export const STATE_LABELS: Record<AccountState, string> = {
  trial: 'Essai',
  active: 'Actif',
  past_due: 'En retard',
  suspended: 'Suspendu',
};

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  orange_money: 'Orange Money',
  mtn_momo: 'MTN MoMo',
  moov_money: 'Moov Money',
  wave: 'Wave',
  bank_transfer: 'Virement',
};

const DAY_MS = 86_400_000;

/** Jours restants avant une date (arrondi au-dessus, jamais négatif). */
export function daysLeft(iso: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / DAY_MS));
}

/** Spec 034, R4 et R7 : un module est compris ; sans information d'abonnement (API plus ancienne), rien n'est fermé. */
export function hasFeature(account: AccountInfo | undefined, feature: PlanFeature): boolean {
  return !account || account.features.includes(feature);
}

/** Spec 034, R7 et spec 051, R1 : la formule qui comprend un module, telle que le catalogue la nomme. */
export function featurePlanName(account: AccountInfo | undefined, feature: PlanFeature): string {
  return account?.featurePlans?.[feature] ?? 'supérieure';
}

export type Banner = { tone: 'info' | 'warn' | 'danger'; title: string; detail: string | null } | null;

function endingTitle({ state, trialOrders }: AccountInfo, end: string): string {
  if (state !== 'trial') return `Votre abonnement se termine le ${end}.`;
  return trialOrders ? `Essai : ${trialOrders.used}/${trialOrders.max} commandes, fin le ${end}.` : `Votre essai se termine le ${end}.`;
}

/**
 * Spec 035, R5 : bandeau de l'espace pro. 7 jours avant l'échéance (ambre), pendant la grâce (rouge), suspendu (rouge).
 * Le propriétaire voit les dates ; l'équipe voit un message générique.
 */
export function accountBanner(account: AccountInfo | undefined, owner: boolean, now: number): Banner {
  if (!account) return null;
  const date = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(iso));
  const generic = 'Abonnement à renouveler : voir le responsable.';
  const trial = account.trialOrders;
  if (trial && trial.used >= trial.max) {
    const reached = trial.max === 0 ? 'Ce numéro a déjà eu un essai gratuit.' : `Vos ${trial.max} commandes d’essai sont passées.`;
    return { tone: 'danger', title: owner ? `${reached} Choisissez une formule ou un pass.` : generic, detail: null };
  }
  if (account.state === 'suspended') {
    return { tone: 'danger', title: owner ? 'TABILO est suspendu' : 'TABILO est suspendu', detail: owner ? `Réglez votre abonnement pour tout rouvrir. WhatsApp : ${account.contact}` : generic };
  }
  if (account.state === 'past_due') {
    return {
      tone: 'danger',
      title: owner ? `Paiement attendu. Sans paiement, TABILO s’arrête le ${date(account.graceUntil)}.` : generic,
      detail: owner ? `WhatsApp TABILO : ${account.contact}` : null,
    };
  }
  const left = daysLeft(account.paidUntil, now);
  if (left > 7) return null;
  if (!owner) return { tone: 'warn', title: generic, detail: null };
  return {
    tone: 'warn',
    title: endingTitle(account, date(account.paidUntil)),
    detail: `Contactez TABILO pour continuer. WhatsApp : ${account.contact}`,
  };
}

/** Lien WhatsApp à partir du numéro affiché (+225 05 84 77 73 67 → wa.me/2250584777367). */
export function whatsappLink(contact: string, message?: string): string {
  const conversation = `https://wa.me/${contact.replace(/\D/g, '')}`;
  return message ? `${conversation}?text=${encodeURIComponent(message)}` : conversation;
}

type BenefitSource = Pick<SubscriptionOverview, 'referralBenefit'>;

/** Spec 059, R27 et R28 : économie au premier paiement, 0 sans avantage disponible. */
export function firstPaymentSaving({ referralBenefit }: BenefitSource, monthlyPriceMinor: number, months: number): number {
  return referralBenefit?.status === 'available' ? rateOf(monthlyPriceMinor * months, referralBenefit.discountRateBps) : 0;
}

/** Spec 059, R29. */
export function paymentMessage({ referralBenefit, tenantName, planName }: BenefitSource & Pick<SubscriptionOverview, 'tenantName' | 'planName'>): string | undefined {
  if (referralBenefit?.status !== 'available') return undefined;
  return `Bonjour, je souhaite payer l’abonnement de ${tenantName} (formule ${planName}) avec mon code de parrainage ${referralBenefit.code}.`;
}
