import type { FinanceCategory, FinanceEntryKind, FinanceOverview, PaymentMethod } from '@/contracts';
import { formatMoney } from '@/utils/money';

export const FINANCE_KEY = ['platform', 'finance'] as const;

export const EXPENSE_CATEGORIES: FinanceCategory[] = ['hosting', 'telecom', 'equipment', 'marketing', 'transport', 'salaries', 'fees', 'legal', 'other'];
export const INCOME_CATEGORIES: FinanceCategory[] = ['contribution', 'grant', 'service', 'other_income'];
export const CATEGORIES_OF: Record<FinanceEntryKind, FinanceCategory[]> = { expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES };

export const CATEGORY_LABELS: Record<FinanceCategory, string> = {
  hosting: 'Hébergement et logiciels',
  telecom: 'Télécoms et internet',
  equipment: 'Matériel et impression',
  marketing: 'Marketing et publicité',
  transport: 'Transport et déplacements',
  salaries: 'Rémunérations',
  fees: 'Frais financiers',
  legal: 'Juridique et administratif',
  other: 'Autres',
  contribution: 'Apport personnel',
  grant: 'Subvention',
  service: 'Prestation',
  other_income: 'Autre recette',
};

/** R2 : une caisse par moyen de paiement ; le virement de la spec 037 arrive en Banque. */
export const ACCOUNTS: PaymentMethod[] = ['cash', 'wave', 'orange_money', 'mtn_momo', 'moov_money', 'bank_transfer'];
export const ACCOUNT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  orange_money: 'Orange Money',
  mtn_momo: 'MTN MoMo',
  moov_money: 'Moov Money',
  wave: 'Wave',
  bank_transfer: 'Banque',
};

export const money = (minor: number) => formatMoney(minor, 'XOF');

export function collectedDetail({ eventsMinor, otherMinor }: FinanceOverview['collected']): string {
  const parts = [
    ...(eventsMinor > 0 ? [`${money(eventsMinor)} de pass Événement`] : []),
    ...(otherMinor > 0 ? [`${money(otherMinor)} hors abonnements`] : []),
  ];
  return parts.length > 0 ? `dont ${parts.join(' et ')}` : 'abonnements';
}

/** R11 : « +235 000 F CFA » ou « −40 000 F CFA » ; le signe se lit même sans la couleur. */
export function signedMoney(minor: number): string {
  if (minor === 0) return money(0);
  return `${minor > 0 ? '+' : '−'}${money(Math.abs(minor))}`;
}

export type Period = { kind: 'month'; month: string } | { kind: 'year'; year: string };

export const currentMonth = (now = new Date()) => now.toISOString().slice(0, 7);
export const today = (now = new Date()) => now.toISOString().slice(0, 10);

export function periodKey(period: Period): string {
  return period.kind === 'month' ? period.month : period.year;
}

export function parsePeriod(key: string, now = new Date()): Period {
  if (/^\d{4}$/.test(key)) return { kind: 'year', year: key };
  return { kind: 'month', month: /^\d{4}-(0[1-9]|1[0-2])$/.test(key) ? key : currentMonth(now) };
}

export function shiftPeriod(period: Period, step: number): Period {
  if (period.kind === 'year') return { kind: 'year', year: String(Number(period.year) + step) };
  const [year, month] = period.month.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + step, 1));
  return { kind: 'month', month: shifted.toISOString().slice(0, 7) };
}

/** On ne lit pas l'avenir : la flèche suivante s'arrête au mois ou à l'année en cours. */
export function isCurrentOrFuture(period: Period, now = new Date()): boolean {
  return period.kind === 'month' ? period.month >= currentMonth(now) : period.year >= currentMonth(now).slice(0, 4);
}

export function togglePeriodKind(period: Period, now = new Date()): Period {
  if (period.kind === 'month') return { kind: 'year', year: period.month.slice(0, 4) };
  const month = period.year === currentMonth(now).slice(0, 4) ? currentMonth(now) : `${period.year}-12`;
  return { kind: 'month', month };
}

const monthYear = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** « 2026-12 » → « Décembre 2026 » ; « 2026 » → « 2026 ». */
export function periodLabel(period: Period): string {
  if (period.kind === 'year') return period.year;
  const label = monthYear.format(new Date(`${period.month}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export const chartMonthLabel = (month: string) => shortMonth.format(new Date(`${month}-01T00:00:00Z`));
/** « 2026-12-05 » → « 5 décembre ». */
export const dayLabel = (day: string) => longDay.format(new Date(`${day.slice(0, 10)}T00:00:00Z`));
export const fullDayLabel = (day: string) => fullDay.format(new Date(`${day.slice(0, 10)}T00:00:00Z`));

/** Date proposée dans un formulaire : aujourd'hui pour le mois en cours, sinon le dernier jour de la période lue. */
export function defaultDate(period: Period, now = new Date()): string {
  const key = periodKey(period);
  if (key >= currentMonth(now) || key === currentMonth(now).slice(0, 4)) return today(now);
  const month = period.kind === 'month' ? period.month : `${period.year}-12`;
  const [year, monthIndex] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthIndex, 0)).toISOString().slice(0, 10);
}

export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

/** R5 : refus avant l'envoi, avec un message lisible, de ce que l'API refuserait. */
export function attachmentProblem(file: { type: string; size: number }): string | null {
  if (!ATTACHMENT_ACCEPT.split(',').includes(file.type)) return 'Justificatif : photo JPEG, PNG ou WebP, ou PDF.';
  if (file.size > ATTACHMENT_MAX_BYTES) return 'Justificatif : 5 Mo au plus.';
  return null;
}

export function base64ToBlob(data: string, mime: string): Blob {
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
