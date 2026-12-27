'use client';

import { ChevronRight } from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Align = 'left' | 'right' | 'center';
const ALIGN: Record<Align, string> = { left: 'text-left', right: 'text-right', center: 'text-center' };

export function DataTable({ children, minWidth = 640, label, className }: { children: ReactNode; minWidth?: number; label: string; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-(--radius-card) bg-surface ring-1 ring-line', className)}>
      <div className="max-h-[70vh] overflow-auto">
        <table aria-label={label} className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth }}>
          {children}
        </table>
      </div>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-10">
      <tr className="bg-sunken/85 backdrop-blur">{children}</tr>
    </thead>
  );
}

export function Th({ children, align = 'left', className }: { children?: ReactNode; align?: Align; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        'border-b border-line px-4 py-2.5 text-xs font-semibold tracking-[0.06em] whitespace-nowrap text-ink-3 uppercase',
        '[&:not(:first-child)]:border-l [&:not(:first-child)]:border-l-line/70',
        ALIGN[align],
        className,
      )}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="[&>tr:nth-child(even)>*]:bg-paper/60 [&>tr:last-child>*]:border-b-0">{children}</tbody>;
}

export function TRow({ children, onOpen, label }: { children: ReactNode; onOpen?: () => void; label?: string }) {
  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (onOpen && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onOpen();
    }
  };
  return (
    <tr
      onClick={onOpen}
      onKeyDown={onKeyDown}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={label}
      className={cn(
        'group',
        onOpen &&
          'cursor-pointer [&>*]:transition-colors [&>*]:duration-(--duree-micro) [&>*]:ease-apple hover:[&>*]:bg-sunken/70 focus-visible:-outline-offset-2 focus-visible:[&>*]:bg-sunken/70 active:[&>*]:bg-line/60',
      )}
    >
      {children}
    </tr>
  );
}

export function Td({
  children, align = 'left', numeric = false, className, header = false,
}: { children?: ReactNode; align?: Align; numeric?: boolean; className?: string; header?: boolean }) {
  const Cell = header ? 'th' : 'td';
  return (
    <Cell
      scope={header ? 'row' : undefined}
      className={cn(
        'border-b border-line/70 px-4 py-3 align-middle font-normal',
        '[&:not(:first-child)]:border-l [&:not(:first-child)]:border-l-line/50',
        numeric && 'tabular whitespace-nowrap',
        ALIGN[align],
        className,
      )}
    >
      {children}
    </Cell>
  );
}

export function ChevronCell() {
  return (
    <td className="w-10 border-b border-line/70 pr-3 pl-0 text-right align-middle">
      <ChevronRight className="ml-auto size-4 text-ink-3 transition-transform duration-(--duree-micro) ease-apple group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
    </td>
  );
}

export function CellStack({ primary, secondary, className }: { primary: ReactNode; secondary?: ReactNode; className?: string }) {
  return (
    <span className={cn('flex min-w-0 flex-col', className)}>
      <span className="truncate font-medium text-ink">{primary}</span>
      {secondary && <span className="truncate text-sm text-ink-3">{secondary}</span>}
    </span>
  );
}
