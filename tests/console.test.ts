import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePeriod } from '@/components/pages/platform/finance-logic';
import { ACTION_LABELS, actionLabel, todoMessage } from '@/components/pages/platform/platform-dashboard-logic';
import { planChangeLines } from '@/components/pages/platform/platform-plans-logic';
import type { PlanFeature, PlatformPlan } from '@/contracts';

const BACKEND = join(__dirname, '../../backend/src/resources');

/** Chaque service ajoute son préfixe à l'action qu'il journalise. */
function writtenActions(): string[] {
  const read = (file: string) => readFileSync(join(BACKEND, file), 'utf8');
  const collect = (source: string, call: RegExp, prefix: string) =>
    [...source.matchAll(call)].flatMap((match) => [...match[1].matchAll(/'([a-z_.]+)'/g)].map(([, action]) => (action.startsWith('platform.') ? action : prefix + action)));
  const all = ['platform', 'referrals'].flatMap((folder) => readdirSync(join(BACKEND, folder)).filter((file) => file.endsWith('.ts')).map((file) => read(`${folder}/${file}`))).join('\n');
  return [
    ...collect(all, /\baction: ([^}]*'platform\.[^}]*)\}/g, ''),
    ...collect(read('platform/platform.ts'), /this\.(?:change|log)\((?:tx, )?adminId, tenantId, ('[a-z_]+')/g, 'platform.'),
    ...collect(read('platform/platform.ts'), /this\.log\(tx, adminId, current\.tenantId, ('[a-z_]+')/g, 'platform.'),
    ...collect(read('platform/platform-plans.ts'), /this\.journal\(tx, adminId, ('[a-z_.]+')/g, ''),
    ...collect(read('platform/platform-finance.ts'), /this\.journal\(tx, adminId, ('[a-z_.]+')/g, 'platform.finance.'),
    ...collect(all, /logPlatform\(tx, adminId, ((?:[\w.= ']+ \? )?'[a-z_]+'(?: : '[a-z_]+')?)/g, 'platform.referral.'),
  ].filter((action) => action !== 'platform.referral.active');
}

const LABELS = { menu: 'Menus', loyalty: 'Fidélité', branding: 'Image de marque' } as unknown as Record<PlanFeature, string>;
const plan = (patch: object) =>
  ({ name: 'Pro', monthlyPriceMinor: 35_000, limits: { establishments: 1, tablesPerEstablishment: 40, staffPerEstablishment: 15 }, features: ['menu', 'loyalty'], ...patch }) as unknown as PlatformPlan;

describe('Spec 065 — console', () => {
  it.runIf(existsSync(BACKEND))('CA-065-14 — chaque action du journal de la plateforme a son libellé', () => {
    const actions = [...new Set(writtenActions())];
    expect(actions.length).toBeGreaterThan(35);
    expect(actions.filter((action) => !(action in ACTION_LABELS))).toEqual([]);
  });

  it('CA-065-14 — une action inconnue ne montre pas son code', () => {
    expect(actionLabel('platform.finance.entry.created')).toBe('Dépense ou entrée enregistrée');
    expect(actionLabel('platform.inconnue_demain')).toBe('Autre action');
  });

  it('CA-065-13 — changer de formule annonce le prix, les limites dépassées et les modules perdus', () => {
    const essentiel = plan({ name: 'Essentiel', monthlyPriceMinor: 15_000, limits: { establishments: 1, tablesPerEstablishment: 15, staffPerEstablishment: 5 }, features: ['menu'] });
    const lines = planChangeLines(plan({}), essentiel, { establishments: 1, maxTables: 40, maxStaff: 5 }, LABELS);
    expect(lines.filter((line) => line.warning).map((line) => line.text)).toEqual([
      '40 tables dans un établissement, 15 permis : rien n’est supprimé, mais il ne pourra plus en créer.',
      'Il perd : Fidélité.',
    ]);
    expect(planChangeLines(essentiel, plan({}), { establishments: 1, maxTables: 15, maxStaff: 5 }, LABELS).filter((line) => line.warning)).toEqual([]);
  });

  it('CA-065-05 — un essai terminé a son propre message', () => {
    const message = todoMessage({ tenantId: 't', name: 'Chez Awa', reason: 'trial_expired', days: 0, daysBeforeSuspension: 7, phone: null });
    expect(message).toContain('L’essai de Chez Awa est terminé');
    expect(message).not.toContain('abonnement');
  });

  it('R11 — une période illisible dans l’adresse revient au mois en cours', () => {
    const now = new Date('2026-12-28T10:00:00Z');
    expect(parsePeriod('2025', now)).toEqual({ kind: 'year', year: '2025' });
    expect(parsePeriod('2026-03', now)).toEqual({ kind: 'month', month: '2026-03' });
    for (const key of ['2026-13', 'abc', '']) expect(parsePeriod(key, now)).toEqual({ kind: 'month', month: '2026-12' });
  });
});
