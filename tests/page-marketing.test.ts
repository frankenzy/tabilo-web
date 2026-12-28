import { describe, expect, it } from 'vitest';
import { featureLines, limitLines, moduleCount, type PublicPlan } from '@/components/pages/marketing/marketing-logic';

const plan = (name: string, features: string[], [establishments, tables, staff]: (number | null)[]): PublicPlan => ({
  name,
  monthlyPriceMinor: 15_000,
  limits: { establishments, tablesPerEstablishment: tables, staffPerEstablishment: staff },
  features,
});

describe('Spec 066 — formules de la page marketing', () => {
  it('CA-066-05 — les limites se lisent en clair, au singulier, au pluriel et sans limite', () => {
    expect(limitLines(plan('Essentiel', [], [1, 15, 1]))).toEqual(['1 établissement', '15 tables', '1 employé']);
    expect(limitLines(plan('Pro', [], [3, 50, 20]))).toEqual(['3 établissements', '50 tables par établissement', '20 employés par établissement']);
    expect(limitLines(plan('Premium', [], [null, null, null]))).toEqual(['Établissements illimités', 'Tables illimitées', 'Employés illimités']);
  });

  it('CA-066-05 — un module déjà compris dans la formule précédente n’est pas répété', () => {
    const essentiel = plan('Essentiel', [], [1, 15, 5]);
    const pro = plan('Pro', ['Promotions', 'Fidélité'], [3, 50, 20]);
    const premium = plan('Premium', ['Promotions', 'Fidélité', 'Export'], [null, null, null]);
    expect(featureLines(pro, essentiel)).toEqual(['Promotions', 'Fidélité']);
    expect(featureLines(premium, pro)).toEqual(['Tous les modules de Pro', 'Export']);
  });

  it('CA-066-05 — une formule plus chère qui perd un module montre sa liste entière', () => {
    expect(featureLines(plan('Bar', ['Promotions'], [1, 5, 5]), plan('Pro', ['Promotions', 'Fidélité'], [3, 50, 20]))).toEqual(['Promotions']);
  });

  it('CA-066-05 — le nombre de modules s’accorde', () => {
    expect(moduleCount(plan('Bar', ['Promotions'], [1, 5, 5]))).toBe('1 module compris');
    expect(moduleCount(plan('Pro', ['Promotions', 'Fidélité'], [3, 50, 20]))).toBe('2 modules compris');
  });
});
