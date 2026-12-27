'use client';

import { ChartArea, ChartColumnStacked, ChartLine, ChartSpline, Grid3x3, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { moveChoiceWithKeys, useSlidingIndicator } from '@/components/ui';
import { cn } from '@/lib/utils';
import { CHART_KINDS, isChartKind, type ChartKind } from './chart-logic';

const ICONS: Record<ChartKind, LucideIcon> = {
  bar: ChartColumnStacked,
  line: ChartLine,
  heatmap: Grid3x3,
  area: ChartArea,
  cumulative: ChartSpline,
};

/**
 * Spec 011, R4 : type de graphique retenu pour chaque graphique sur cet appareil.
 * Stockage local facultatif : en navigation privée, on reste simplement sur « Barres ».
 */
export function useChartKind(storageId: string): [ChartKind, (kind: ChartKind) => void] {
  const key = `tabilo.chart.${storageId}`;
  const [kind, setKind] = useState<ChartKind>('bar');
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (isChartKind(saved)) setKind(saved);
    } catch {
      /* stockage indisponible */
    }
  }, [key]);
  const update = (next: ChartKind) => {
    setKind(next);
    try {
      window.localStorage.setItem(key, next);
    } catch {
      /* stockage indisponible */
    }
  };
  return [kind, update];
}

/** Spec 011, R2 : rangée d'icônes, le fond de l'icône active glisse (R5). */
export function ChartKindPicker({ value, onChange, label = 'Type de graphique' }: { value: ChartKind; onChange: (kind: ChartKind) => void; label?: string }) {
  const { container, register, indicator } = useSlidingIndicator(value);
  return (
    <div ref={container} role="radiogroup" aria-label={label} onKeyDown={moveChoiceWithKeys} className="relative flex gap-0.5 rounded-full bg-sunken/80 p-1">
      {indicator}
      {CHART_KINDS.map((kind) => {
        const Icon = ICONS[kind.value];
        const active = kind.value === value;
        return (
          <button
            key={kind.value}
            ref={register(kind.value)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            aria-label={kind.label}
            title={kind.label}
            onClick={() => onChange(kind.value)}
            className={cn('relative grid size-11 place-items-center rounded-full transition-colors duration-(--duree-micro) pointer-fine:size-8', active ? 'text-ink' : 'text-ink-3 hover:text-ink')}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
