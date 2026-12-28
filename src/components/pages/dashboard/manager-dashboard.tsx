import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useActiveRequests, useFloor } from '@/components/pages/requests/use-requests';
import { Card, ErrorState, PageHeader } from '@/components/ui';
import { ArrivalItem, ArrivalScope } from '@/components/ui/arrival';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import type { LiveOverview } from '@/contracts';
import { estKey, useEstablishmentId, useLiveRefetchInterval } from '@/hooks/use-establishment';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import { analyticsApi, floorApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { formatDuration } from '@/utils/time';
import { FloorPlan } from './floor-plan';
import { CashCard, useSales } from './sales-row';
import { toHandle } from './to-handle';
import { TopItems } from './top-items';
import { UnpaidAlertsPanel } from './unpaid-alerts';
import { useRequestCards } from './use-request-cards';

const SHOWN = 3;

export function useLive() {
  const establishmentId = useEstablishmentId();
  const refetchInterval = useLiveRefetchInterval();
  return useQuery({
    queryKey: estKey(establishmentId, 'live'),
    queryFn: () => analyticsApi.live(establishmentId),
    refetchInterval: Math.min(refetchInterval, 30_000),
  });
}

export function useTablesOverview() {
  const establishmentId = useEstablishmentId();
  const refetchInterval = useLiveRefetchInterval();
  return useQuery({
    queryKey: estKey(establishmentId, 'tables-overview'),
    queryFn: () => floorApi.tablesOverview(establishmentId),
    refetchInterval: Math.min(refetchInterval, 10_000),
  });
}

/** Spec 063, R6 à R11 : ce qu'il faut faire, puis la salle, puis les chiffres. */
export function ManagerDashboard() {
  const now = useNow();
  const live = useLive();
  const active = useActiveRequests();
  const floor = useFloor();
  const overview = useTablesOverview();
  const today = useSales('day');
  const { viewer, card, dialogs } = useRequestCards(now);
  const queries = [live, active, floor, overview];
  const failed = queries.find((query) => query.isLoadingError);

  if (failed) {
    return <ErrorState message={errorMessage(failed.error)} onRetry={() => queries.forEach((query) => void query.refetch())} />;
  }
  if (!live.data || !active.data || !floor.data || !overview.data) {
    return (
      <>
        <PageHeader title="Tableau de bord" className="mb-4 sm:mb-6" />
        <SkeletonScreen>
          <Skeleton className="h-24" />
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-80 lg:order-last" />
            <Skeleton className="h-96 lg:col-span-2" />
          </div>
        </SkeletonScreen>
      </>
    );
  }

  const waiting = toHandle(active.data.items, now);
  const others = waiting.length - SHOWN;
  return (
    <ArrivalScope>
      <PageHeader title="Tableau de bord" className="mb-4 sm:mb-6" />
      <UnpaidAlertsPanel currency={overview.data.currency} />
      <Counters live={live.data} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <section aria-labelledby="to-handle-title" className="min-w-0 lg:order-last">
          <h2 id="to-handle-title" className="text-base font-semibold text-ink">
            À traiter
          </h2>
          {waiting.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 rounded-(--radius-card) bg-done-soft px-4 py-3 text-sm text-done">
              <ShieldCheck className="size-4" aria-hidden />
              Tout est pris en charge
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {waiting.slice(0, SHOWN).map((request) => (
                <ArrivalItem key={request.id} id={request.id}>
                  {card(request)}
                </ArrivalItem>
              ))}
            </ul>
          )}
          {others > 0 && viewer.can('requests.handle') && (
            <Link href="/app/commandes" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">
              {others === 1 ? 'Voir l’autre' : `Voir les ${others} autres`}
            </Link>
          )}
        </section>
        <div className="min-w-0 lg:col-span-2">
          <FloorPlan areas={floor.data} overview={overview.data.tables} requests={active.data.items} now={now} viewer={viewer} card={card} />
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <CashCard />
        <Team staff={live.data.staff} />
        <Card className="p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">Top 3 du jour</h2>
          {today.isLoadingError ? (
            <ErrorState message={errorMessage(today.error)} onRetry={() => void today.refetch()} />
          ) : today.data ? (
            <TopItems items={today.data.topItems} period="day" />
          ) : (
            <Skeleton className="mt-3 h-56" />
          )}
        </Card>
      </div>
      {dialogs}
    </ArrivalScope>
  );
}

function Counters({ live }: { live: LiveOverview }) {
  return (
    <dl className="grid grid-cols-3 divide-x divide-line rounded-(--radius-card) bg-surface py-3 ring-1 ring-line sm:py-4">
      <Counter label="En attente" value={live.pending + live.assigned} hint={live.oldestPendingSeconds ? `depuis ${formatDuration(live.oldestPendingSeconds)}` : undefined} />
      <Counter
        label={
          <>
            Prises<span className="max-sm:hidden"> en charge</span>
          </>
        }
        value={live.accepted + live.inProgress}
      />
      <Counter label="En retard" value={live.late} late={live.late > 0} />
    </dl>
  );
}

function Counter({ label, value, hint, late = false }: { label: React.ReactNode; value: number; hint?: string; late?: boolean }) {
  return (
    <div className="min-w-0 px-3 sm:px-5">
      <dt className="text-sm font-medium text-ink-2">{label}</dt>
      <dd className={cn('tabular mt-1 text-3xl leading-none font-semibold tracking-tight', late ? 'text-late' : 'text-ink')}>
        <span key={value} className="inline-block animate-number-in">
          {value}
        </span>
      </dd>
      {hint && <dd className="mt-1 text-xs text-ink-2">{hint}</dd>}
    </div>
  );
}

function Team({ staff }: { staff: LiveOverview['staff'] }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-base font-semibold text-ink">Qui traite quoi</h2>
      {staff.length === 0 ? (
        <p className="mt-3 text-sm text-ink-2">Aucun membre habilité à traiter des demandes.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {staff.map((member) => {
            const total = member.assigned + member.accepted + member.inProgress;
            return (
              <li key={member.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate font-medium text-ink">
                  {member.firstName} {member.lastName}
                </span>
                <span className="tabular shrink-0 text-ink-2">{total === 0 ? 'Disponible' : `${total} demande${total > 1 ? 's' : ''} · ${member.inProgress} en cours`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
