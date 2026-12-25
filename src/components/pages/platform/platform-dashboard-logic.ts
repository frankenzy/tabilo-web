import type { PlatformTodoItem, PlatformTodoReason } from '@/contracts';

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;
const inDays = (days: number) => (days <= 0 ? 'aujourd’hui' : `dans ${plural(days, 'jour')}`);

const LIMIT_WORDS: Record<NonNullable<PlatformTodoItem['limit']>['kind'], string> = {
  establishments: 'établissements',
  tables: 'tables',
  staff: 'membres d’équipe',
};

export const TODO_TITLES: Record<PlatformTodoReason, string> = {
  past_due: 'En retard',
  trial_ending: 'Fin d’essai',
  renewal_due: 'Échéance proche',
  inactive: 'Inactif',
  near_limit: 'Limite proche',
};

/** Spec 050, R5 : ce qui motive la relance, en une ligne. */
export function todoDetail(item: PlatformTodoItem): string {
  switch (item.reason) {
    case 'past_due': {
      const left = item.daysBeforeSuspension ?? 0;
      return `Échéance dépassée de ${plural(item.days, 'jour')}, suspension ${inDays(left)}`;
    }
    case 'trial_ending':
      return `L’essai se termine ${inDays(item.days)}`;
    case 'renewal_due':
      return `L’abonnement arrive à échéance ${inDays(item.days)}`;
    case 'inactive':
      return `Aucune commande depuis ${plural(item.days, 'jour')}`;
    case 'near_limit':
      return item.limit ? `${item.limit.used} ${LIMIT_WORDS[item.limit.kind]} sur ${item.limit.max} permis par sa formule` : '';
  }
}

/** Spec 050, R6 : message pré-rempli selon le motif. */
export function todoMessage(item: PlatformTodoItem): string {
  const hello = 'Bonjour, ici l’équipe TABILO.';
  switch (item.reason) {
    case 'past_due':
      return `${hello} L’abonnement de ${item.name} est arrivé à échéance il y a ${plural(item.days, 'jour')}. Pour garder TABILO actif, vous pouvez régler par Wave, Orange Money, MTN, Moov ou en espèces. Merci !`;
    case 'trial_ending':
      return `${hello} L’essai de ${item.name} se termine ${inDays(item.days)}. Voulez-vous que nous activions votre abonnement ?`;
    case 'renewal_due':
      return `${hello} L’abonnement de ${item.name} arrive à échéance ${inDays(item.days)}. Voulez-vous le renouveler ?`;
    case 'inactive':
      return `${hello} Nous n’avons vu aucune commande chez ${item.name} depuis ${plural(item.days, 'jour')}. Pouvons-nous vous aider ?`;
    case 'near_limit':
      return `${hello} ${item.name} utilise ${todoDetail(item)}. La formule supérieure vous permet d’aller plus loin : voulez-vous en parler ?`;
  }
}

/**
 * Lien `wa.me` : chiffres seuls, indicatif international. Un numéro ivoirien à 10 chiffres reçoit l'indicatif 225.
 * `null` si le numéro est inutilisable.
 */
export function whatsappUrl(phone: string | null, text: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10) digits = `225${digits}`;
  if (digits.length < 11) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Évolution en pourcentage, `null` sans base de comparaison. */
export function trendPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function conversionRate(conversion: { ended: number; converted: number }): number | null {
  return conversion.ended === 0 ? null : Math.round((conversion.converted / conversion.ended) * 100);
}

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** « 2026-03 » → « mars ». */
export const monthLabel = (month: string) => monthFormat.format(new Date(`${month}-01T00:00:00Z`));
/** « 2026-03-07 » → « 7 mars ». */
export const dayLabel = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));

export const ACTION_LABELS: Record<string, string> = {
  'platform.plan_changed': 'Formule changée',
  'platform.extended': 'Échéance prolongée',
  'platform.suspended': 'Compte suspendu',
  'platform.reactivated': 'Compte réactivé',
  'platform.closed': 'Compte fermé',
  'platform.restored': 'Compte rétabli',
  'platform.reset_link_created': 'Lien de réinitialisation créé',
  'platform.payment_recorded': 'Paiement enregistré',
  'platform.payment_cancelled': 'Paiement annulé',
  'platform.referral.attached': 'Parrainage rattaché',
  'platform.referral.accepted': 'Parrainage accepté',
  'platform.referral.rejected': 'Parrainage refusé',
  'platform.plan_definition_updated': 'Forfait modifié',
};

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action.replace('platform.', '');

const DAY_MS = 86_400_000;

/** Jours calendaires entre aujourd'hui et la date, négatif dans le passé. */
export function daysFrom(iso: string, now = new Date()): number {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((day(new Date(iso)) - day(now)) / DAY_MS);
}

export function relativeDay(days: number): string {
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days === -1) return 'hier';
  return days > 0 ? `dans ${plural(days, 'jour')}` : `il y a ${plural(-days, 'jour')}`;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase() || '?';
}
