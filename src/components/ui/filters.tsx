'use client';

import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Dialog } from '.';

export function FilterButton({ active, onClick, className }: { active: number; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={active > 0 ? `Filtrer, ${active} filtre${active > 1 ? 's actifs' : ' actif'}` : 'Filtrer'}
      className={cn('relative grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink ring-1 ring-line-strong sm:hidden', className)}
    >
      <SlidersHorizontal className="size-5" aria-hidden />
      {active > 0 && (
        <span className="tabular absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-ink text-xs font-semibold text-white" aria-hidden>
          {active}
        </span>
      )}
    </button>
  );
}

/** Spec 064, R2 : filtres en ligne à partir de 640 px, dans une feuille sur téléphone. */
export function Filters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="hidden sm:contents">{children}</div>
      <FilterButton active={active} onClick={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen} title="Filtrer" variant="sheet">
        <div className="flex flex-col gap-3">{children}</div>
      </Dialog>
    </>
  );
}

export function SearchField({
  label, placeholder, value, onChange, className,
}: { label: string; placeholder: string; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <label className={cn('relative min-w-0', className)}>
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-(--radius-card) bg-surface pr-11 pl-9 text-base text-ink ring-1 ring-line-strong outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-ink sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute top-0 right-0 grid size-11 place-items-center rounded-full text-ink-3 hover:text-ink" aria-label="Vider la recherche">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </label>
  );
}
