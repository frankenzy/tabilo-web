'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Lock, Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Card, ErrorState, Tabs } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import type { SalesOverview, SalesPeriod } from '@/contracts';
import { useFeature, useFeaturePlan } from '@/hooks/use-account';
import { estKey, useEstablishmentId, useLiveRefetchInterval } from '@/hooks/use-establishment';
import { cn } from '@/lib/utils';
import { analyticsApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { formatMoney } from '@/utils/money';
import { formatPercent, PREVIOUS_PERIOD, salesTrend, type SalesTrend } from './today-logic';
import { WrittenOffDialog } from './unpaid-alerts';

const PERIODS: { value: SalesPeriod; label: string }[] = [
  { value: 'day', label: 'Aujourd’hui' },
  { value: 'month', label: 'Mois' },
  { value: 'year', label: 'Année' },
];

export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export function useSales(period: SalesPeriod) {
  const establishmentId = useEstablishmentId();
  const refetchInterval = useLiveRefetchInterval();
  return useQuery({
    // Clé sous « today » : invalidée par le temps réel avec le reste du tableau de bord (spec 009, R6).
    queryKey: estKey(establishmentId, 'today', 'sales', period),
    queryFn: () => analyticsApi.sales(establishmentId, period),
    refetchInterval: Math.min(refetchInterval, 30_000),
    placeholderData: keepPreviousData,
  });
}

export function SalesPeriodFilter({ period, onChange }: { period: SalesPeriod; onChange: (period: SalesPeriod) => void }) {
  // Spec 034, R4 et R7 : les ventes de l'année, avec un cadenas hors des formules qui les comprennent.
  const yearly = useFeature('yearly_stats');
  const yearlyPlan = useFeaturePlan('yearly_stats');
  return (
    <Tabs
      label="Période des ventes"
      value={period}
      onChange={onChange}
      tabs={PERIODS.map((option) => {
        const locked = option.value === 'year' && !yearly;
        return {
          value: option.value,
          disabled: locked,
          title: locked ? `Avec la formule ${yearlyPlan}` : undefined,
          label: (
            <>
              {locked && <Lock className="size-3" aria-hidden />}
              {option.label}
            </>
          ),
        };
      })}
    />
  );
}

const TREND_STYLE: Record<Exclude<SalesTrend['kind'], 'none'>, { icon: LucideIcon; className: string }> = {
  up: { icon: TrendingUp, className: 'text-done' },
  down: { icon: TrendingDown, className: 'text-late' },
  same: { icon: Minus, className: 'text-ink-3' },
};

export function Trend({ trend, period }: { trend: SalesTrend; period: SalesPeriod }) {
  if (trend.kind === 'none') return <span>Rien {PREVIOUS_PERIOD[period]}</span>;
  const { icon: Icon, className } = TREND_STYLE[trend.kind];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <span className={cn('inline-flex items-center gap-1 font-semibold', className)}>
        <Icon className="size-4" aria-hidden />
        {formatPercent(trend.percent)}
      </span>
      contre {PREVIOUS_PERIOD[period]}
    </span>
  );
}

/** Spec 033, R7 : offert et remises de promotion, à part du total. */
export function servedDetail({ current, currency }: SalesOverview): string {
  const offered = current.offeredMinor ?? 0;
  const discounts = current.discountMinor ?? 0;
  return [
    `${plural(current.orders, 'commande')} servie${current.orders > 1 ? 's' : ''}`,
    offered > 0 && `${formatMoney(offered, currency)} offerts`,
    discounts > 0 && `${formatMoney(discounts, currency)} de remises`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function outstandingDetail({ outstanding }: SalesOverview): string {
  return outstanding.orders === 0 ? 'Tout est réglé' : `${plural(outstanding.orders, 'commande')} · ${plural(outstanding.tables, 'table')}`;
}

/** Spec 063, R10. */
export function CashCard() {
  const [period, setPeriod] = useState<SalesPeriod>('day');
  const [listOpen, setListOpen] = useState(false);
  const sales = useSales(period);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Caisse</h2>
        <SalesPeriodFilter period={period} onChange={setPeriod} />
      </div>
      {sales.isPending ? (
        <Skeleton className="mt-3 h-64" />
      ) : sales.isLoadingError ? (
        <ErrorState message={errorMessage(sales.error)} onRetry={() => void sales.refetch()} />
      ) : sales.data ? (
        <>
          <CashLines sales={sales.data} faded={sales.isPlaceholderData} onOpenUnpaid={() => setListOpen(true)} />
          <WrittenOffDialog period={period} currency={sales.data.currency} open={listOpen} onOpenChange={setListOpen} />
        </>
      ) : null}
    </Card>
  );
}

function CashLines({ sales, faded, onOpenUnpaid }: { sales: SalesOverview; faded: boolean; onOpenUnpaid: () => void }) {
  const { current, previous, outstanding, period, currency } = sales;
  const unpaidMinor = current.writtenOffMinor ?? 0;
  const customers = current.writtenOffCustomers ?? 0;
  return (
    <dl className={cn('mt-2 divide-y divide-line transition-opacity duration-(--duree-micro) ease-apple', faded && 'opacity-60')}>
      <CashLine label="Total encaissé" amount={formatMoney(current.paidMinor, currency)} detail={`${plural(current.paidOrders, 'commande')} réglée${current.paidOrders > 1 ? 's' : ''}`}>
        <Trend trend={salesTrend(current.paidMinor, previous.paidMinor)} period={period} />
      </CashLine>
      <CashLine label="Total servi" amount={formatMoney(current.totalMinor, currency)} detail={servedDetail(sales)}>
        <Trend trend={salesTrend(current.totalMinor, previous.totalMinor)} period={period} />
      </CashLine>
      <CashLine label="Reste à encaisser" amount={formatMoney(outstanding.amountMinor, currency)} detail={outstandingDetail(sales)} alert={outstanding.amountMinor > 0} />
      <CashLine
        label="Impayés"
        amount={formatMoney(unpaidMinor, currency)}
        detail={customers === 0 ? 'Aucun départ sans payer' : plural(customers, 'client')}
        alert={unpaidMinor > 0}
        onOpen={onOpenUnpaid}
      />
    </dl>
  );
}

function CashLine({ label, amount, detail, alert = false, onOpen, children }: {
  label: string;
  amount: string;
  detail: string;
  alert?: boolean;
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3">
      <dt className="flex items-center gap-1 text-sm font-medium text-ink">
        {label}
        {onOpen && <ChevronRight className="size-4 text-ink-3" aria-hidden />}
      </dt>
      <dd key={amount} className={cn('tabular animate-number-in text-right text-lg font-semibold', alert ? 'text-late' : 'text-ink')}>
        {amount}
      </dd>
      <dd className="col-span-2 text-xs text-ink-2">
        {detail}
        {children && <span className="block">{children}</span>}
      </dd>
      {onOpen && <button type="button" onClick={onOpen} aria-label={`Voir les ${label.toLowerCase()}`} className="absolute inset-0 rounded-lg" />}
    </div>
  );
}
