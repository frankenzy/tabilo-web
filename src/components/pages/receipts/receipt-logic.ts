import type { OrderReceipt, OrderReceiptLine } from '@/contracts';
import { formatMoney } from '@/utils/money';

/**
 * Spec 049 : ce que montrent l'écran et le PDF du reçu (R9 : mêmes informations des deux côtés).
 * Fonctions pures, sans DOM : testées seules.
 */

/** R3 : en pied, dans toutes les formules (révision du 2026-11-29). */
export const TABILO_MENTION = 'Reçu émis avec TABILO';

/** « 30 nov. 2026 · 14:32 », dans le fuseau de l'établissement. */
export function receiptDate(receipt: Pick<OrderReceipt, 'createdAt' | 'timezone'>): string {
  const date = new Date(receipt.createdAt);
  const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: receipt.timezone }).format(date);
  const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: receipt.timezone }).format(date);
  return `${day} · ${time}`;
}

/** R3 : Table, Date, Servi par (absent quand personne n'est connu). */
export function receiptRows(receipt: OrderReceipt): [string, string][] {
  return [
    ['Table', receipt.tableLabel],
    ['Date', receiptDate(receipt)],
    ...(receipt.servedBy ? ([['Servi par', receipt.servedBy]] as [string, string][]) : []),
  ];
}

/** R3 : « Offert » et 0 pour une ligne offerte ; sinon le prix payé (promotion comprise). */
export function linePrice(line: OrderReceiptLine, currency: string): string {
  return line.offered ? `Offert · ${formatMoney(0, currency)}` : formatMoney(line.totalMinor, currency);
}

export function footerThanks(receipt: OrderReceipt): string {
  return `Merci de votre visite · ${receipt.establishment.name}`;
}

/** Nom de fichier sûr : minuscules, sans accent ni espace (« Chez Tantie » → « chez-tantie »). */
export function slug(value: string): string {
  const cleaned = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'etablissement';
}

/** R8 : `recu-<établissement>-2026-0042.pdf`. */
export function receiptFileName(receipt: Pick<OrderReceipt, 'number' | 'establishment'>): string {
  return `recu-${slug(receipt.establishment.name)}-${receipt.number}.pdf`;
}

/** R7 : le message WhatsApp quand le téléphone ne sait pas partager un fichier. */
export function whatsappShareUrl(receipt: OrderReceipt, link: string): string {
  const text = `Reçu N° ${receipt.number} · ${receipt.establishment.name} · ${formatMoney(receipt.amountMinor, receipt.currency)}\n${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Adresse publique d'un reçu (R10). */
export function publicReceiptUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/r/${token}`;
}
