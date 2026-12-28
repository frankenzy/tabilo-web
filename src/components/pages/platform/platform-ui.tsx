import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AccountState } from '@/contracts';
import { FilterSelect, Tabs } from '@/components/ui';
import { cn } from '@/lib/utils';
import { STATE_LABELS } from '@/components/pages/subscription/subscription-logic';

/** Un lien dans une ligne de texte : 44 px sous le doigt, sans écarter les lignes. */
export const TOUCH_LINK = 'inline-block -my-3 py-3 pointer-fine:my-0 pointer-fine:py-0 underline-offset-4 hover:underline';

export const STATE_DOT: Record<AccountState, string> = {
  trial: 'bg-progress ring-progress-soft',
  active: 'bg-done ring-done-soft',
  past_due: 'bg-call ring-call-soft',
  suspended: 'bg-late ring-late-soft',
};

/** Spec 069 : un compte en mode événement a l'état technique `suspended`, sans être suspendu. */
export function AccountStatus({ state, eventMode = false, className }: { state: AccountState; eventMode?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap text-ink-2', className)}>
      <span className={cn('size-2 rounded-full ring-4', eventMode ? STATE_DOT.trial : STATE_DOT[state])} aria-hidden />
      {eventMode ? 'Événement' : STATE_LABELS[state]}
    </span>
  );
}

interface SectionTabsProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: string; count?: number }[];
}

/** Une rangée d'onglets trop large cacherait les derniers sur téléphone : une liste les montre tous. */
export function SectionTabs<T extends string>({ label, value, onChange, tabs }: SectionTabsProps<T>) {
  return (
    <>
      <FilterSelect label={label} value={value} onChange={(event) => onChange(event.target.value as T)} className="w-full sm:hidden">
        {tabs.map((tab) => (
          <option key={tab.value} value={tab.value}>
            {tab.label}
            {tab.count !== undefined && ` (${tab.count})`}
          </option>
        ))}
      </FilterSelect>
      <div className="max-sm:hidden">
        <Tabs label={label} value={value} onChange={onChange} tabs={tabs} />
      </div>
    </>
  );
}

interface StepperProps {
  label: string;
  previousLabel: string;
  nextLabel: string;
  isLast: boolean;
  onShift: (step: number) => void;
}

const STEP = 'grid size-11 place-items-center rounded-full text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent pointer-fine:size-8';

export function Stepper({ label, previousLabel, nextLabel, isLast, onShift }: StepperProps) {
  return (
    <div className="flex items-center justify-between rounded-full bg-surface p-0.5 ring-1 ring-line max-sm:w-full">
      <button type="button" onClick={() => onShift(-1)} className={STEP} aria-label={previousLabel}>
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <span className="tabular min-w-36 text-center text-sm font-semibold text-ink" aria-live="polite">
        {label}
      </span>
      <button type="button" onClick={() => onShift(1)} disabled={isLast} className={STEP} aria-label={nextLabel}>
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}
