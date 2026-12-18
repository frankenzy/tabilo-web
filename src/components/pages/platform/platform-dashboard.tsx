'use client';

import { useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import type { PlatformDashboard, PlatformTodoReason } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { formatMoney } from '@/utils/money';
import { METHOD_LABELS } from '@/components/pages/subscription/subscription-logic';
import {
  actionLabel, conversionRate, dayLabel, monthLabel, TODO_TITLES, todoDetail, todoMessage, trendPercent, whatsappUrl,
} from './platform-dashboard-logic';

const money = (minor: number) => formatMoney(minor, 'XOF');
const compactMoney = (minor: number) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(minor);
const dateTime = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const REVENUE_COLOR = '#1f7a4d';
const ORDERS_COLOR = '#2f5fd0';

const TODO_TONE: Record<PlatformTodoReason, 'late' | 'wait' | 'progress' | 'muted' | 'brand'> = {
  past_due: 'late',
  trial_ending: 'wait',
  renewal_due: 'progress',
  inactive: 'muted',
  near_limit: 'brand',
};

/** Spec 050 : page d'accueil de la console. */
export function PlatformDashboardPage() {
  const query = useQuery({ queryKey: ['platform', 'dashboard'], queryFn: platformApi.dashboard, refetchInterval: 60_000 });

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;

  return (
    <>
      <PageHeader title="Tableau de bord" />
      <Headline data={data} />
      <Todo data={data} />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Revenue data={data} />
        <Methods data={data} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Accounts data={data} />
        <Usage data={data} />
      </div>
      <Activity data={data} />
    </>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-[13px] text-ink-2">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      {detail && <p className="mt-1 text-[12px] text-ink-3">{detail}</p>}
    </Card>
  );
}

/** P1 : quatre chiffres en tête. */
function Headline({ data }: { data: PlatformDashboard }) {
  const { revenue, accounts } = data;
  const trend = trendPercent(revenue.monthToDateMinor, revenue.previousMonthToDateMinor);
  const conversion = conversionRate(accounts.conversion);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Revenu mensuel récurrent" value={money(revenue.mrrMinor)} />
      <Stat
        label="Encaissé ce mois-ci"
        value={money(revenue.monthToDateMinor)}
        detail={
          trend === null ? (
            `${money(revenue.previousMonthToDateMinor)} le mois dernier à date`
          ) : (
            <span className={trend >= 0 ? 'text-done' : 'text-late'}>
              {trend >= 0 ? '+' : ''}
              {trend} % sur le mois dernier à date
            </span>
          )
        }
      />
      <Stat
        label="Comptes payants"
        value={String(accounts.byState.active + accounts.byState.past_due)}
        detail={accounts.byState.past_due > 0 ? `dont ${accounts.byState.past_due} en retard` : undefined}
      />
      <Stat
        label="Comptes en essai"
        value={String(accounts.byState.trial)}
        detail={conversion === null ? undefined : `${conversion} % des essais convertis (90 j)`}
      />
    </div>
  );
}

/** P2, R5 et R6 : les comptes à relancer, contactables en un geste. */
function Todo({ data }: { data: PlatformDashboard }) {
  return (
    <Card className="mt-5">
      <h2 className="border-b border-line px-4 py-3 text-[15px] font-semibold text-ink">
        À traiter <span className="tabular font-normal text-ink-3">· {data.todo.length}</span>
      </h2>
      {data.todo.length === 0 ? (
        <EmptyState title="Rien à traiter" description="Aucun retard, aucune échéance proche, aucun compte inactif." />
      ) : (
        <ul className="max-h-[420px] overflow-y-auto">
          {data.todo.map((item) => {
            const whatsapp = whatsappUrl(item.phone, todoMessage(item));
            return (
              <li key={`${item.tenantId}-${item.reason}`} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                <Badge tone={TODO_TONE[item.reason]} className="w-28 shrink-0 justify-center">
                  {TODO_TITLES[item.reason]}
                </Badge>
                <div className="min-w-0 flex-1">
                  <Link href={`/plateforme/comptes/${item.tenantId}`} className="truncate font-medium text-ink underline-offset-4 hover:underline">
                    {item.name}
                  </Link>
                  <p className="truncate text-[13px] text-ink-2">{todoDetail(item)}</p>
                </div>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Écrire à ${item.name} sur WhatsApp`}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-medium text-done hover:bg-done-soft"
                  >
                    <MessageCircle className="size-4" aria-hidden />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Revenue({ data }: { data: PlatformDashboard }) {
  const rows = data.revenue.months.map((row) => ({ label: monthLabel(row.month), amountMinor: row.amountMinor }));
  return (
    <Card className="p-4">
      <h2 className="text-[15px] font-semibold text-ink">Encaissements sur 12 mois</h2>
      <div className="mt-3">
        <SeriesChart
          kind="bar"
          rows={rows}
          series={[{ key: 'amountMinor', label: 'Encaissé', color: REVENUE_COLOR }]}
          height={220}
          format={money}
          axisFormat={compactMoney}
          ariaLabel="Encaissements des abonnements, mois par mois, sur les 12 derniers mois"
        />
      </div>
    </Card>
  );
}

function Methods({ data }: { data: PlatformDashboard }) {
  const total = data.revenue.monthToDateMinor;
  return (
    <Card className="p-4">
      <h2 className="text-[15px] font-semibold text-ink">Moyens de paiement du mois</h2>
      {data.revenue.byMethod.length === 0 ? (
        <p className="mt-3 text-[14px] text-ink-3">Aucun paiement ce mois-ci.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {data.revenue.byMethod.map((row) => (
            <li key={row.method}>
              <div className="flex justify-between text-[14px]">
                <span className="text-ink">{METHOD_LABELS[row.method]}</span>
                <span className="tabular text-ink-2">{money(row.amountMinor)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-sunken">
                <div className="h-full rounded-full" style={{ width: `${(row.amountMinor / total) * 100}%`, background: REVENUE_COLOR }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Figure({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <p className={`tabular text-xl font-semibold ${tone ?? 'text-ink'}`}>{value}</p>
      <p className="text-[12px] text-ink-3">{label}</p>
    </div>
  );
}

/** P3, R4 : formules, mouvements du mois ; payants et essais sont déjà en tête. */
function Accounts({ data }: { data: PlatformDashboard }) {
  const { accounts } = data;
  const largest = Math.max(1, ...accounts.byPlan.map((row) => row.count));
  return (
    <Card className="p-4">
      <h2 className="text-[15px] font-semibold text-ink">Comptes</h2>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Figure label="Nouveaux ce mois" value={accounts.newThisMonth} />
        <Figure label="Perdus ce mois" value={accounts.lostThisMonth} tone={accounts.lostThisMonth > 0 ? 'text-late' : undefined} />
        <Figure label="Suspendus" value={accounts.byState.suspended} />
      </div>
      <h3 className="mt-5 text-[13px] font-medium text-ink-2">Par formule</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {accounts.byPlan.map((row) => (
          <li key={row.plan} className="grid grid-cols-[72px_1fr_32px] items-center gap-2 text-[14px]">
            <span className="text-ink">{row.name}</span>
            <div className="h-1.5 rounded-full bg-sunken">
              <div className="h-full rounded-full bg-ink" style={{ width: `${(row.count / largest) * 100}%` }} />
            </div>
            <span className="tabular text-right text-ink-2">{row.count}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** P4, R7 : des totaux seulement. */
function Usage({ data }: { data: PlatformDashboard }) {
  const { usage } = data;
  const rows = usage.ordersByDay.map((row) => ({ label: dayLabel(row.day), count: row.count }));
  const total = usage.ordersByDay.reduce((sum, row) => sum + row.count, 0);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Commandes sur 30 jours</h2>
        <p className="text-[13px] text-ink-2">
          <span className="tabular font-medium text-ink">{usage.activeAccounts7d}</span> comptes actifs sur 7 jours
        </p>
      </div>
      <div className="mt-3">
        <SeriesChart
          kind="bar"
          rows={rows}
          series={[{ key: 'count', label: 'Commandes', color: ORDERS_COLOR }]}
          height={180}
          ariaLabel={`Commandes par jour, tous comptes confondus : ${total} en 30 jours`}
        />
      </div>
      {usage.topAccounts.length > 0 && (
        <>
          <h3 className="mt-4 text-[13px] font-medium text-ink-2">Les plus actifs</h3>
          <ol className="mt-1.5 flex flex-col">
            {usage.topAccounts.map((row) => (
              <li key={row.tenantId} className="flex justify-between py-1 text-[14px]">
                <Link href={`/plateforme/comptes/${row.tenantId}`} className="text-ink underline-offset-4 hover:underline">
                  {row.name}
                </Link>
                <span className="tabular text-ink-2">{row.orders}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  );
}

/** R8 : les dernières actions de l'équipe sur les comptes. */
function Activity({ data }: { data: PlatformDashboard }) {
  if (data.recentActivity.length === 0) return null;
  return (
    <Card className="mt-5 p-4">
      <h2 className="text-[15px] font-semibold text-ink">Activité récente</h2>
      <ul className="mt-2 flex flex-col">
        {data.recentActivity.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-2 text-[14px] last:border-0">
            <span className="tabular w-28 shrink-0 text-[12px] text-ink-3">{dateTime.format(new Date(entry.createdAt))}</span>
            <span className="font-medium text-ink">{actionLabel(entry.action)}</span>
            {entry.tenantId && entry.tenantName && (
              <Link href={`/plateforme/comptes/${entry.tenantId}`} className="text-ink-2 underline-offset-4 hover:underline">
                {entry.tenantName}
              </Link>
            )}
            {entry.adminName && <span className="text-[12px] text-ink-3">par {entry.adminName}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
