import { describe, expect, it } from 'vitest';
import { financeEntrySchema, financeOpeningSchema, financeRecurringSchema, financeTransferSchema } from '@/contracts';
import {
  attachmentProblem, CATEGORIES_OF, defaultDate, isCurrentOrFuture, periodKey, periodLabel, shiftPeriod, signedMoney, togglePeriodKind,
} from '@/components/pages/platform/finance-logic';

const NOW = new Date('2026-12-19T10:00:00Z');
const ENTRY = { amountMinor: '30 000', date: '2026-12-19', category: 'equipment', account: 'cash', label: 'Impression 200 QR', supplier: '', note: '' };

describe('Spec 057 — finance de la console', () => {
  it('CA-057-09 — période : mois ou année, flèches, bascule', () => {
    const december = { kind: 'month', month: '2026-12' } as const;
    expect(periodLabel(december)).toBe('Décembre 2026');
    expect(periodKey(shiftPeriod(december, 1))).toBe('2027-01');
    expect(periodKey(shiftPeriod({ kind: 'month', month: '2026-01' }, -1))).toBe('2025-12');
    expect(isCurrentOrFuture(december, NOW)).toBe(true);
    expect(isCurrentOrFuture({ kind: 'month', month: '2026-11' }, NOW)).toBe(false);
    expect(togglePeriodKind(december, NOW)).toEqual({ kind: 'year', year: '2026' });
    expect(togglePeriodKind({ kind: 'year', year: '2026' }, NOW)).toEqual({ kind: 'month', month: '2026-12' });
    expect(togglePeriodKind({ kind: 'year', year: '2025' }, NOW)).toEqual({ kind: 'month', month: '2025-12' });
  });

  it('CA-057-02 — date proposée : aujourd’hui, ou le dernier jour d’une période passée', () => {
    expect(defaultDate({ kind: 'month', month: '2026-12' }, NOW)).toBe('2026-12-19');
    expect(defaultDate({ kind: 'month', month: '2026-02' }, NOW)).toBe('2026-02-28');
    expect(defaultDate({ kind: 'year', year: '2026' }, NOW)).toBe('2026-12-19');
    expect(defaultDate({ kind: 'year', year: '2025' }, NOW)).toBe('2025-12-31');
  });

  it('CA-057-08 — le résultat porte son signe, même sans la couleur', () => {
    expect(signedMoney(235_000)).toMatch(/^\+235\s000/);
    expect(signedMoney(-40_000)).toMatch(/^−40\s000/);
    expect(signedMoney(0)).not.toMatch(/^[+−]/);
  });

  it('CA-057-02 et CA-057-03 — saisie d’une dépense', () => {
    expect(financeEntrySchema.parse(ENTRY)).toMatchObject({ amountMinor: 30_000, supplier: undefined, note: undefined });
    expect(financeEntrySchema.parse({ ...ENTRY, amountMinor: '30000 F' }).amountMinor).toBe(30_000);
    for (const amountMinor of ['0', '-5', '1,5', '', 'abc']) expect(financeEntrySchema.safeParse({ ...ENTRY, amountMinor }).success).toBe(false);
    expect(financeEntrySchema.safeParse({ ...ENTRY, label: 'a' }).success).toBe(false);
    expect(financeEntrySchema.safeParse({ ...ENTRY, category: '' }).success).toBe(false);
    expect(financeEntrySchema.safeParse({ ...ENTRY, account: '' }).success).toBe(false);
  });

  it('CA-057-21 — les catégories proposées suivent la nature de la ligne', () => {
    expect(CATEGORIES_OF.income).toEqual(['contribution', 'grant', 'service', 'other_income']);
    expect(CATEGORIES_OF.expense).not.toContain('contribution');
  });

  it('CA-057-04 — justificatif : type et taille contrôlés avant l’envoi', () => {
    expect(attachmentProblem({ type: 'application/pdf', size: 2 * 1024 * 1024 })).toBeNull();
    expect(attachmentProblem({ type: 'application/pdf', size: 6 * 1024 * 1024 })).toBe('Justificatif : 5 Mo au plus.');
    expect(attachmentProblem({ type: 'text/plain', size: 10 })).toBe('Justificatif : photo JPEG, PNG ou WebP, ou PDF.');
  });

  it('CA-057-12 — virement : deux caisses différentes, frais à 0 par défaut', () => {
    const transfer = { fromAccount: 'wave', toAccount: 'cash', amountMinor: '100 000', feeMinor: '', date: '2026-12-19', note: '' };
    expect(financeTransferSchema.parse(transfer)).toMatchObject({ amountMinor: 100_000, feeMinor: 0 });
    const same = financeTransferSchema.safeParse({ ...transfer, toAccount: 'wave' });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]).toMatchObject({ path: ['toAccount'] });
  });

  it('CA-057-14 et CA-057-20 — charge récurrente et solde de départ', () => {
    const charge = { label: 'Render', category: 'hosting', account: 'bank_transfer', amountMinor: '4 500', supplier: '', dayOfMonth: '5' };
    expect(financeRecurringSchema.parse(charge)).toMatchObject({ amountMinor: 4_500, dayOfMonth: 5 });
    expect(financeRecurringSchema.safeParse({ ...charge, dayOfMonth: '31' }).success).toBe(false);
    expect(financeOpeningSchema.parse({ amountMinor: '-15 000', date: '2026-12-01', reason: 'Découvert relevé' }).amountMinor).toBe(-15_000);
    expect(financeOpeningSchema.safeParse({ amountMinor: '375000', date: '2026-12-01', reason: '' }).success).toBe(false);
  });
});
