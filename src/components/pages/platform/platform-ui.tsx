import type { ReactNode } from 'react';
import type { AccountState, PlanKey } from '@/contracts';
import { cn } from '@/lib/utils';
import { STATE_LABELS } from '@/components/pages/subscription/subscription-logic';
import { initials } from './platform-dashboard-logic';

export function ConsoleHeader({ eyebrow, title, description, aside }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-[13px] font-medium text-ink-3">{eyebrow}</div>}
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-ink lg:text-[32px]">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-ink-2">{description}</p>}
      </div>
      {aside}
    </header>
  );
}

export function Panel({ title, aside, className, children }: { title?: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-[20px] bg-surface p-5 shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line lg:p-6', className)}>
      {title && (
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          {aside && <div className="text-[13px] text-ink-3">{aside}</div>}
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

const MONOGRAM_TINTS = [
  'bg-brand-soft text-brand-strong',
  'bg-progress-soft text-progress',
  'bg-done-soft text-done',
  'bg-ready-soft text-ready',
  'bg-pay-soft text-pay',
  'bg-call-soft text-call-ink',
  'bg-message-soft text-message',
];

/** La teinte suit le nom : un compte garde la même couleur d'un écran à l'autre. */
export function Monogram({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const hash = [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 0);
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center font-semibold tracking-tight',
        MONOGRAM_TINTS[hash % MONOGRAM_TINTS.length],
        size === 'lg' ? 'size-16 rounded-[20px] text-[22px]' : 'size-10 rounded-[12px] text-[13px]',
      )}
    >
      {initials(name)}
    </span>
  );
}

export const STATE_DOT: Record<AccountState, string> = {
  trial: 'bg-progress ring-progress-soft',
  active: 'bg-done ring-done-soft',
  past_due: 'bg-call ring-call-soft',
  suspended: 'bg-late ring-late-soft',
};

export function AccountStatus({ state, className }: { state: AccountState; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap text-ink-2', className)}>
      <span className={cn('size-2 rounded-full ring-4', STATE_DOT[state])} aria-hidden />
      {STATE_LABELS[state]}
    </span>
  );
}

export const PLAN_COLOR: Record<PlanKey, string> = {
  essentiel: 'var(--color-ink-3)',
  pro: 'var(--color-brand)',
  premium: 'var(--color-ink)',
};
