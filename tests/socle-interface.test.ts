import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { brandVariables } from '@/constants/branding';

/** Spec 061 — socle de l'interface. */

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

function color(name: string): string {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`couleur introuvable : ${name}`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('Spec 061 — socle de l’interface', () => {
  it.each([
    ['ink-3', 'surface'],
    ['ink-3', 'paper'],
    ['ink-3', 'sunken'],
    ['late', 'surface'],
    ['late', 'paper'],
    ['late', 'late-soft'],
    ['surface', 'brand-fill'],
  ])('CA-061-01 — le texte %s se lit sur %s', (text, background) => {
    expect(contrast(color(text), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['surface', 'paper'])('CA-061-01 — un interrupteur éteint se voit sur %s', (background) => {
    expect(contrast(color('line-strong'), color(background))).toBeGreaterThanOrEqual(3);
  });

  it('R2 — seul l’orange TABILO est assombri sous le texte blanc', () => {
    expect(brandVariables('orange')['--color-brand']).toBe('#d9480f');
    expect(brandVariables('orange')['--color-brand-fill']).toBe('#b83a09');
    expect(brandVariables('foret')['--color-brand-fill']).toBe('#2d5a27');
  });

  it.each(['text-[13px]', 'shadow-[0_1px_2px_black]', 'bg-[#d9480f]'])('CA-061-15 — %s est refusé dans un composant du socle', async (className) => {
    const eslint = new ESLint({ cwd: process.cwd() });
    const source = (name: string) => `export const Sample = () => <p className="${name}">Bonjour</p>;\n`;
    const [refused] = await eslint.lintText(source(className), { filePath: 'src/components/ui/sample.tsx' });
    const [accepted] = await eslint.lintText(source('text-sm shadow-raised bg-brand'), { filePath: 'src/components/ui/sample.tsx' });
    expect(refused.messages.map((message) => message.ruleId)).toContain('no-restricted-syntax');
    expect(accepted.errorCount).toBe(0);
  }, 30_000);
});
