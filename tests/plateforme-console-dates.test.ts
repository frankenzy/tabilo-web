import { describe, expect, it } from 'vitest';
import { daysFrom, relativeDay } from '@/components/pages/platform/platform-dashboard-logic';
import { initials } from '@/utils/initials';

describe('Console — échéances et activité en jours', () => {
  const now = new Date(2026, 11, 19, 23, 30);

  it('compte les jours calendaires, quelle que soit l’heure', () => {
    expect(daysFrom(new Date(2026, 11, 20, 0, 5).toISOString(), now)).toBe(1);
    expect(daysFrom(new Date(2026, 11, 19, 1, 0).toISOString(), now)).toBe(0);
    expect(daysFrom(new Date(2026, 11, 9, 12, 0).toISOString(), now)).toBe(-10);
  });

  it('dit la date relative en mots', () => {
    expect(relativeDay(0)).toBe('aujourd’hui');
    expect(relativeDay(1)).toBe('demain');
    expect(relativeDay(-1)).toBe('hier');
    expect(relativeDay(12)).toBe('dans 12 jours');
    expect(relativeDay(-3)).toBe('il y a 3 jours');
  });

  it('prend les initiales des deux premiers mots', () => {
    expect(initials('Maquis Chez Tantie')).toBe('MC');
    expect(initials('  garba  ')).toBe('G');
    expect(initials('')).toBe('?');
  });
});
