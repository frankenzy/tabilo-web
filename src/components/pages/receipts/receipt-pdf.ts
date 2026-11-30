import type { OrderReceipt } from '@/contracts';
import { formatMoney } from '@/utils/money';
import { footerThanks, linePrice, receiptFileName, receiptRows, TABILO_MENTION } from './receipt-logic';

/**
 * Spec 049, R9 : le PDF du reçu, une page ticket de 80 mm, mêmes informations que l'écran,
 * en noir et gris pour rester lisible imprimé. Construit dans le navigateur (le logo, souvent en WebP,
 * y est converti en PNG) ; `jspdf` n'est chargé qu'au premier toucher.
 */

const WIDTH = 80;
const MARGIN = 6;
const INNER = WIDTH - 2 * MARGIN;

/** Les polices standard du PDF ne connaissent pas les espaces fines de `Intl` (« 1 500 F CFA »). */
export function pdfText(value: string): string {
  return value.replace(/[   ]/g, ' ').replace(/[‘’]/g, "'");
}

/** Le logo en PNG (data URL), ou null s'il ne se charge pas : le reçu sort alors sans logo. */
export async function logoAsPng(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function buildReceiptPdf(receipt: OrderReceipt, logoPng: string | null = null): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  // Première passe pour mesurer : la hauteur du ticket suit le nombre de lignes.
  const measure = new jsPDF({ unit: 'mm', format: [WIDTH, 1000] });
  const height = draw(measure, receipt, logoPng) + MARGIN;
  const doc = new jsPDF({ unit: 'mm', format: [WIDTH, Math.max(height, 90)] });
  doc.setProperties({ title: `Reçu ${receipt.number}`, creator: 'TABILO' });
  draw(doc, receipt, logoPng);
  return doc.output('blob');
}

type Doc = InstanceType<typeof import('jspdf').jsPDF>;

/** Dessine le reçu et renvoie l'ordonnée atteinte. */
function draw(doc: Doc, receipt: OrderReceipt, logoPng: string | null): number {
  const money = (minor: number) => pdfText(formatMoney(minor, receipt.currency));
  let y = MARGIN;

  // En-tête : logo et nom à gauche, « Reçu » et le numéro à droite.
  let left = MARGIN;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', MARGIN, y, 11, 11);
    left += 13;
  }
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(0);
  const nameLines = doc.splitTextToSize(pdfText(receipt.establishment.name), INNER - (left - MARGIN) - 26) as string[];
  doc.text(nameLines, left, y + 4.5);
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90);
  doc.text('Reçu', WIDTH - MARGIN, y + 3, { align: 'right' });
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(0);
  doc.text(`N° ${receipt.number}`, WIDTH - MARGIN, y + 7.5, { align: 'right' });
  y += Math.max(logoPng ? 13 : 9, nameLines.length * 4.5 + 2);

  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90);
  for (const info of [receipt.establishment.address, receipt.establishment.phone]) {
    if (!info) continue;
    const lines = doc.splitTextToSize(pdfText(info), INNER) as string[];
    doc.text(lines, MARGIN, y);
    y += lines.length * 3.6;
  }
  y += 2;

  // Table, Date, Servi par.
  doc.setFontSize(9);
  for (const [label, value] of receiptRows(receipt)) {
    doc.setTextColor(90).text(label, MARGIN, y);
    doc.setTextColor(0).text(pdfText(value), WIDTH - MARGIN, y, { align: 'right' });
    y += 2;
    dashed(doc, y);
    y += 3.6;
  }
  y += 1.5;

  // Lignes : quantité, nom, détails, prix.
  for (const line of receipt.lines) {
    const price = pdfText(linePrice(line, receipt.currency));
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(0);
    const priceWidth = doc.getTextWidth(price) + 3;
    const name = doc.splitTextToSize(pdfText(`${line.quantity} × ${line.name}`), INNER - priceWidth) as string[];
    doc.text(name, MARGIN, y);
    doc.text(price, WIDTH - MARGIN, y, { align: 'right' });
    y += name.length * 3.8;
    if (line.details.length > 0) {
      doc.setFontSize(7.5).setTextColor(90);
      const details = doc.splitTextToSize(pdfText(line.details.join(', ')), INNER - 4) as string[];
      doc.text(details, MARGIN + 3, y);
      y += details.length * 3.2;
    }
    if (!line.offered && line.listPriceMinor !== null && line.listPriceMinor > line.unitPriceMinor) {
      doc.setFontSize(7.5).setTextColor(90).text(`Promotion · au lieu de ${money(line.listPriceMinor * line.quantity)}`, MARGIN + 3, y);
      y += 3.2;
    }
    y += 1.2;
  }

  // Montant réglé, en grand.
  y += 1;
  doc.setDrawColor(0).setLineWidth(0.3).line(MARGIN, y, WIDTH - MARGIN, y);
  y += 6;
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90).text('Montant réglé', MARGIN, y);
  doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(0).text(money(receipt.amountMinor), WIDTH - MARGIN, y, { align: 'right' });
  y += 9;

  // Pied.
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(60);
  const thanks = doc.splitTextToSize(pdfText(footerThanks(receipt)), INNER) as string[];
  doc.text(thanks, WIDTH / 2, y, { align: 'center' });
  y += thanks.length * 3.6 + 1;
  doc.setFontSize(6.5).setTextColor(120).text(TABILO_MENTION, WIDTH / 2, y, { align: 'center' });
  return y;
}

function dashed(doc: Doc, y: number): void {
  doc.setDrawColor(190).setLineWidth(0.2).setLineDashPattern([0.8, 0.8], 0).line(MARGIN, y, WIDTH - MARGIN, y).setLineDashPattern([], 0);
}

/** R8 : enregistre le PDF sur l'appareil. */
export function downloadBlob(blob: Blob, receipt: OrderReceipt): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = receiptFileName(receipt);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
