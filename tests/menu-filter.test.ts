import { describe, expect, it } from 'vitest';
import type { MenuCategory } from '@/contracts';
import { filterItems, filterMenu, NO_ITEM_FILTER } from '@/components/pages/menu/menu-filter';

const items = [
  { name: 'Attiéké poisson braisé', description: 'Carpe braisée, oignons', isAvailable: true },
  { name: 'Garba', description: 'Attiéké, thon frit, piment', isAvailable: false },
  { name: 'Alloco poulet', description: null, isAvailable: true },
];

describe('Menus — recherche et filtre par rubrique', () => {
  it('cherche dans le nom et la description, sans accents ni majuscules', () => {
    expect(filterItems(items, { query: 'attieke', availability: 'all' }).map((i) => i.name)).toEqual(['Attiéké poisson braisé', 'Garba']);
    expect(filterItems(items, { query: 'POULET', availability: 'all' }).map((i) => i.name)).toEqual(['Alloco poulet']);
  });

  it('filtre les disponibles ou les épuisés, combiné à la recherche', () => {
    expect(filterItems(items, { query: '', availability: 'soldout' }).map((i) => i.name)).toEqual(['Garba']);
    expect(filterItems(items, { query: 'attieke', availability: 'available' }).map((i) => i.name)).toEqual(['Attiéké poisson braisé']);
    expect(filterItems(items, { query: 'zzz', availability: 'all' })).toEqual([]);
  });
});

describe('Spec 064 — une seule recherche pour toute la carte', () => {
  const category = (name: string, own: typeof items) => ({ id: name, name, items: own }) as unknown as MenuCategory;
  const menu = [category('Plats', items), category('Boissons', [{ name: 'Bock', description: '65 cl', isAvailable: true }]), category('Desserts', [])];

  it('CA-064-05 — une rubrique sans résultat disparaît', () => {
    expect(filterMenu(menu, { query: 'bock', availability: 'all' }).map(({ category: { name }, items: found }) => [name, found.length])).toEqual([['Boissons', 1]]);
    expect(filterMenu(menu, { query: '', availability: 'soldout' }).map(({ category: { name } }) => name)).toEqual(['Plats']);
  });

  it('CA-064-05 — sans recherche, une rubrique vide reste visible pour être remplie', () => {
    expect(filterMenu(menu, NO_ITEM_FILTER).map(({ category: { name } }) => name)).toEqual(['Plats', 'Boissons', 'Desserts']);
  });
});
