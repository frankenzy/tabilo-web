import { cn } from '@/lib/utils';
import { initials } from '@/utils/initials';

const TINTS = [
  'bg-brand-soft text-brand-strong',
  'bg-progress-soft text-progress',
  'bg-done-soft text-done',
  'bg-ready-soft text-ready',
  'bg-pay-soft text-pay',
  'bg-call-soft text-call-ink',
  'bg-message-soft text-message',
];

/** La teinte suit le nom : un compte garde la même couleur d'un écran à l'autre. */
function tintOf(name: string): string {
  const hash = [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 0);
  return TINTS[hash % TINTS.length];
}

export function Avatar({ name, tinted = false, className }: { name: string; tinted?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold', tinted ? tintOf(name) : 'bg-sunken text-ink-2', className)}
    >
      {initials(name)}
    </span>
  );
}
