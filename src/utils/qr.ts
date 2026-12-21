import QRCode from 'qrcode';

/** Le SVG est affiché via une URL data, jamais injecté comme HTML. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function download(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function downloadSvg(svg: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  download(url, `${filename}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Rastérise le SVG dans le navigateur, à la taille déclarée par le SVG et sur fond blanc, pour un PNG imprimable. */
export async function downloadPng(svg: string, filename: string): Promise<void> {
  const image = new Image();
  image.src = svgDataUrl(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponible');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  download(canvas.toDataURL('image/png'), `${filename}.png`);
}

export type QrStyle = 'dots' | 'rounded' | 'bubbles';
export type QrCenter = { logoDataUrl: string } | { text: string };
export interface QrDesign {
  style: QrStyle;
  color: string;
  colorDeep: string;
  center: QrCenter;
}

const INK = '#1c1917';
const QUIET_ZONE = 4;
const FINDER = 7;
/** Spec 058, R4 : le centre (rond blanc compris) reste sous 5 % de la surface du QR. */
const CENTER_RADIUS_RATIO = 0.105;

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Bulles : taille fixe par case (pas d'aléatoire), pour qu'un même QR se dessine toujours pareil. */
function bubbleRadius(row: number, col: number): number {
  return 0.26 + 0.24 * (((row * 31 + col * 17) % 7) / 6);
}

function moduleShape(row: number, col: number, style: QrStyle): string {
  if (style === 'rounded') return `<rect x="${col + 0.06}" y="${row + 0.06}" width="0.88" height="0.88" rx="0.18"/>`;
  const radius = style === 'bubbles' ? bubbleRadius(row, col) : 0.45;
  return `<circle cx="${col + 0.5}" cy="${row + 0.5}" r="${radius}"/>`;
}

function roundedSquare(x: number, y: number, size: number, radius: number, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${fill}"/>`;
}

function finder(x: number, y: number): string {
  return roundedSquare(x, y, 7, 2.2, 'url(#qr-finder)') + roundedSquare(x + 1, y + 1, 5, 1.4, '#fff') + roundedSquare(x + 2, y + 2, 3, 1, INK);
}

function centerMark(middle: number, radius: number, design: QrDesign): string {
  const disc = `<circle cx="${middle}" cy="${middle}" r="${radius + 0.6}" fill="#fff"/><circle cx="${middle}" cy="${middle}" r="${radius}" fill="${design.color}"/>`;
  if ('logoDataUrl' in design.center) {
    const side = radius * 2;
    return `${disc}<clipPath id="qr-center"><circle cx="${middle}" cy="${middle}" r="${radius}"/></clipPath><image href="${design.center.logoDataUrl}" x="${middle - radius}" y="${middle - radius}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qr-center)"/>`;
  }
  const text = design.center.text;
  const fontSize = radius * Math.min(1.3, 2.2 / text.length);
  return `${disc}<text x="${middle}" y="${middle}" dy="0.35em" font-family="Arial, sans-serif" font-weight="700" font-size="${fontSize}" fill="#fff" text-anchor="middle">${escapeXml(text)}</text>`;
}

/**
 * Spec 058 : QR dessiné aux couleurs de l'établissement. Les cases restent presque noires sur blanc ; les trois repères
 * des coins et le centre prennent la couleur. Les motifs fixes (alignement, synchronisation) restent des carrés pleins :
 * en points, les lecteurs ne trouvent plus le motif d'alignement.
 */
export function styledQrSvg(url: string, design: QrDesign): string {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const count = modules.size;
  const isDark = (row: number, col: number) => Boolean(modules.get(row, col));
  const inFinder = (row: number, col: number) => (row < FINDER && col < FINDER) || (row < FINDER && col >= count - FINDER) || (row >= count - FINDER && col < FINDER);
  const middle = count / 2;
  const radius = count * CENTER_RADIUS_RATIO;
  const underCenter = (row: number, col: number) => Math.hypot(row + 0.5 - middle, col + 0.5 - middle) < radius + 1.2;

  let cells = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!isDark(row, col) || inFinder(row, col) || underCenter(row, col)) continue;
      cells += modules.isReserved(row, col)
        ? `<rect x="${col}" y="${row}" width="1.02" height="1.02"/>`
        : moduleShape(row, col, design.style);
    }
  }
  const gradient = `<defs><linearGradient id="qr-finder" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${design.color}"/><stop offset="1" stop-color="${design.colorDeep}"/></linearGradient></defs>`;
  const finders = gradient + finder(0, 0) + finder(count - FINDER, 0) + finder(0, count - FINDER);
  const side = count + QUIET_ZONE * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}"><rect x="${-QUIET_ZONE}" y="${-QUIET_ZONE}" width="${side}" height="${side}" fill="#fff"/><g fill="${INK}">${cells}</g>${finders}${centerMark(middle, radius, design)}</svg>`;
}

export interface QrCardContent {
  name: string;
  tableLabel: string;
  background: string;
  logoDataUrl?: string;
}

/** Spec 058 : carte à télécharger, QR posé sur une carte blanche arrondie à ombre douce, logo et nom en tête. */
export function qrCardSvg(url: string, design: QrDesign, card: QrCardContent): string {
  const qr = styledQrSvg(url, design).replace('<svg ', '<svg x="10" y="27" width="80" height="80" ');
  const tableInCenter = 'text' in design.center && design.center.text === card.tableLabel;
  const scan = `<text x="50" y="${tableInCenter ? 112 : 116}" font-family="Arial, sans-serif" font-weight="600" font-size="${tableInCenter ? 4.2 : 3.6}" fill="#57534e" text-anchor="middle">Scannez pour commander</text>`;
  const table = tableInCenter
    ? ''
    : `<text x="50" y="111" font-family="Arial, sans-serif" font-weight="700" font-size="4.6" fill="${INK}" text-anchor="middle">Table ${escapeXml(card.tableLabel)}</text>`;
  const logo = card.logoDataUrl
    ? `<clipPath id="card-logo"><circle cx="17" cy="17" r="5"/></clipPath><image href="${card.logoDataUrl}" x="12" y="12" width="10" height="10" preserveAspectRatio="xMidYMid slice" clip-path="url(#card-logo)"/>`
    : `<circle cx="17" cy="17" r="5" fill="${design.color}"/><text x="17" y="17" dy="0.35em" font-family="Arial, sans-serif" font-weight="700" font-size="4.4" fill="#fff" text-anchor="middle">${escapeXml(initials(card.name))}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 124" width="1000" height="1240"><defs><filter id="card-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.5" stdDeviation="2.5" flood-color="#1c1917" flood-opacity="0.14"/></filter></defs><rect width="100" height="124" fill="${card.background}"/><rect x="4" y="4" width="92" height="116" rx="11" fill="#fff" filter="url(#card-shadow)"/>${logo}<text x="25" y="17" dy="0.35em" font-family="Arial, sans-serif" font-weight="700" font-size="5.2" fill="${INK}">${escapeXml(card.name)}</text>${qr}${table}${scan}</svg>`;
}
