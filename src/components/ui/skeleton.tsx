import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-(--radius-card) bg-line/60', className)} />;
}

/** Spec 061, R9 : rien avant 200 ms, puis la forme de l'écran. */
export function SkeletonScreen({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status" className={cn('delayed-show', className)}>
      <span className="sr-only">Chargement…</span>
      {children}
    </div>
  );
}
