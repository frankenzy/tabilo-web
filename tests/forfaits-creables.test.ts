import { describe, expect, it } from 'vitest';
import { EMPTY_PLAN_FORM, planColors, valuesOf } from '@/components/pages/platform/platform-plans-logic';

describe('Spec 053 — créer un forfait', () => {
  it('CA-053-14 — un nouveau forfait part d’un formulaire vide, limites illimitées', () => {
    expect(valuesOf({ ...EMPTY_PLAN_FORM, name: ' Starter ', price: '10 000', tables: '8' })).toEqual({
      name: 'Starter', monthlyPriceMinor: 10_000, maxEstablishments: null, maxTablesPerEstablishment: 8, maxStaffPerEstablishment: null, features: [],
    });
  });

  it('R9 — les forfaits d’origine gardent leur couleur, les suivants prennent une teinte selon leur rang', () => {
    const colors = planColors(['starter', 'essentiel', 'pro', 'chaine', 'premium']);
    expect(colors.get('pro')).toBe('var(--color-brand)');
    expect(colors.get('starter')).toBe('var(--color-ready)');
    expect(colors.get('chaine')).toBe('var(--color-pay)');
    expect(new Set(colors.values()).size).toBe(5);
    const six = planColors(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(new Set(six.values()).size).toBe(6);
  });
});
