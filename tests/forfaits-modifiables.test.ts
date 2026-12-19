import { describe, expect, it } from 'vitest';
import { formOf, planErrorMessage, previewLines, valuesOf } from '@/components/pages/platform/platform-plans-logic';
import { featurePlanName } from '@/components/pages/subscription/subscription-logic';
import type { AccountInfo } from '@/contracts';
import { HttpError } from '@/services/http';
import type { PlanFeature, PlanPreview, PlatformPlan } from '@/contracts';

const labels = { loyalty: 'La carte de fidélité', promotions: 'Les promotions' } as Record<PlanFeature, string>;
const preview = (patch: Partial<PlanPreview>): PlanPreview => ({
  accounts: 12, price: { before: 15_000, after: 15_000 }, overLimit: [], featuresAdded: [], featuresRemoved: [], ...patch,
});
const essentiel: PlatformPlan = {
  key: 'essentiel', name: 'Essentiel', monthlyPriceMinor: 15_000,
  limits: { establishments: 1, tablesPerEstablishment: 15, staffPerEstablishment: null },
  features: [], version: 1, updatedAt: null, updatedBy: null, createdAt: null, createdBy: null, isTrial: false, deletable: false, accounts: 12, mrrMinor: 0,
};

describe('Spec 051 — forfaits modifiables', () => {
  it('CA-051-08 — une limite vide est illimitée, les espaces du prix sont ignorés', () => {
    const form = { ...formOf(essentiel), price: '40 000', tables: '20' };
    expect(formOf(essentiel).staff).toBe('');
    expect(valuesOf(form)).toEqual({
      name: 'Essentiel', monthlyPriceMinor: 40_000, maxEstablishments: 1, maxTablesPerEstablishment: 20, maxStaffPerEstablishment: null, features: [],
    });
  });

  it('CA-051-03 — l’aperçu annonce les comptes qui gagnent un module', () => {
    expect(previewLines(preview({ featuresAdded: ['loyalty'] }), 'Essentiel', labels)).toEqual([
      { text: '12 comptes Essentiel gagnent : La carte de fidélité.', warning: false },
    ]);
  });

  it('CA-051-06 — l’aperçu signale les comptes au-delà d’une limite baissée', () => {
    const [line] = previewLines(preview({ overLimit: [{ kind: 'establishments', max: 2, accounts: 1 }] }), 'Pro', labels);
    expect(line).toEqual({ text: '1 compte a plus de 2 établissements : rien n’est supprimé, mais ils ne pourront plus en créer.', warning: true });
  });

  it('CA-051-07 — l’aperçu d’un prix rappelle que les reçus émis ne changent pas', () => {
    const [line] = previewLines(preview({ price: { before: 35_000, after: 40_000 } }), 'Pro', labels);
    expect(line.text).toContain('Les reçus déjà émis ne changent pas');
    expect(line.warning).toBe(true);
  });

  it('CA-051-04 — retirer un module est un avertissement ; sans effet, on le dit', () => {
    expect(previewLines(preview({ featuresRemoved: ['promotions'] }), 'Pro', labels)[0].warning).toBe(true);
    expect(previewLines(preview({}), 'Pro', labels)).toEqual([{ text: 'Aucun compte ne gagne ni ne perd de droits.', warning: false }]);
  });

  it('CA-051-03 — le cadenas cite la formule que le catalogue désigne', () => {
    const account = { featurePlans: { loyalty: 'Essentiel' } } as unknown as AccountInfo;
    expect(featurePlanName(account, 'loyalty')).toBe('Essentiel');
    expect(featurePlanName(account, 'exports')).toBe('supérieure');
  });

  it('CA-051-08 — un refus de saisie affiche les champs en cause', () => {
    const invalid = new HttpError(400, 'VALIDATION_FAILED', 'Données invalides.', ['Prix mensuel : 1 F CFA au moins.', 'Motif : 3 caractères au moins.']);
    expect(planErrorMessage(invalid)).toBe('Prix mensuel : 1 F CFA au moins. Motif : 3 caractères au moins.');
    expect(planErrorMessage(new HttpError(422, 'PLAN_NAME_TAKEN', 'Nom : « Pro » est déjà le nom d’une autre formule.'))).toContain('Nom');
  });
});
