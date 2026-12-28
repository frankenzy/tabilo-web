import { ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useActiveRequests } from '@/components/pages/requests/use-requests';
import { tableCounts } from '@/components/pages/tables/tables-logic';
import { Card, Dialog, ErrorState, PageHeader } from '@/components/ui';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import type { SalesOverview, SalesPeriod, ServiceRequest, TimelineBucket } from '@/contracts';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/http';
import { currencyDigits, formatMoney } from '@/utils/money';
import { useLive, useTablesOverview } from './manager-dashboard';
import { outstandingDetail, plural, SalesPeriodFilter, servedDetail, Trend, useSales } from './sales-row';
import { overdue } from './to-handle';
import { periodLabel, salesTrend } from './today-logic';
import { TopItems } from './top-items';
import { UnpaidAlertsPanel, WrittenOffDialog } from './unpaid-alerts';
import { useRequestCards } from './use-request-cards';

const BARS: Record<SalesPeriod, { bucket: TimelineBucket; title: string }> = {
  day: { bucket: 'hour', title: 'Encaissé par heure' },
  month: { bucket: 'day', title: 'Encaissé par jour' },
  year: { bucket: 'month', title: 'Encaissé par mois' },
};

/** Spec 063, R12 à R19 : les ventes, ce qui cloche, puis le détail. */
export function OwnerDashboard() {
  const [period, setPeriod] = useState<SalesPeriod>('day');
  const sales = useSales(period);
  const live = useLive();
  const active = useActiveRequests();
  const overview = useTablesOverview();
  const queries = [sales, live, active, overview];
  const failed = queries.find((query) => query.isLoadingError);
  const header = <PageHeader title="Tableau de bord" className="mb-4 sm:mb-6" actions={<SalesPeriodFilter period={period} onChange={setPeriod} />} />;

  if (failed) {
    return (
      <>
        {header}
        <ErrorState message={errorMessage(failed.error)} onRetry={() => queries.forEach((query) => void query.refetch())} />
      </>
    );
  }
  if (!sales.data || !live.data || !active.data || !overview.data) {
    return (
      <>
        {header}
        <SkeletonScreen>
          <Skeleton className="h-40" />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="mt-6 h-72" />
        </SkeletonScreen>
      </>
    );
  }
  const data = sales.data;
  const waiting = live.data.pending + live.data.assigned;
  return (
    <>
      {header}
      <UnpaidAlertsPanel currency={data.currency} />
      <div className={cn('transition-opacity duration-(--duree-micro) ease-apple', sales.isPlaceholderData && 'opacity-60')}>
        <Figures sales={data} />
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
          <Problems sales={data} requests={active.data.items} />
          <SalesChart sales={data} />
          <TopCard sales={data} />
        </div>
      </div>
      <Link
        href="/app/tables"
        className="mt-6 flex min-h-14 items-center justify-between gap-3 rounded-(--radius-card) bg-surface px-4 py-3 text-sm font-medium text-ink ring-1 ring-line hover:bg-sunken/50 sm:px-5"
      >
        {roomSummary(tableCounts(overview.data.tables).occupied, waiting)}
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
      </Link>
    </>
  );
}

function roomSummary(occupied: number, waiting: number): string {
  const tables = occupied === 0 ? 'Aucune table occupée' : `${plural(occupied, 'table')} occupée${occupied > 1 ? 's' : ''}`;
  return `${tables}, ${waiting === 0 ? 'aucune demande en attente' : `${plural(waiting, 'demande')} en attente`}`;
}

function Figures({ sales }: { sales: SalesOverview }) {
  const { current, previous, outstanding, currency, period, previousDayPaidMinor } = sales;
  const paid = formatMoney(current.paidMinor, currency);
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="col-span-2 rounded-(--radius-card) bg-surface p-4 ring-1 ring-line sm:p-5">
        <dt className="text-sm font-medium text-ink-2">Total encaissé</dt>
        <dd className="tabular mt-1 text-4xl leading-tight font-bold whitespace-nowrap text-ink sm:text-5xl">
          <span key={paid} className="inline-block animate-number-in">
            {paid}
          </span>
        </dd>
        <dd className="mt-1 text-sm text-ink-2">
          {plural(current.paidOrders, 'commande')} réglée{current.paidOrders > 1 && 's'}
        </dd>
        <dd className="text-sm text-ink-2">
          <Trend trend={salesTrend(current.paidMinor, previous.paidMinor)} period={period} />
        </dd>
        {previousDayPaidMinor !== null && <dd className="tabular text-sm text-ink-2">Hier, en tout : {formatMoney(previousDayPaidMinor, currency)}</dd>}
      </div>
      <Figure label="Total servi" amount={formatMoney(current.totalMinor, currency)} detail={servedDetail(sales)} />
      <Figure label="Reste à encaisser" amount={formatMoney(outstanding.amountMinor, currency)} detail={outstandingDetail(sales)} alert={outstanding.amountMinor > 0} />
    </dl>
  );
}

function Figure({ label, amount, detail, alert = false }: { label: string; amount: string; detail: string; alert?: boolean }) {
  return (
    <div className="min-w-0 rounded-(--radius-card) bg-surface p-3 ring-1 ring-line sm:p-5">
      <dt className="text-sm font-medium text-ink-2">{label}</dt>
      <dd className={cn('tabular mt-1 text-base font-semibold whitespace-nowrap sm:text-2xl', alert ? 'text-late' : 'text-ink')}>{amount}</dd>
      <dd className="mt-1 text-xs text-ink-2">{detail}</dd>
    </div>
  );
}

function Problems({ sales, requests }: { sales: SalesOverview; requests: ServiceRequest[] }) {
  const now = useNow();
  const { card, dialogs } = useRequestCards(now);
  const [opened, setOpened] = useState<'unpaid' | 'overdue' | null>(null);
  const { list, escalated } = overdue(requests, now);
  const customers = sales.current.writtenOffCustomers ?? 0;
  const close = () => setOpened(null);
  return (
    <section aria-labelledby="problems-title" className="min-w-0 lg:col-start-3">
      <h2 id="problems-title" className="text-base font-semibold text-ink">
        Ce qui cloche
      </h2>
      {customers === 0 && list.length === 0 ? (
        <p className="mt-2 flex min-h-11 items-center gap-2 rounded-(--radius-card) bg-done-soft px-4 text-sm text-done">
          <ShieldCheck className="size-4" aria-hidden />
          Rien à signaler
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-late/15 rounded-(--radius-card) bg-late-soft ring-1 ring-late/25">
          {customers > 0 && (
            <Problem onOpen={() => setOpened('unpaid')}>
              {plural(customers, 'client')} parti{customers > 1 && 's'} sans payer · {formatMoney(sales.current.writtenOffMinor ?? 0, sales.currency)}
            </Problem>
          )}
          {list.length > 0 && (
            <Problem onOpen={() => setOpened('overdue')}>
              {plural(list.length, 'demande')} en retard{escalated > 0 && `, dont ${escalated} escaladée${escalated > 1 ? 's' : ''}`}
            </Problem>
          )}
        </ul>
      )}
      <WrittenOffDialog period={sales.period} currency={sales.currency} open={opened === 'unpaid'} onOpenChange={close} />
      <Dialog open={opened === 'overdue'} onOpenChange={close} title="Demandes en retard" variant="sheet">
        {list.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-2">Plus aucune demande en retard.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((request) => (
              <li key={request.id}>{card(request)}</li>
            ))}
          </ul>
        )}
      </Dialog>
      {dialogs}
    </section>
  );
}

function Problem({ onOpen, children }: { onOpen: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-semibold text-late">
        <span>{children}</span>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </button>
    </li>
  );
}

function SalesChart({ sales }: { sales: SalesOverview }) {
  const { bucket, title } = BARS[sales.period];
  const money = (minor: number) => formatMoney(minor, sales.currency);
  return (
    <Card className="p-4 sm:p-5 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {sales.current.paidMinor === 0 ? (
        <p className="py-10 text-center text-sm text-ink-2">Rien d’encaissé sur la période.</p>
      ) : (
        <div className="mt-3">
          <SeriesChart
            kind="bar"
            rows={sales.series.map((point) => ({ label: periodLabel(point.period, bucket), paidMinor: point.paidMinor }))}
            series={[{ key: 'paidMinor', label: 'Encaissé', color: 'var(--color-done)' }]}
            format={money}
            axisFormat={(value) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(value / 10 ** currencyDigits(sales.currency))}
            ariaLabel={`${title} : ${money(sales.current.paidMinor)} au total`}
          />
        </div>
      )}
    </Card>
  );
}

function TopCard({ sales }: { sales: SalesOverview }) {
  return (
    <Card className="p-4 sm:p-5 lg:col-start-3">
      <h2 className="text-base font-semibold text-ink">Meilleurs produits</h2>
      <TopItems items={sales.topItems} period={sales.period} />
    </Card>
  );
}
