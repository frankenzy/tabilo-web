import type { MenuCategory, MenuItem } from '@/contracts';

export interface ItemFilter {
  query: string;
  availability: 'all' | 'available' | 'soldout';
}

export const NO_ITEM_FILTER: ItemFilter = { query: '', availability: 'all' };

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export function filterItems<T extends Pick<MenuItem, 'name' | 'description' | 'isAvailable'>>(items: T[], filter: ItemFilter): T[] {
  const needle = fold(filter.query);
  return items.filter(
    (item) =>
      (filter.availability === 'all' || item.isAvailable === (filter.availability === 'available')) &&
      (!needle || fold(`${item.name} ${item.description ?? ''}`).includes(needle)),
  );
}

/** Spec 064, R11 : une rubrique sans résultat disparaît ; sans filtre, une rubrique vide reste pour être remplie. */
export function filterMenu(categories: MenuCategory[], filter: ItemFilter): { category: MenuCategory; items: MenuItem[] }[] {
  const filtering = filter.query.trim() !== '' || filter.availability !== 'all';
  return categories.map((category) => ({ category, items: filterItems(category.items, filter) })).filter(({ items }) => !filtering || items.length > 0);
}
