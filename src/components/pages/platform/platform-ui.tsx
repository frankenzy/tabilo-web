import type { AccountState } from '@/contracts';
import { cn } from '@/lib/utils';
import { STATE_LABELS } from '@/components/pages/subscription/subscription-logic';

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
