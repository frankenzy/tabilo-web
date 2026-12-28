'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, ImageOff, Layers, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Switch } from '@/components/ui';
import { MoreMenu } from '@/components/ui/more-menu';
import type { MenuCategory, MenuItem } from '@/contracts';
import { useCurrency } from '@/hooks/use-currency';
import { cn } from '@/lib/utils';
import { menuImageUrl } from '@/services/api';
import { formatMoney } from '@/utils/money';
import { CategoryImage } from './category-image';

export function categoryAnchor(id: string): string {
  return `rubrique-${id}`;
}

export function moved<T>(list: T[], from: number, step: -1 | 1): T[] {
  const to = from + step;
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  [copy[from], copy[to]] = [copy[to], copy[from]];
  return copy;
}

const articles = (count: number) => `${count} article${count > 1 ? 's' : ''}`;

interface CategoryCardProps {
  category: MenuCategory;
  /** Articles à montrer : la recherche peut en cacher. */
  items: MenuItem[];
  canManage: boolean;
  bundlesAllowed: boolean;
  sorting: boolean;
  busy: boolean;
  onAdd: () => void;
  onAddBundle: () => void;
  onSort: () => void;
  onSortDone: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onReorder: (ids: string[]) => void;
  onToggleItem: (item: MenuItem) => void;
  onEditItem: (item: MenuItem) => void;
  onArchiveItem: (item: MenuItem) => void;
}

export function CategoryCard({
  category, items, canManage, bundlesAllowed, sorting, busy,
  onAdd, onAddBundle, onSort, onSortDone, onEdit, onArchive, onReorder, onToggleItem, onEditItem, onArchiveItem,
}: CategoryCardProps) {
  const total = category.items.length;
  return (
    <div id={categoryAnchor(category.id)} className="scroll-mt-(--sous-la-barre)">
      <Card className="overflow-hidden">
        <header className="flex items-center gap-2 border-b border-line bg-sunken/60 px-4 py-2">
          <CategoryImage icon={category.icon} imageId={category.imageId} name="" className="size-9 shrink-0 rounded-lg" />
          <h2 className="min-w-0 flex-1 text-base font-semibold text-ink">
            <span className="block truncate">{category.name}</span>
            <span className="tabular block text-xs font-normal text-ink-2">{items.length === total ? articles(total) : `${items.length} / ${articles(total)}`}</span>
          </h2>
          {sorting ? (
            <Button size="sm" onClick={onSortDone}>
              Terminé
            </Button>
          ) : (
            canManage && (
              <>
                <Button variant="secondary" size="sm" onClick={onAdd} aria-label="Ajouter un article">
                  <Plus className="size-4" aria-hidden />
                  Ajouter
                </Button>
                <MoreMenu
                  label={`Actions pour la rubrique ${category.name}`}
                  className="-mr-2"
                  actions={[
                    { label: 'Nouvelle formule', icon: bundlesAllowed ? Layers : Lock, onSelect: onAddBundle },
                    ...(total > 1 ? [{ label: 'Réorganiser', icon: ArrowUpDown, onSelect: onSort }] : []),
                    { label: 'Modifier', icon: Pencil, onSelect: onEdit },
                    { label: 'Supprimer', icon: Trash2, danger: true, onSelect: onArchive },
                  ]}
                />
              </>
            )
          )}
        </header>
        {total === 0 ? (
          <p className="px-4 py-4 text-sm text-ink-2">Aucun article. Une rubrique vide n’est pas montrée aux clients.</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item, index) => (
              <li key={item.id} className="flex items-center gap-1 pr-2 pl-4">
                {canManage && !sorting ? (
                  <button type="button" onClick={() => onEditItem(item)} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
                    <ItemSummary item={item} />
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3 py-2">
                    <ItemSummary item={item} />
                  </div>
                )}
                {sorting ? (
                  <MoveButtons
                    label={item.name}
                    first={index === 0}
                    last={index === total - 1}
                    disabled={busy}
                    onMove={(step) => onReorder(moved(category.items, index, step).map((entry) => entry.id))}
                  />
                ) : (
                  canManage && (
                    <>
                      <Switch checked={item.isAvailable} onChange={() => onToggleItem(item)} label={`${item.name} disponible`} />
                      <MoreMenu
                        label={`Actions pour ${item.name}`}
                        className="ml-1"
                        actions={[
                          { label: 'Modifier', icon: Pencil, onSelect: () => onEditItem(item) },
                          { label: 'Retirer de la carte', icon: Trash2, danger: true, onSelect: () => onArchiveItem(item) },
                        ]}
                      />
                    </>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ItemSummary({ item }: { item: MenuItem }) {
  const currency = useCurrency();
  return (
    <>
      <Thumbnail imageId={item.imageId} name={item.name} size="size-12" />
      <span className="min-w-0 flex-1">
        <span className={cn('line-clamp-2 text-sm leading-tight font-medium', item.isAvailable ? 'text-ink' : 'text-ink-3')}>{item.name}</span>
        <span className="mt-0.5 flex text-sm text-ink-2">
          <span className="tabular shrink-0 text-ink">{formatMoney(item.priceMinor, currency)}</span>
          {item.description && <span className="truncate">&nbsp;· {item.description}</span>}
        </span>
        {(item.isBundle || item.promoPriceMinor != null || !item.isAvailable) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {item.isBundle && (
              <Badge tone="progress" className="whitespace-normal">
                Formule · {item.groups.map((group) => group.name).join(' + ')}
              </Badge>
            )}
            {item.promoPriceMinor != null && <Badge tone="brand">Promo · {formatMoney(item.promoPriceMinor, currency)}</Badge>}
            {!item.isAvailable && <Badge tone="late">Épuisé</Badge>}
          </span>
        )}
      </span>
    </>
  );
}

/** Spec 064, R15 : l'ordre des rubriques se règle sur leurs seuls noms. */
export function CategoryOrder({ categories, busy, onReorder, onDone }: { categories: MenuCategory[]; busy: boolean; onReorder: (ids: string[]) => void; onDone: () => void }) {
  return (
    <Card className="max-w-2xl overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-sunken/60 px-4 py-2">
        <h2 className="text-base font-semibold text-ink">Ordre des rubriques</h2>
        <Button size="sm" onClick={onDone}>
          Terminé
        </Button>
      </header>
      <ol className="divide-y divide-line">
        {categories.map((category, index) => (
          <li key={category.id} className="flex items-center gap-1 py-1 pr-2 pl-4">
            <span className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium text-ink">
              <CategoryImage icon={category.icon} imageId={category.imageId} name="" className="size-9 shrink-0 rounded-lg" />
              <span className="truncate">{category.name}</span>
            </span>
            <MoveButtons
              label={`la rubrique ${category.name}`}
              first={index === 0}
              last={index === categories.length - 1}
              disabled={busy}
              onMove={(step) => onReorder(moved(categories, index, step).map((entry) => entry.id))}
            />
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function CategoryJump({ categories }: { categories: MenuCategory[] }) {
  return (
    <nav aria-label="Rubriques" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          onClick={() => document.getElementById(categoryAnchor(category.id))?.scrollIntoView()}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-surface pr-4 pl-1.5 text-sm font-medium text-ink ring-1 ring-line hover:bg-sunken"
        >
          <CategoryImage icon={category.icon} imageId={category.imageId} name="" className="size-8 rounded-full" />
          {category.name}
        </button>
      ))}
    </nav>
  );
}

function MoveButtons({ label, first, last, disabled, onMove }: { label: string; first: boolean; last: boolean; disabled: boolean; onMove: (step: -1 | 1) => void }) {
  return (
    <>
      <Button variant="ghost" disabled={first || disabled} onClick={() => onMove(-1)} aria-label={`Monter ${label}`}>
        <ArrowUp className="size-4" aria-hidden />
      </Button>
      <Button variant="ghost" disabled={last || disabled} onClick={() => onMove(1)} aria-label={`Descendre ${label}`}>
        <ArrowDown className="size-4" aria-hidden />
      </Button>
    </>
  );
}

function Thumbnail({ imageId, name, size = 'size-14' }: { imageId: string | null; name: string; size?: string }) {
  if (!imageId) {
    return (
      <span className={cn('grid shrink-0 place-items-center rounded-lg bg-sunken text-ink-3', size)}>
        <ImageOff className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image servie par l'API, déjà réduite
    <img src={menuImageUrl(imageId)} alt={name} loading="lazy" className={cn('shrink-0 rounded-lg object-cover', size)} />
  );
}
