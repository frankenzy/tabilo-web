import type { EventOffer, EventPass, EventPassStatus, EventPhase } from '@/contracts';

export const PASS_STATUS_LABELS: Record<EventPassStatus, string> = {
  pending_payment: 'Paiement attendu',
  scheduled: 'Programmé',
  active: 'En cours',
  expired: 'Terminé',
  cancelled: 'Annulé',
};

export const PASS_STATUS_TONES = { pending_payment: 'wait', scheduled: 'progress', active: 'done', expired: 'muted', cancelled: 'late' } as const;

const HOUR_MS = 3_600_000;
export const CLOSING_MS = 2 * HOUR_MS;
const ENDING_SOON_MS = 6 * HOUR_MS;

const eventDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Abidjan' });
export const formatEventDate = (iso: string) => eventDate.format(new Date(iso));

/** Abidjan vit à l'heure UTC toute l'année : la valeur du champ est déjà l'heure UTC. */
export const toDateInput = (ms: number) => new Date(ms).toISOString().slice(0, 16);
export const fromDateInput = (value: string) => `${value}:00.000Z`;

export function offerLines({ maxTables, maxStaff, durationHours }: Pick<EventOffer, 'maxTables' | 'maxStaff' | 'durationHours'>): string[] {
  return [`${maxTables} tables`, `${maxStaff} personnes, propriétaire compris`, `${durationHours} heures`];
}

/** « 31 h 20 », « 45 min ». */
export function timeLeft(iso: string, now: number): string {
  const minutes = Math.max(0, Math.ceil((Date.parse(iso) - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`;
}

export type EventBannerView = { tone: 'info' | 'warn' | 'danger'; text: string };

export function eventBanner(phase: EventPhase, pass: EventPass | null, now: number): EventBannerView {
  if (phase === 'paused' || !pass) return { tone: 'danger', text: 'En pause : les clients ne peuvent pas commander.' };
  if (phase === 'preparing') {
    return pass.startsAt
      ? { tone: 'info', text: `Les commandes ouvrent ${formatEventDate(pass.startsAt)}.` }
      : { tone: 'warn', text: 'Paiement du pass attendu. Les commandes sont fermées.' };
  }
  const end = Date.parse(pass.endsAt!);
  if (phase === 'closing') return { tone: 'danger', text: `Commandes arrêtées. Encaissez avant ${formatEventDate(new Date(end + CLOSING_MS).toISOString())}.` };
  return { tone: end - now <= ENDING_SOON_MS ? 'warn' : 'info', text: `Événement en cours, encore ${timeLeft(pass.endsAt!, now)}.` };
}

export function requestMessage(tenantName: string, pass: Pick<EventPass, 'name' | 'desiredStartAt'>): string {
  return `Bonjour, je souhaite payer le pass ${pass.name} de ${tenantName}, pour un début ${formatEventDate(pass.desiredStartAt)}.`;
}
