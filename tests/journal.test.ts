import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUDIT_LABELS, auditLabel } from '@/constants/requests';

const BACKEND = join(__dirname, '../../backend/src');
/** Le journal d'un établissement n'affiche pas les actions de la plateforme. */
const PLATFORM = /[\\/](platform|referrals)[\\/]/;

function writtenActions(): string[] {
  const files = readdirSync(BACKEND, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts') && !PLATFORM.test(file));
  const writes = /(?:\baction: |\.log\([^;'`]*)((?:[^,;{}\n]*\? )?'[a-z_]+\.[a-z_]+'(?: : '[a-z_]+\.[a-z_]+')?)/g;
  const found = files.flatMap((file) => [...readFileSync(join(BACKEND, file), 'utf8').matchAll(writes)].flatMap((match) => match[1].match(/[a-z_]+\.[a-z_]+(?=')/g) ?? []));
  return [...new Set(found)].sort();
}

describe('Spec 064 — journal', () => {
  it.runIf(existsSync(BACKEND))('CA-064-16 — chaque action écrite par le backend a son libellé', () => {
    const actions = writtenActions();
    expect(actions.length).toBeGreaterThan(60);
    expect(actions.filter((action) => !(action in AUDIT_LABELS))).toEqual([]);
  });

  it('CA-064-16 — une action inconnue ne montre pas son code', () => {
    expect(auditLabel('receipt.created')).toBe('Reçu créé');
    expect(auditLabel('inconnue.demain')).toBe('Autre action');
  });
});
