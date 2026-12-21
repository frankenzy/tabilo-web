import { Resvg } from '@resvg/resvg-js';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { BRAND_COLORS, BRAND_PALETTE } from '@/constants/branding';
import { initials, styledQrSvg, type QrCenter, type QrStyle } from '@/utils/qr';

const URL_TABLE = 'https://tabilo-web.vercel.app/t/x7Kp2mQ9vL4sR8tN3wY6aB1c';
const LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC';

function decode(svg: string, width: number): string | null {
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render();
  const result = jsQR(new Uint8ClampedArray(image.pixels), image.width, image.height);
  return result?.data ?? null;
}

describe('Spec 058 — QR dessiné', () => {
  it('CA-058-03 — initiales : deux lettres au plus, celles des deux premiers mots', () => {
    expect(initials('Maquis INTERNAT')).toBe('MI');
    expect(initials('chez tantie awa')).toBe('CT');
    expect(initials('Glacier')).toBe('G');
  });

  const styles: QrStyle[] = ['dots', 'rounded', 'bubbles'];
  const centers: QrCenter[] = [{ logoDataUrl: LOGO }, { text: 'MI' }, { text: '12' }, { text: 'T15B' }];
  for (const style of styles) {
    for (const center of centers) {
      it(`CA-058-06 — lisible : ${style}, ${'logoDataUrl' in center ? 'logo' : center.text}, huit couleurs, 600 et 220 px`, () => {
        for (const key of BRAND_COLORS) {
          const svg = styledQrSvg(URL_TABLE, { style, color: BRAND_PALETTE[key].brand, colorDeep: BRAND_PALETTE[key].strong, center });
          expect(decode(svg, 600)).toBe(URL_TABLE);
          expect(decode(svg, 220)).toBe(URL_TABLE);
        }
      }, 120_000);
    }
  }
});
