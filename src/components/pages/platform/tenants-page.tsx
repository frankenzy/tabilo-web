'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, ErrorState, Spinner } from '@/components/ui';
import type { AccountState, PlatformTenantRow } from '@/contracts';
import { cn } from '@/lib/utils';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { daysFrom, relativeDay } from './platform-dashboard-logic';
import { AccountStatus, ConsoleHeader, Monogram } from './platform-ui';

const FILTERS: { value: AccountState | 'all'; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'trial', label: 'Essai' },
  { value: 'active', label: 'Actifs' },
  { value: 'past_due', label: 'En retard' },
  { value: 'suspended', label: 'Suspendus' },
];
export const dateFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** Échéance à moins d'une semaine : à surveiller ; dépassée : en retard. */
function dueTone(days: number) {
  if (days < 0) return 'text-late';
  if (days <= 7) return 'text-call-ink';
  return 'text-ink-3';
}

/** Spec 036, P1 : les comptes clients, leur état et leur activité, d'un coup d'œil. */
export function TenantsPage() {
  const [state, setState] = useState<AccountState | 'all'>('all');
  const [q, setQ] = useState('');
  const query = useQuery({
    queryKey: ['platform', 'tenants', state, q],
    queryFn: () => platformApi.tenants({ state: state === 'all' ? undefined : state, q: q.trim() || undefined }),
    placeholderData: keepPreviousData,
  });
  const tenants = query.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <ConsoleHeader
        title="Comptes clients"
        description="Les restaurants abonnés, leur formule, leur échéance et leur activité."
        aside={
          query.data && (
            <p className="sm:text-right">
              <span className="tabular block text-[28px] leading-none font-semibold tracking-[-0.03em] text-ink">{tenants.length}</span>
              <span className="text-[13px] text-ink-3">compte{tenants.length > 1 ? 's' : ''} affiché{tenants.length > 1 ? 's' : ''}</span>
            </p>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-sunken p-1" role="tablist" aria-label="État">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              role="tab"
              aria-selected={state === filter.value}
              onClick={() => setState(filter.value)}
              className={cn(
                'shrink-0 rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                state === filter.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <label className="relative block w-full sm:max-w-[300px]">
          <span className="sr-only">Rechercher un compte</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Nom du compte"
            className="h-10 w-full rounded-xl border border-line bg-surface pr-10 pl-10 text-[14px] text-ink outline-none transition-shadow placeholder:text-ink-3 focus:border-ink-3 focus:ring-4 focus:ring-ink/5 [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => setQ('')}
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </label>
      </div>

      {query.isPending ? (
        <Spinner />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : tenants.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-line py-14">
          <EmptyState title="Aucun compte" description="Aucun compte ne correspond à ce filtre." />
        </div>
      ) : (
        <section
          aria-busy={query.isFetching}
          className={cn(
            'overflow-hidden rounded-[20px] bg-surface shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line transition-opacity',
            query.isFetching && 'opacity-70',
          )}
        >
          <TenantTable tenants={tenants} />
          <ul className="divide-y divide-line lg:hidden">
            {tenants.map((row) => (
              <TenantCard key={row.id} row={row} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TenantTable({ tenants }: { tenants: PlatformTenantRow[] }) {
  const router = useRouter();
  const busiest = Math.max(1, ...tenants.map((row) => row.orders30d));
  return (
    <table className="hidden w-full text-left text-[14px] lg:table">
      <thead>
        <tr className="border-b border-line bg-paper/60 text-[12px] text-ink-3">
          <th className="py-3 pr-4 pl-6 font-medium">Compte</th>
          <th className="px-4 py-3 font-medium">État</th>
          <th className="px-4 py-3 font-medium">Échéance</th>
          <th className="px-4 py-3 text-right font-medium">Étab.</th>
          <th className="px-4 py-3 text-right font-medium">Tables</th>
          <th className="w-[180px] px-4 py-3 font-medium">Commandes 30 j</th>
          <th className="px-4 py-3 font-medium">Dernière activité</th>
          <th className="w-12" />
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {tenants.map((row) => {
          const due = daysFrom(row.paidUntil);
          const href = `/plateforme/comptes/${row.id}`;
          return (
            <tr key={row.id} onClick={() => router.push(href)} className="group cursor-pointer transition-colors hover:bg-paper">
              <td className="py-3.5 pr-4 pl-6">
                <div className="flex items-center gap-3">
                  <Monogram name={row.name} />
                  <div className="min-w-0">
                    <Link href={href} onClick={(event) => event.stopPropagation()} className="block truncate font-medium text-ink outline-none focus-visible:underline">
                      {row.name}
                    </Link>
                    <p className="text-[13px] text-ink-3">{row.planName}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3.5">
                <AccountStatus state={row.accountState} />
              </td>
              <td className="px-4 py-3.5">
                <p className="tabular text-ink">{dateFr(row.paidUntil)}</p>
                <p className={cn('text-[13px]', dueTone(due))}>{relativeDay(due)}</p>
              </td>
              <td className="tabular px-4 py-3.5 text-right text-ink">{row.establishments}</td>
              <td className="tabular px-4 py-3.5 text-right text-ink">{row.tables}</td>
              <td className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="tabular w-10 text-right text-ink">{row.orders30d.toLocaleString('fr-FR')}</span>
                  <span aria-hidden className="h-1.5 flex-1 rounded-full bg-sunken">
                    <span className="block h-full rounded-full bg-progress/70" style={{ width: `${(row.orders30d / busiest) * 100}%` }} />
                  </span>
                </div>
              </td>
              <td className="px-4 py-3.5 text-ink-2">{row.lastActivity ? relativeDay(daysFrom(row.lastActivity)) : <span className="text-ink-3">Jamais</span>}</td>
              <td className="pr-4">
                <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TenantCard({ row }: { row: PlatformTenantRow }) {
  const due = daysFrom(row.paidUntil);
  return (
    <li>
      <Link href={`/plateforme/comptes/${row.id}`} className="block px-5 py-4 transition-colors hover:bg-paper">
        <div className="flex items-center gap-3">
          <Monogram name={row.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-ink">{row.name}</p>
            <p className="text-[13px] text-ink-3">{row.planName}</p>
          </div>
          <AccountStatus state={row.accountState} />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-3 text-[13px] [&_dt]:whitespace-nowrap">
          <div>
            <dt className="text-ink-3">Échéance</dt>
            <dd className={cn('font-medium', dueTone(due))}>{relativeDay(due)}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Tables</dt>
            <dd className="tabular font-medium text-ink">{row.tables}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Commandes 30 j</dt>
            <dd className="tabular font-medium text-ink">{row.orders30d.toLocaleString('fr-FR')}</dd>
          </div>
        </dl>
      </Link>
    </li>
  );
}
