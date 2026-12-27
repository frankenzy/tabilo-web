'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '@/components/ui';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import type { FinanceOverview, FinanceReceivable } from '@/contracts';
import { cn } from '@/lib/utils';
import { financeApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { ExpensesTab, IncomeTab } from './finance-entries';
import {
  CATEGORY_LABELS, chartMonthLabel, currentMonth, dayLabel, FINANCE_KEY, isCurrentOrFuture, money, periodKey, periodLabel, shiftPeriod, signedMoney, togglePeriodKind,
  type Period,
} from './finance-logic';
import { TreasuryTab } from './finance-treasury';
import { Avatar } from '@/components/ui/avatar';

type Tab = 'overview' | 'expenses' | 'income' | 'treasury' | 'receivables';
const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Vue d’ensemble' },
  { value: 'expenses', label: 'Dépenses' },
  { value: 'income', label: 'Encaissements' },
  { value: 'treasury', label: 'Trésorerie' },
  { value: 'receivables', label: 'À encaisser' },
];

/** Spec 057 : la finance de la plateforme, par mois ou par année. */
export function FinancePage() {
  const [period, setPeriod] = useState<Period>({ kind: 'month', month: currentMonth() });
  const [tab, setTab] = useState<Tab>('overview');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-0"
        title="Finance"
        description="Ce qui entre, ce qui sort, ce qui reste dans chaque caisse."
        actions={tab !== 'receivables' && <PeriodBar period={period} onChange={setPeriod} />}
      />
      <Tabs label="Finance" value={tab} onChange={setTab} tabs={TABS} />
      {tab === 'overview' && <OverviewTab period={period} onOpen={setTab} />}
      {tab === 'expenses' && <ExpensesTab period={period} />}
      {tab === 'income' && <IncomeTab period={period} />}
      {tab === 'treasury' && <TreasuryTab period={period} />}
      {tab === 'receivables' && <ReceivablesTab />}
    </div>
  );
}

/** R11 : mois ou année, flèches pour se déplacer ; P6 : l'export suit la période affichée. */
function PeriodBar({ period, onChange }: { period: Period; onChange: (period: Period) => void }) {
  const download = useMutation({
    mutationFn: () => financeApi.export(periodKey(period)),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tabilo-finance-${periodKey(period)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: (error) => toast.error('Export impossible', errorMessage(error)),
  });
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
      <div className="flex items-center rounded-full bg-surface p-1 ring-1 ring-line">
        <button type="button" onClick={() => onChange(shiftPeriod(period, -1))} className="rounded-full p-1.5 text-ink-2 hover:bg-sunken hover:text-ink" aria-label="Période précédente">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="tabular min-w-[9.5rem] text-center text-[14px] font-semibold text-ink" aria-live="polite">
          {periodLabel(period)}
        </span>
        <button
          type="button"
          onClick={() => onChange(shiftPeriod(period, 1))}
          disabled={isCurrentOrFuture(period)}
          className="rounded-full p-1.5 text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="Période suivante"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <Button variant="secondary" size="sm" onClick={() => onChange(togglePeriodKind(period))}>
        {period.kind === 'month' ? 'Voir l’année' : 'Voir un mois'}
      </Button>
      <Button variant="secondary" size="sm" loading={download.isPending} onClick={() => download.mutate()}>
        <Download className="size-4" aria-hidden />
        Exporter
      </Button>
    </div>
  );
}

function OverviewTab({ period, onOpen }: { period: Period; onOpen: (tab: Tab) => void }) {
  const query = useQuery({ queryKey: [...FINANCE_KEY, 'overview', periodKey(period)], queryFn: () => financeApi.overview(periodKey(period)) });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;
  return (
    <>
      <ResultHero data={data} period={period} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Shortcut label="Trésorerie, toutes caisses" value={money(data.treasuryMinor)} negative={data.treasuryMinor < 0} detail="solde actuel" onClick={() => onOpen('treasury')} />
        <Shortcut
          label="À encaisser sous 30 jours"
          value={money(data.receivables.upcomingMinor + data.receivables.overdueMinor)}
          detail={data.receivables.overdueCount > 0 ? `dont ${money(data.receivables.overdueMinor)} en retard` : 'aucun retard'}
          warning={data.receivables.overdueCount > 0}
          onClick={() => onOpen('receivables')}
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <MonthsChart data={data} className="lg:col-span-2" />
        <Categories data={data} />
      </div>
    </>
  );
}

/** P1, R11 : le résultat d'abord ; l'encaissé et le dépensé l'expliquent. */
function ResultHero({ data, period }: { data: FinanceOverview; period: Period }) {
  const positive = data.resultMinor >= 0;
  return (
    <section className="relative overflow-hidden rounded-[24px] bg-ink text-white shadow-[0_20px_50px_-24px_rgb(27_25_23/0.6)]">
      <div aria-hidden className={cn('pointer-events-none absolute -top-32 -right-24 size-[420px] rounded-full blur-[90px]', positive ? 'bg-done/25' : 'bg-late/30')} />
      <div className="relative p-6 lg:p-8">
        <p className="text-[13px] font-medium text-white/55">Résultat · {periodLabel(period)}</p>
        <p className={cn('tabular mt-2 text-[44px] leading-none font-semibold tracking-[-0.035em] lg:text-[52px]', positive ? 'text-[#7ee2ad]' : 'text-[#ffb4ab]')}>
          {signedMoney(data.resultMinor)}
        </p>
      </div>
      <dl className="relative grid grid-cols-2 border-t border-white/10">
        <div className="px-6 py-5 lg:px-8">
          <dt className="text-[12px] font-medium text-white/55">Encaissé</dt>
          <dd className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.02em]">{money(data.collected.totalMinor)}</dd>
          <dd className="mt-0.5 truncate text-[12px] text-white/45">
            {data.collected.otherMinor > 0 ? `dont ${money(data.collected.otherMinor)} hors abonnements` : 'abonnements'}
          </dd>
        </div>
        <div className="border-l border-white/10 px-6 py-5 lg:px-8">
          <dt className="text-[12px] font-medium text-white/55">Dépensé</dt>
          <dd className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.02em]">{money(data.spentMinor)}</dd>
          <dd className="mt-0.5 truncate text-[12px] text-white/45">dépenses confirmées</dd>
        </div>
      </dl>
    </section>
  );
}

function Shortcut({ label, value, detail, negative, warning, onClick }: { label: string; value: string; detail: string; negative?: boolean; warning?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center justify-between gap-4 rounded-[20px] bg-surface p-5 text-left shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line transition-colors hover:ring-ink/20 lg:p-6"
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-ink-3">{label}</span>
        <span className={cn('tabular mt-1 block text-[26px] leading-tight font-semibold tracking-[-0.02em]', negative ? 'text-late' : 'text-ink')}>{value}</span>
        <span className={cn('mt-0.5 block truncate text-[13px]', warning ? 'text-late' : 'text-ink-3')}>{detail}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

const CHART_SERIES = [
  { key: 'collected', label: 'Entrées', color: 'var(--color-done)' },
  { key: 'spent', label: 'Sorties', color: 'var(--color-late)' },
  { key: 'result', label: 'Résultat', color: 'var(--color-ink)' },
];

/** R12 : 12 mois d'entrées, de sorties et de résultat. */
function MonthsChart({ data, className }: { data: FinanceOverview; className?: string }) {
  const rows = data.months.map((row) => ({ label: chartMonthLabel(row.month), collected: row.collectedMinor, spent: row.spentMinor, result: row.resultMinor }));
  return (
    <Card
      title="12 mois"
      className={className}
      aside={
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {CHART_SERIES.map((series) => (
            <li key={series.key} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: series.color }} aria-hidden />
              {series.label}
            </li>
          ))}
        </ul>
      }
    >
      <SeriesChart
        kind="bar"
        stacked={false}
        rows={rows}
        series={CHART_SERIES}
        format={money}
        axisFormat={(value) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(value)}
        ariaLabel="Entrées, sorties et résultat des 12 derniers mois"
      />
    </Card>
  );
}

/** R13 : où part l'argent, de la plus grosse catégorie à la plus petite. */
function Categories({ data }: { data: FinanceOverview }) {
  return (
    <Card title="Dépenses par catégorie">
      {data.byCategory.length === 0 ? (
        <EmptyState title="Aucune dépense" description="Rien n’est sorti sur cette période." />
      ) : (
        <ul className="flex flex-col gap-3.5">
          {data.byCategory.map((row) => (
            <li key={row.category}>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="truncate text-ink">{CATEGORY_LABELS[row.category]}</span>
                <span className="tabular shrink-0 font-medium text-ink">{money(row.amountMinor)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                  <span className="block h-full rounded-full bg-late/70" style={{ width: `${row.percent}%` }} />
                </span>
                <span className="tabular w-9 text-right text-[12px] text-ink-3">{row.percent} %</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** P5, R14 : en retard d'abord, puis ce qui tombe dans les 30 jours. */
function ReceivablesTab() {
  const query = useQuery({ queryKey: [...FINANCE_KEY, 'receivables'], queryFn: financeApi.receivables });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const { overdue, upcoming, overdueMinor, upcomingMinor } = query.data;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title={`En retard · ${overdue.length}`} aside={<span className="tabular">{money(overdueMinor)}</span>}>
        {overdue.length === 0 ? (
          <EmptyState title="Aucun retard" />
        ) : (
          <ReceivableList rows={overdue} detail={(row) => <span className="text-late">{row.days === 0 ? 'depuis aujourd’hui' : `${row.days} jour${row.days > 1 ? 's' : ''} de retard`}</span>} />
        )}
      </Card>
      <Card title={`Sous 30 jours · ${upcoming.length}`} aside={<span className="tabular">{money(upcomingMinor)}</span>}>
        {upcoming.length === 0 ? (
          <EmptyState title="Aucune échéance" description="Aucun abonnement ni essai ne se termine dans les 30 prochains jours." />
        ) : (
          <ReceivableList rows={upcoming} detail={(row) => `${row.state === 'trial' ? 'Fin d’essai' : 'Échéance'} le ${dayLabel(row.dueAt)}`} />
        )}
      </Card>
    </div>
  );
}

function ReceivableList({ rows, detail }: { rows: FinanceReceivable[]; detail: (row: FinanceReceivable) => ReactNode }) {
  return (
    <ul className="-mx-2">
      {rows.map((row) => (
        <li key={row.tenantId}>
          <Link href={`/plateforme/comptes/${row.tenantId}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-paper">
            <Avatar tinted name={row.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium text-ink">{row.name}</span>
              <span className="block truncate text-[13px] text-ink-3">
                {row.planName} · {detail(row)}
              </span>
            </span>
            <span className="tabular shrink-0 text-[14px] font-semibold text-ink">{money(row.expectedMinor)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
