'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { SearchField } from '@/components/ui/filters';
import type { AccountState, PlatformTenantRow } from '@/contracts';
import { useUrlParam } from '@/hooks/use-url-param';
import { cn } from '@/lib/utils';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { dateFr, daysFrom, relativeDay } from './platform-dashboard-logic';
import { AccountStatus, SectionTabs } from './platform-ui';
import { Avatar } from '@/components/ui/avatar';

const PAGE = 50;
const FILTERS: { value: AccountState | 'all'; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'trial', label: 'Essai' },
  { value: 'active', label: 'Actifs' },
  { value: 'past_due', label: 'En retard' },
  { value: 'suspended', label: 'Suspendus' },
];
/** Échéance à moins d'une semaine : à surveiller ; dépassée : en retard. */
function dueTone(days: number) {
  if (days < 0) return 'text-late';
  if (days <= 7) return 'text-call-ink';
  return 'text-ink-3';
}

/** Spec 036, P1 : les comptes clients, leur état et leur activité, d'un coup d'œil. */
export function TenantsPage() {
  const selected = useSearchParams().toString();
  const hrefOf = (id: string) => `/plateforme/comptes/${id}${selected && `?${selected}`}`;
  const [state, setState] = useUrlParam('etat', 'all', FILTERS.map((filter) => filter.value));
  const [q, setQ] = useUrlParam<string>('q', '');
  // L'adresse suit la frappe avec un léger retard : le champ garde sa propre valeur, et se vide si l'adresse perd la recherche.
  const [typed, setTyped] = useState(q);
  useEffect(() => {
    if (q === '' && !new URLSearchParams(window.location.search).has('q')) setTyped('');
  }, [q]);
  const search = (value: string) => {
    setTyped(value);
    setQ(value);
  };
  const selection = `${state} ${q}`;
  const [shown, setShown] = useState({ selection, count: PAGE });
  const count = shown.selection === selection ? shown.count : PAGE;
  const query = useQuery({
    queryKey: ['platform', 'tenants', state, q],
    queryFn: () => platformApi.tenants({ state: state === 'all' ? undefined : state, q: q.trim() || undefined }),
    placeholderData: keepPreviousData,
  });
  const tenants = query.data ?? [];

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        compact
        className="mb-0 max-sm:mb-0"
        title="Clients"
        description="Les restaurants abonnés, leur formule, leur échéance et leur activité."
        actions={query.isSuccess && <p className="tabular text-sm text-ink-2">{`${tenants.length} compte${tenants.length > 1 ? 's' : ''}`}</p>}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <SearchField label="Rechercher un client" placeholder="Nom, téléphone, e-mail, reçu…" value={typed} onChange={search} className="sm:order-last sm:w-80" />
        <SectionTabs label="État" value={state} onChange={setState} tabs={FILTERS} />
      </div>

      {query.isPending ? (
        <Spinner />
      ) : query.isLoadingError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : tenants.length === 0 ? (
        <EmptyState title="Aucun compte" description="Aucun compte ne correspond à ce filtre." />
      ) : (
        <>
          <Card className={cn('overflow-hidden transition-opacity', query.isPlaceholderData && 'opacity-70')}>
            <TenantTable tenants={tenants.slice(0, count)} hrefOf={hrefOf} />
            <ul aria-label="Comptes clients" className="divide-y divide-line lg:hidden">
              {tenants.slice(0, count).map((row) => (
                <TenantLine key={row.id} row={row} href={hrefOf(row.id)} />
              ))}
            </ul>
          </Card>
          {tenants.length > count && (
            <Button variant="secondary" className="self-center" onClick={() => setShown({ selection, count: count + PAGE })}>
              Afficher la suite
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function TenantTable({ tenants, hrefOf }: { tenants: PlatformTenantRow[]; hrefOf: (id: string) => string }) {
  const router = useRouter();
  const busiest = Math.max(1, ...tenants.map((row) => row.orders30d));
  return (
    <table className="hidden w-full text-left text-sm lg:table">
      <thead>
        <tr className="border-b border-line bg-paper/60 text-xs text-ink-3">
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
          const href = hrefOf(row.id);
          return (
            <tr key={row.id} onClick={() => router.push(href)} className="group cursor-pointer transition-colors hover:bg-paper">
              <td className="py-3.5 pr-4 pl-6">
                <div className="flex items-center gap-3">
                  <Avatar tinted name={row.name} />
                  <div className="min-w-0">
                    <Link href={href} onClick={(event) => event.stopPropagation()} className="block truncate font-medium text-ink outline-none focus-visible:underline">
                      {row.name}
                    </Link>
                    <p className="text-sm text-ink-3">{row.eventMode ? 'Pass Événement' : row.planName}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3.5">
                <AccountStatus state={row.accountState} eventMode={row.eventMode && !row.manuallySuspended} />
              </td>
              <td className="px-4 py-3.5">
                {row.eventMode ? (
                  <span className="text-ink-3">Sans échéance</span>
                ) : (
                  <>
                    <p className="tabular text-ink">{dateFr(row.paidUntil)}</p>
                    <p className={cn('text-sm', dueTone(due))}>{relativeDay(due)}</p>
                  </>
                )}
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

function TenantLine({ row, href }: { row: PlatformTenantRow; href: string }) {
  const due = daysFrom(row.paidUntil);
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-paper">
        <Avatar tinted name={row.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{row.name}</span>
          <span className="block text-sm text-ink-2">{row.eventMode ? 'Pass Événement' : row.planName}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <AccountStatus state={row.accountState} eventMode={row.eventMode && !row.manuallySuspended} />
          {!row.eventMode && <span className={cn('text-sm', dueTone(due))}>{relativeDay(due)}</span>}
        </span>
      </Link>
    </li>
  );
}
