'use client';

import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { forwardRef, lazy, Suspense, useEffect, useState, type ComponentPropsWithoutRef } from 'react';
import { cn } from '@/lib/utils';

export interface MoreAction {
  label: string;
  icon?: LucideIcon;
  danger?: boolean;
  onSelect?: () => void;
  href?: string;
}

export interface MoreMenuProps {
  label: string;
  className?: string;
  actions: MoreAction[];
}

export const MoreTrigger = forwardRef<HTMLButtonElement, { label: string } & ComponentPropsWithoutRef<'button'>>(function MoreTrigger({ label, className, ...props }, ref) {
  return (
    <button ref={ref} type="button" aria-label={label} className={cn('grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink', className)} {...props}>
      <MoreHorizontal className="size-5" aria-hidden />
    </button>
  );
});

const loadView = () => import('./more-menu-view');
const MoreMenuView = lazy(loadView);

/** La bibliothèque de menus (19 Ko) se charge après l'écran, sans attendre le toucher : le réseau peut couper entre-temps. */
export function MoreMenu(props: MoreMenuProps) {
  const [wanted, setWanted] = useState(false);
  const { label, className } = props;
  useEffect(() => {
    loadView().catch(() => {});
  }, []);
  const trigger = <MoreTrigger label={label} className={className} aria-haspopup="menu" aria-expanded={false} onClick={() => setWanted(true)} />;
  if (!wanted) return trigger;
  return (
    <Suspense fallback={trigger}>
      <MoreMenuView {...props} defaultOpen />
    </Suspense>
  );
}
