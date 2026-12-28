import { readdirSync, readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/** Spec 067 — écran du client à table. */
const folder = new URL('../src/components/pages/guest/', import.meta.url);
const CELEBRATIONS = ['fireworks.tsx', 'gift-box.tsx'];
const screens = readdirSync(folder).filter((name) => name.endsWith('.tsx') && !CELEBRATIONS.includes(name));

describe('Spec 067 — client à table', () => {
  it.each(screens)('CA-067-07 — %s suit les durées communes', (name) => {
    expect(readFileSync(new URL(name, folder), 'utf8')).not.toMatch(/duration-(\d|\[)|transform \d+ms|ease-spring/);
  });

  it.each(['text-[11px]', 'shadow-[0_1px_2px_black]', 'bg-[#3a3632]'])('R8 — %s est refusé dans un écran du client', async (className) => {
    const eslint = new ESLint({ cwd: process.cwd() });
    const [result] = await eslint.lintText(`export const Sample = () => <p className="${className}">Bonjour</p>;\n`, { filePath: 'src/components/pages/guest/sample.tsx' });
    expect(result.messages.map((message) => message.ruleId)).toContain('no-restricted-syntax');
  }, 30_000);
});
