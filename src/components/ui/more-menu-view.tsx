'use client';

import * as Menu from '@radix-ui/react-dropdown-menu';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { MoreTrigger, type MoreAction, type MoreMenuProps } from './more-menu';

export default function MoreMenuView({ label, className, actions, defaultOpen }: MoreMenuProps & { defaultOpen: boolean }) {
  return (
    <Menu.Root defaultOpen={defaultOpen}>
      <Menu.Trigger asChild>
        <MoreTrigger label={label} className={className} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="z-50 min-w-52 rounded-xl bg-surface p-1 shadow-pop ring-1 ring-line animate-rise">
          {actions.map((action) => (
            <Menu.Item
              key={action.label}
              asChild={Boolean(action.href)}
              onSelect={action.onSelect}
              className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm outline-none pointer-fine:min-h-9 data-[highlighted]:bg-sunken', action.danger ? 'text-late' : 'text-ink')}
            >
              {action.href ? (
                <Link href={action.href}>
                  <ActionContent action={action} />
                </Link>
              ) : (
                <ActionContent action={action} />
              )}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ActionContent({ action: { icon: Icon, label } }: { action: MoreAction }) {
  return (
    <>
      {Icon && <Icon className="size-4" aria-hidden />}
      {label}
    </>
  );
}
