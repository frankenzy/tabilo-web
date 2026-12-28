import { SITE_ORIGIN } from '@/constants/site';
import { qrCardSvg } from '@/utils/qr';

export const dynamic = 'force-static';

const BRAND = { color: '#d9480f', colorDeep: '#b83a09' };

/** Spec 066 : le chevalet montré sur la page marketing. Scanné, il ouvre le site. */
export function GET() {
  const svg = qrCardSvg(SITE_ORIGIN, { style: 'dots', ...BRAND, center: { text: '4' } }, { name: 'Maquis de la Cour', tableLabel: '4', background: '#fdeee6' });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
