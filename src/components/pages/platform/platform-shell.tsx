'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Layers, LayoutDashboard, LogOut, Megaphone, MoreHorizontal, ShieldCheck, Store, Wallet, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Brand } from '@/components/layouts/brand';
import { Button, Dialog, FormError, Input, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';
import { platformApi } from '@/services/api/platform';
import { errorMessage, toHttpError } from '@/services/http';
import { initials } from '@/utils/initials';

export const PLATFORM_ME = ['platform', 'me'] as const;

const NAV: { href: string; label: string; short?: string; icon: LucideIcon; inBar?: boolean }[] = [
  { href: '/plateforme', label: 'Tableau de bord', short: 'Accueil', icon: LayoutDashboard, inBar: true },
  { href: '/plateforme/comptes', label: 'Gestion des clients', short: 'Clients', icon: Store, inBar: true },
  { href: '/plateforme/forfaits', label: 'Forfaits', icon: Layers },
  { href: '/plateforme/evenements', label: 'Événements', icon: CalendarClock },
  { href: '/plateforme/finance', label: 'Finance', icon: Wallet, inBar: true },
  { href: '/plateforme/parrainage', label: 'Parrainage', icon: Megaphone },
];

/**
 * Spec 036 : la console de la plateforme. Sans session valide, l'API répond 404 (R2) : on affiche la connexion.
 * La session vit dans un cookie HttpOnly ; aucun jeton n'est gardé par le navigateur.
 */
export function PlatformShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: PLATFORM_ME, queryFn: platformApi.me, retry: false });
  const logout = useMutation({
    mutationFn: platformApi.logout,
    onSettled: () => queryClient.clear(),
  });

  if (me.isPending) return <Spinner />;
  if (me.isError && [401, 404].includes(toHttpError(me.error).status)) return <PlatformLogin />;
  if (me.isLoadingError) return <p className="p-6 text-sm text-late">{errorMessage(me.error)}</p>;
  return (
    <div data-espace="gestion" className="min-h-dvh bg-paper lg:pl-[248px]">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-ink px-4 py-5 text-white lg:flex">
        <Link href="/plateforme" className="flex items-center gap-2.5 px-2">
          <ConsoleMark />
          <span className="leading-tight">
            <span className="block text-base font-semibold tracking-tight">TABILO</span>
            <span className="block text-xs text-white/45">Console de la plateforme</span>
          </span>
        </Link>
        <SideNav />
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-white/[0.06] p-2.5">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-semibold">
            {initials(me.data.name)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-medium">{me.data.name}</span>
            <span className="flex items-center gap-1 text-xs text-white/45">
              <ShieldCheck className="size-3.5" aria-hidden />
              Équipe TABILO
            </span>
          </span>
          <SignOut onClick={() => logout.mutate()} pending={logout.isPending} className="text-white/60 hover:bg-white/10 hover:text-white" />
        </div>
      </aside>
      <header className="no-print flex items-center gap-2.5 px-4 pt-4 lg:hidden">
        <ConsoleMark dark />
        <span className="text-sm font-medium text-ink-2">Console de la plateforme</span>
      </header>
      <main className="mx-auto w-full max-w-[1240px] px-4 pt-4 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{children}</main>
      <BottomNav onSignOut={() => logout.mutate()} />
    </div>
  );
}

function ConsoleMark({ dark = false }: { dark?: boolean }) {
  return (
    <span aria-hidden className={cn('relative grid size-9 place-items-center rounded-xl text-base font-bold', dark ? 'bg-ink text-white' : 'bg-white text-ink')}>
      T<span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full bg-brand" />
    </span>
  );
}

function SignOut({ onClick, pending, className }: { onClick: () => void; pending: boolean; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-label="Sortir"
      title="Sortir"
      className={`grid size-9 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-50 ${className}`}
    >
      <LogOut className="size-4" aria-hidden />
    </button>
  );
}

const isActive = (pathname: string, href: string) => (href === '/plateforme' ? pathname === href : pathname.startsWith(href));

/** Spec 050, R9. */
function SideNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Console" className="mt-8 flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors', active ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/[0.06] hover:text-white')}
          >
            <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

const BAR_ITEM = 'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-xs font-medium transition-colors duration-(--duree-micro)';
const barTone = (active: boolean) => (active ? 'bg-white/15 text-white' : 'text-white/70');

/** Spec 065, R1 : noire, comme le menu de l'ordinateur, pour ne pas confondre la console et un restaurant. */
function BottomNav({ onSignOut }: { onSignOut: () => void }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = NAV.filter((item) => item.inBar);
  const others = NAV.filter((item) => !item.inBar);
  return (
    <>
      <nav aria-label="Console" className="no-print fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-30 flex rounded-full bg-ink p-1 shadow-pop lg:hidden">
        {primary.map(({ href, label, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(pathname, href) ? 'page' : undefined} className={cn(BAR_ITEM, barTone(isActive(pathname, href)))}>
            <Icon className="size-5" aria-hidden />
            {short ?? label}
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={cn(BAR_ITEM, barTone(others.some(({ href }) => isActive(pathname, href))))}>
          <MoreHorizontal className="size-5" aria-hidden />
          Plus
        </button>
      </nav>
      <Dialog open={open} onOpenChange={setOpen} title="Plus">
        <div className="-mx-2 flex flex-col">
          {others.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className={SHEET_ITEM}>
              <Icon className="size-5 text-ink-3" aria-hidden />
              {label}
            </Link>
          ))}
          <button type="button" onClick={onSignOut} className={SHEET_ITEM}>
            <LogOut className="size-5 text-ink-3" aria-hidden />
            Sortir
          </button>
        </div>
      </Dialog>
    </>
  );
}

const SHEET_ITEM = 'flex min-h-12 items-center gap-3 rounded-lg px-2 text-left text-base text-ink hover:bg-sunken';

function PlatformLogin() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const login = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => platformApi.login(email, password),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: PLATFORM_ME }),
    onError: (failure) => setError(errorMessage(failure)),
  });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    login.mutate({ email: String(form.get('email') ?? ''), password: String(form.get('password') ?? '') });
  }
  return (
    <div data-espace="gestion" className="grid min-h-dvh bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Brand />
          <h1 className="mt-10 text-3xl font-semibold tracking-[-0.03em] text-ink">Console de la plateforme</h1>
          <p className="mt-1.5 text-sm text-ink-2">Réservée à l’équipe TABILO.</p>
          <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
            <Input label="Adresse e-mail" name="email" type="email" autoComplete="username" autoFocus />
            <Input label="Mot de passe" name="password" type="password" autoComplete="current-password" />
            <FormError message={error} />
            <Button type="submit" size="lg" loading={login.isPending}>
              Se connecter
            </Button>
          </form>
        </div>
      </main>
      <aside aria-hidden className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute -top-40 -right-32 size-[560px] rounded-full bg-brand/30 blur-[120px]" />
        <div className="absolute -bottom-48 -left-24 size-[480px] rounded-full bg-progress/25 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <p className="max-w-md text-3xl leading-[1.15] font-semibold tracking-[-0.03em]">Chaque restaurant, chaque abonnement, chaque encaissement.</p>
          <p className="mt-4 text-sm text-white/50">Revenu, relances et formules, au même endroit.</p>
        </div>
      </aside>
    </div>
  );
}
