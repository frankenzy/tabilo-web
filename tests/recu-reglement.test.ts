import { describe, expect, it, vi } from 'vitest';
import type { OrderReceipt } from '@/contracts';
import { linePrice, publicReceiptUrl, receiptFileName, receiptRows, TABILO_MENTION, whatsappShareUrl } from '@/components/pages/receipts/receipt-logic';
import { buildReceiptPdf, pdfText } from '@/components/pages/receipts/receipt-pdf';
import { shareReceipt, type ShareEnv } from '@/components/pages/receipts/share';
import { openReceipts, receiptForOrder } from '@/components/pages/guest/use-guest-receipts';

/** Spec 049 — le reçu de règlement (specs/049-recu-reglement/spec.md). */

const receipt = (extra: Partial<OrderReceipt> = {}): OrderReceipt => ({
  id: 'r1',
  number: '2026-0042',
  createdAt: '2026-11-30T12:00:00.000Z',
  timezone: 'Africa/Abidjan',
  currency: 'XOF',
  amountMinor: 7500,
  establishment: { name: 'Chez Tantie Aya', address: 'Cocody, Abidjan', phone: '+225 07 00 00 00', logoImageId: null },
  tableLabel: '5',
  servedBy: 'Awa',
  lines: [
    { name: 'Poulet braisé', quantity: 1, unitPriceMinor: 4000, totalMinor: 4000, details: ['+ Attiéké'], offered: false, listPriceMinor: null },
    { name: 'Garba', quantity: 1, unitPriceMinor: 3000, totalMinor: 3000, details: [], offered: false, listPriceMinor: 3500 },
    { name: 'Bissap', quantity: 1, unitPriceMinor: 500, totalMinor: 0, details: [], offered: true, listPriceMinor: null },
  ],
  requestIds: ['q1', 'q2'],
  ...extra,
});

describe('Spec 049 — reçu de règlement', () => {
  it('CA-049-07 — « Offert · 0 F » pour la ligne offerte, prix payé pour la promotion', () => {
    const [, garba, bissap] = receipt().lines;
    expect(pdfText(linePrice(bissap, 'XOF'))).toBe('Offert · 0 F CFA');
    expect(pdfText(linePrice(garba, 'XOF'))).toBe('3 000 F CFA');
  });

  it('R3 — Table, Date et Servi par, dans le fuseau de l’établissement', () => {
    expect(receiptRows(receipt())).toEqual([
      ['Table', '5'],
      ['Date', '30 nov. 2026 · 12:00'],
      ['Servi par', 'Awa'],
    ]);
    expect(receiptRows(receipt({ servedBy: null })).map(([label]) => label)).toEqual(['Table', 'Date']);
  });

  it('CA-049-08 — le PDF porte le nom attendu et le contenu de l’écran', async () => {
    expect(receiptFileName(receipt())).toBe('recu-chez-tantie-aya-2026-0042.pdf');
    const pdf = await buildReceiptPdf(receipt());
    const text = await pdf.text();
    expect(text.startsWith('%PDF-')).toBe(true);
    for (const expected of ['2026-0042', 'Chez Tantie Aya', 'Poulet braisé', 'Garba', 'Bissap', 'Montant réglé', '7 500 F CFA']) {
      expect(text).toContain(latin1(expected));
    }
  });

  it('CA-049-15 — « Reçu émis avec TABILO » sur l’écran et le PDF, quelle que soit la formule', async () => {
    expect(TABILO_MENTION).toBe('Reçu émis avec TABILO');
    const text = await (await buildReceiptPdf(receipt())).text();
    expect(text).toContain(latin1(TABILO_MENTION));
  });

  it('CA-049-09 — partage du PDF quand le téléphone sait partager un fichier', async () => {
    const env = fakeEnv(true);
    const link = vi.fn(async () => ({ token: 'jeton' }));
    expect(await shareReceipt(receipt(), async () => new Blob(['%PDF-']), link, env)).toBe('file');
    expect(env.share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reçu 2026-0042' }));
    expect((env.share as ReturnType<typeof vi.fn>).mock.calls[0][0].files[0].name).toBe('recu-chez-tantie-aya-2026-0042.pdf');
    expect(link).not.toHaveBeenCalled();
  });

  it('CA-049-09 — sinon WhatsApp s’ouvre avec le lien du reçu', async () => {
    const env = fakeEnv(false);
    expect(await shareReceipt(receipt(), async () => new Blob(['%PDF-']), async () => ({ token: 'jeton' }), env)).toBe('whatsapp');
    const url = (env.open as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('https://tabilo.test/r/jeton');
    expect(publicReceiptUrl('https://tabilo.test/', 'abc')).toBe('https://tabilo.test/r/abc');
    expect(decodeURIComponent(whatsappShareUrl(receipt(), 'L').split('text=')[1])).toContain('N° 2026-0042');
  });

  it('CA-049-09 — fermer le partage ne bascule pas sur WhatsApp', async () => {
    const env = fakeEnv(true);
    env.share = vi.fn(async () => {
      throw Object.assign(new Error('annulé'), { name: 'AbortError' });
    });
    expect(await shareReceipt(receipt(), async () => new Blob(['%PDF-']), async () => ({ token: 'jeton' }), env)).toBe('cancelled');
    expect(env.open).not.toHaveBeenCalled();
  });

  it('CA-049-05 et CA-049-13 — le plus récent d’abord ; plus rien 60 minutes après le règlement', () => {
    const older = receipt({ id: 'a', createdAt: '2026-11-30T12:00:00.000Z' });
    const newer = receipt({ id: 'b', createdAt: '2026-11-30T12:30:00.000Z', requestIds: ['q3'] });
    const at = (iso: string) => Date.parse(iso);
    expect(openReceipts([older, newer], at('2026-11-30T12:40:00Z')).map((r) => r.id)).toEqual(['b', 'a']);
    expect(openReceipts([older, newer], at('2026-11-30T13:01:00Z')).map((r) => r.id)).toEqual(['b']);
    expect(openReceipts([older, newer], at('2026-11-30T13:31:00Z'))).toEqual([]);
    // R5 : « Réglée » dans « Ma note » ouvre le reçu de cette commande.
    expect(receiptForOrder([older, newer], 'q3')?.id).toBe('b');
    expect(receiptForOrder([older, newer], 'inconnue')).toBeNull();
  });
});

/** Les polices standard du PDF écrivent le texte en Latin-1 ; `Blob.text()` le relit en UTF-8. */
function latin1(value: string): string {
  return new TextDecoder('utf-8').decode(new Uint8Array([...pdfText(value)].map((char) => char.charCodeAt(0))));
}

function fakeEnv(canShare: boolean): ShareEnv {
  return {
    canShareFiles: () => canShare,
    share: vi.fn(async () => undefined),
    open: vi.fn(),
    origin: 'https://tabilo.test',
  };
}
