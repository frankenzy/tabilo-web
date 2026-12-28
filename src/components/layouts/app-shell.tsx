'use client';

import * as Menu from '@radix-ui/react-dropdown-menu';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronsUpDown, LogOut, MoreHorizontal, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { estKey, useEstablishmentId, useTimezone } from '@/hooks/use-establishment';
import { cn } from '@/lib/utils';
import { notificationsApi } from '@/services/api';
import { signOut } from '@/services/auth/session';
import { useStaffRealtime } from '@/services/realtime/use-staff-realtime';
import { useAuthStore, useMembership } from '@/stores/auth.store';
import { useRealtimeStore } from '@/stores/realtime.store';
import { formatDateTime } from '@/utils/time';
import { useCountToTake } from '@/components/pages/requests/use-requests';
import { IncomingCalls } from '@/components/pages/requests/incoming-calls';
import { ReceiptSheet } from '@/components/pages/receipts/receipt-sheet';
import { EstablishmentLogo } from '@/components/ui/establishment-logo';
import { AccountBanner } from './account-banner';
import { OfflineBanner } from './offline-banner';
import { TermsGate } from './terms-gate';
import { Brand } from './brand';
import { visibleNav, type NavItem } from './navigation';
import { initials } from '@/utils/initials';

const MENU = 'glass z-50 rounded-[20px] p-1.5 animate-rise';
const MENU_ITEM = 'flex cursor-pointer items-center gap-2.5 rounded-[14px] px-3 py-2 min-h-11 text-sm text-ink outline-none pointer-fine:min-h-9 data-[highlighted]:bg-ink/[0.06]';

export function AppShell({ children }: { children: ReactNode }) {
  const establishmentId = useEstablishmentId();
  useStaffRealtime(establishmentId);
  const pathname = usePathname();
  const membership = useMembership();
  const items = visibleNav(membership?.permissions ?? []);
  const primary = items.slice(0, 4);
  const overflow = items.slice(4);
  const isActive = (item: NavItem) => pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <div data-espace="gestion" className="min-h-dvh [--sous-la-barre:4rem] has-data-offline:[--sous-la-barre:7.5rem] lg:pl-[16.5rem]">
      <aside className="glass no-print fixed inset-y-3 left-3 z-30 hidden w-60 flex-col rounded-[26px] px-3 py-4 lg:flex">
        <Link href="/app" className="px-2.5 pt-1">
          <Brand />
        </Link>
        <div className="mt-5">
          <EstablishmentSwitcher />
        </div>
        <nav aria-label="Navigation principale" className="mt-4 flex flex-1 flex-col gap-0.5">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item) ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-[color,background-color,box-shadow] duration-(--duree-micro) ease-apple',
                isActive(item)
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06),0_4px_12px_-4px_rgb(0_0_0/0.14)]'
                  : 'text-ink-2 hover:bg-ink/[0.05] hover:text-ink',
              )}
            >
              <item.icon className={cn('size-[18px]', isActive(item) ? 'text-brand' : 'text-ink-3')} aria-hidden />
              {item.label}
              {item.href === '/app/commandes' && <ToTakeBadge className="ml-auto" />}
            </Link>
          ))}
        </nav>
        <UserMenu side="top" />
      </aside>

      <header className="no-print pointer-events-none sticky top-0 z-30 flex items-center justify-between gap-2 px-3 pt-3 lg:px-8">
        <div className="glass pointer-events-auto min-w-0 rounded-full py-1 pr-1 pl-1 lg:hidden">
          <EstablishmentSwitcher compact />
        </div>
        <div className="hidden lg:block" />
        <div className="glass pointer-events-auto flex h-12 items-center gap-0.5 rounded-full pr-1 pl-3">
          <ConnectionStatus />
          <Notifications />
          <div className="lg:hidden">
            <UserMenu side="bottom" compact />
          </div>
        </div>
      </header>

      {/* Spec 035 : échéance de l'abonnement ; spec 041 : nouvelle version des conditions. */}
      <OfflineBanner />
      <AccountBanner />
      <TermsGate />

      <div key={pathname} className="w-full animate-page-in px-4 pt-4 pb-32 sm:pt-5 lg:px-8 lg:pb-12">
        {children}
      </div>

      {/* Spec 029, R6 : appels et messages en bas de l'écran, sur toutes les pages. */}
      {establishmentId && <IncomingCalls />}
      {/* Spec 049, R6 : le reçu s'ouvre après chaque règlement, sur toutes les pages. */}
      {establishmentId && <ReceiptSheet />}

      <nav
        aria-label="Navigation principale"
        className="no-print fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-30 flex rounded-full bg-surface p-1 shadow-pop ring-1 ring-line lg:hidden"
      >
        {primary.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item) ? 'page' : undefined}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[10.5px] font-medium transition-colors duration-(--duree-micro)',
              isActive(item) ? 'bg-ink/[0.07] text-brand' : 'text-ink-2',
            )}
          >
            <span className="relative">
              <item.icon className="size-5" aria-hidden />
              {item.href === '/app/commandes' && <ToTakeBadge className="absolute -top-2 left-3" />}
            </span>
            <span className="max-w-full truncate">{item.short ?? item.label}</span>
          </Link>
        ))}
        {overflow.length > 0 && (
          <Menu.Root>
            <Menu.Trigger
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[10.5px] font-medium transition-colors duration-(--duree-micro)',
                overflow.some(isActive) ? 'bg-ink/[0.07] text-brand' : 'text-ink-2',
              )}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              Plus
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content side="top" align="end" sideOffset={8} className={cn(MENU, 'min-w-52')}>
                {overflow.map((item) => (
                  <Menu.Item key={item.href} asChild>
                    <Link href={item.href} className={MENU_ITEM}>
                      <item.icon className="size-4 text-ink-3" aria-hidden />
                      {item.label}
                    </Link>
                  </Menu.Item>
                ))}
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        )}
      </nav>
    </div>
  );
}

function ToTakeBadge({ className }: { className: string }) {
  const count = useCountToTake();
  if (count === 0) return null;
  return (
    <span key={count} className={cn('tabular grid h-5 min-w-5 animate-pop-in place-items-center rounded-full bg-brand-fill px-1 text-xs font-semibold text-white', className)}>
      {count > 99 ? '99+' : count}
      <span className="sr-only"> à prendre</span>
    </span>
  );
}

function EstablishmentSwitcher({ compact }: { compact?: boolean }) {
  const me = useAuthStore((state) => state.me);
  const select = useAuthStore((state) => state.selectEstablishment);
  const membership = useMembership();
  const queryClient = useQueryClient();
  if (!me || !membership) return null;
  // Spec 031, R8 : le logo de l'établissement sélectionné, à côté de son nom.
  const label = (
    <span className="flex min-w-0 items-center gap-2.5 text-left">
      <EstablishmentLogo name={membership.establishment.name} logoImageId={membership.establishment.logoImageId ?? null} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">{membership.establishment.name}</span>
        {!compact && <span className="block truncate text-xs text-ink-3">{membership.role.name}</span>}
      </span>
    </span>
  );
  if (me.memberships.length < 2) return <div className="px-2">{label}</div>;
  return (
    <Menu.Root>
      <Menu.Trigger className="flex w-full items-center justify-between gap-2 rounded-full px-2 py-1.5 transition-colors hover:bg-ink/[0.05]" aria-label="Changer d’établissement">
        {label}
        <ChevronsUpDown className="size-4 shrink-0 text-ink-3" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" sideOffset={6} className={cn(MENU, 'min-w-56')}>
          {me.memberships.map((m) => (
            <Menu.Item
              key={m.establishment.id}
              className={MENU_ITEM}
              onSelect={() => {
                select(m.establishment.id);
                queryClient.clear();
              }}
            >
              {m.establishment.name}
              <span className="ml-auto text-xs text-ink-3">{m.role.name}</span>
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ConnectionStatus() {
  const status = useRealtimeStore((state) => state.status);
  const label = status === 'live' ? 'En direct' : status === 'connecting' ? 'Connexion…' : 'Hors ligne · actualisation toutes les 5 s';
  return (
    <span role="status" className="mr-1 flex items-center gap-1.5 text-xs text-ink-2" title={label}>
      <span className={cn('size-2 rounded-full', status === 'live' ? 'bg-done' : status === 'connecting' ? 'bg-wait-ink' : 'bg-late')} aria-hidden />
      <span className="max-sm:sr-only">{status === 'offline' ? 'Hors ligne' : label}</span>
    </span>
  );
}

function Notifications() {
  const establishmentId = useEstablishmentId();
  const timezone = useTimezone();
  const queryClient = useQueryClient();
  const key = estKey(establishmentId, 'notifications');
  const { data } = useQuery({ queryKey: key, queryFn: () => notificationsApi.list(establishmentId), refetchInterval: 60_000 });
  const readAll = useMutation({
    mutationFn: () => notificationsApi.readAll(establishmentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const unread = data?.unread ?? 0;

  return (
    <Menu.Root onOpenChange={(open) => !open && unread > 0 && readAll.mutate()}>
      <Menu.Trigger className="relative grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-ink/[0.06] hover:text-ink" aria-label={unread > 0 ? `Notifications, ${unread} non lues` : 'Notifications'}>
        <Bell className="size-[18px]" aria-hidden />
        {unread > 0 && (
          <span className="tabular absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-brand-fill px-1 text-[10px] leading-4 font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className={cn(MENU, 'max-h-[70dvh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto')}>
          <Menu.Label className="px-3 py-2 text-[13px] font-medium text-ink-3">Notifications</Menu.Label>
          {!data || data.items.length === 0 ? (
            <p className="px-3 pb-3 text-sm text-ink-2">Aucune notification.</p>
          ) : (
            data.items.map((notification) => (
              <div key={notification.id} className="flex gap-2.5 rounded-lg px-3 py-2">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', notification.readAt ? 'bg-transparent' : 'bg-brand')} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{notification.title}</p>
                  <p className="truncate text-[13px] text-ink-2">{notification.body}</p>
                  <p className="text-xs text-ink-3">{formatDateTime(notification.createdAt, timezone)}</p>
                </div>
              </div>
            ))
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function UserMenu({ side, compact }: { side: 'top' | 'bottom'; compact?: boolean }) {
  const me = useAuthStore((state) => state.me);
  const router = useRouter();
  const queryClient = useQueryClient();
  if (!me) return null;

  async function logout() {
    await signOut();
    queryClient.clear();
    router.replace('/login');
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        className={cn('flex items-center gap-2.5 text-left transition-colors hover:bg-ink/[0.05]', compact ? 'rounded-full p-1.5' : 'w-full rounded-[18px] p-2')}
        aria-label="Mon compte"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-b from-ink-2 to-ink text-xs font-semibold text-white">{initials(`${me.firstName} ${me.lastName}`)}</span>
        {!compact && (
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">
              {me.firstName} {me.lastName}
            </span>
            <span className="block truncate text-xs text-ink-3">{me.email}</span>
          </span>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content side={side} align="end" sideOffset={6} className={cn(MENU, 'min-w-52')}>
          <Menu.Item asChild>
            <Link href="/app/compte" className={MENU_ITEM}>
              <UserRound className="size-4 text-ink-3" aria-hidden />
              Mon compte
            </Link>
          </Menu.Item>
          <Menu.Item className={MENU_ITEM} onSelect={() => void logout()}>
            <LogOut className="size-4 text-ink-3" aria-hidden />
            Se déconnecter
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
