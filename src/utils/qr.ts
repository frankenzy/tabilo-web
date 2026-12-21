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

/** Rastérise le SVG dans le navigateur (1024 px, fond blanc) pour un PNG imprimable. */
export async function downloadPng(svg: string, filename: string, size = 1024): Promise<void> {
  const image = new Image();
  image.src = svgDataUrl(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponible');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, size, size);
  download(canvas.toDataURL('image/png'), `${filename}.png`);
}

export type QrStyle = 'dots' | 'rounded';
export type QrCenter = { logoDataUrl: string } | { letters: string };
export interface QrDesign {
  style: QrStyle;
  color: string;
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

function roundedSquare(x: number, y: number, size: number, radius: number, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${fill}"/>`;
}

function finder(x: number, y: number, color: string): string {
  return roundedSquare(x, y, 7, 2.2, color) + roundedSquare(x + 1, y + 1, 5, 1.4, '#fff') + roundedSquare(x + 2, y + 2, 3, 1, INK);
}

function centerMark(middle: number, radius: number, design: QrDesign): string {
  const disc = `<circle cx="${middle}" cy="${middle}" r="${radius + 0.6}" fill="#fff"/><circle cx="${middle}" cy="${middle}" r="${radius}" fill="${design.color}"/>`;
  if ('logoDataUrl' in design.center) {
    const side = radius * 2;
    return `${disc}<clipPath id="qr-center"><circle cx="${middle}" cy="${middle}" r="${radius}"/></clipPath><image href="${design.center.logoDataUrl}" x="${middle - radius}" y="${middle - radius}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qr-center)"/>`;
  }
  const fontSize = design.center.letters.length > 1 ? radius : radius * 1.3;
  return `${disc}<text x="${middle}" y="${middle}" dy="0.35em" font-family="Arial, sans-serif" font-weight="700" font-size="${fontSize}" fill="#fff" text-anchor="middle">${design.center.letters}</text>`;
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
        : design.style === 'dots'
          ? `<circle cx="${col + 0.5}" cy="${row + 0.5}" r="0.45"/>`
          : `<rect x="${col + 0.06}" y="${row + 0.06}" width="0.88" height="0.88" rx="0.18"/>`;
    }
  }
  const finders = finder(0, 0, design.color) + finder(count - FINDER, 0, design.color) + finder(0, count - FINDER, design.color);
  const side = count + QUIET_ZONE * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}"><rect x="${-QUIET_ZONE}" y="${-QUIET_ZONE}" width="${side}" height="${side}" fill="#fff"/><g fill="${INK}">${cells}</g>${finders}${centerMark(middle, radius, design)}</svg>`;
}
