'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, LayoutDashboard, LogOut, Megaphone, ShieldCheck, Store, Wallet } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Brand } from '@/components/layouts/brand';
import { Button, FormError, Input, Spinner } from '@/components/ui';
import { platformApi } from '@/services/api/platform';
import { errorMessage, toHttpError } from '@/services/http';
import { initials } from '@/utils/initials';

export const PLATFORM_ME = ['platform', 'me'] as const;

const NAV = [
  { href: '/plateforme', label: 'Tableau de bord', short: 'Accueil', icon: LayoutDashboard },
  { href: '/plateforme/comptes', label: 'Gestion des clients', short: 'Clients', icon: Store },
  { href: '/plateforme/forfaits', label: 'Forfaits', icon: Layers },
  { href: '/plateforme/finance', label: 'Finance', icon: Wallet },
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
  if (me.isError) {
    const status = toHttpError(me.error).status;
    return status === 404 || status === 401 ? <PlatformLogin /> : <p className="p-6 text-sm text-late">{errorMessage(me.error)}</p>;
  }
  return (
    <div data-espace="gestion" className="min-h-dvh bg-paper lg:pl-[248px]">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-ink px-4 py-5 text-white lg:flex">
        <Link href="/plateforme" className="flex items-center gap-2.5 px-2">
          <ConsoleMark />
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">TABILO</span>
            <span className="block text-[12px] text-white/45">Console de la plateforme</span>
          </span>
        </Link>
        <PlatformNav className="mt-8 flex-col" />
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-white/[0.06] p-2.5">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-[13px] font-semibold">
            {initials(me.data.name)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium">{me.data.name}</span>
            <span className="flex items-center gap-1 text-[12px] text-white/45">
              <ShieldCheck className="size-3.5" aria-hidden />
              Équipe TABILO
            </span>
          </span>
          <SignOut onClick={() => logout.mutate()} pending={logout.isPending} className="text-white/60 hover:bg-white/10 hover:text-white" />
        </div>
      </aside>
      <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden">
        <Link href="/plateforme" aria-label="Console de la plateforme" className="shrink-0">
          <Brand className="max-sm:text-[0px]" />
        </Link>
        <PlatformNav className="mx-auto min-w-0 overflow-x-auto" />
        <SignOut onClick={() => logout.mutate()} pending={logout.isPending} className="text-ink-2 hover:bg-sunken hover:text-ink" />
      </header>
      <main className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}

function ConsoleMark() {
  return (
    <span aria-hidden className="relative grid size-9 place-items-center rounded-[11px] bg-white text-[15px] font-bold text-ink">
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

/** Spec 050, R9. */
function PlatformNav({ className }: { className: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/plateforme' ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label="Console" className={`flex gap-1 ${className}`}>
      {NAV.map(({ href, label, short, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'flex shrink-0 items-center gap-3 rounded-xl bg-ink px-3 py-2 text-[14px] font-medium whitespace-nowrap text-white lg:bg-white/10'
                : 'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium whitespace-nowrap text-ink-2 transition-colors hover:text-ink lg:text-white/60 lg:hover:bg-white/[0.06] lg:hover:text-white'
            }
          >
            <Icon className="hidden size-[18px] lg:block" strokeWidth={1.8} aria-hidden />
            {short ? (
              <>
                <span className="lg:hidden">{short}</span>
                <span className="max-lg:hidden">{label}</span>
              </>
            ) : (
              label
            )}
          </Link>
        );
      })}
    </nav>
  );
}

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
          <h1 className="mt-10 text-[28px] font-semibold tracking-[-0.03em] text-ink">Console de la plateforme</h1>
          <p className="mt-1.5 text-[14px] text-ink-2">Réservée à l’équipe TABILO.</p>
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
          <p className="max-w-md text-[30px] leading-[1.15] font-semibold tracking-[-0.03em]">Chaque restaurant, chaque abonnement, chaque encaissement.</p>
          <p className="mt-4 text-[14px] text-white/50">Revenu, relances et formules, au même endroit.</p>
        </div>
      </aside>
    </div>
  );
}
