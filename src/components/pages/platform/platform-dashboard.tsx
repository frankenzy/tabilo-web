'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, Spinner } from '@/components/ui';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import type { PaymentMethod, PlanKey, PlatformDashboard, PlatformTodoReason } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/utils/money';
import { METHOD_LABELS } from '@/components/pages/subscription/subscription-logic';
import {
  actionLabel, conversionRate, dayLabel, monthLabel, TODO_TITLES, todoDetail, todoMessage, trendPercent, whatsappUrl,
} from './platform-dashboard-logic';

const money = (minor: number) => formatMoney(minor, 'XOF');
const today = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dateTime = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const REASON_COLOR: Record<PlatformTodoReason, string> = {
  past_due: 'var(--color-late)',
  trial_ending: 'var(--color-call)',
  renewal_due: 'var(--color-progress)',
  near_limit: 'var(--color-brand)',
  inactive: 'var(--color-ink-3)',
};
const PLAN_COLOR: Record<PlanKey, string> = {
  essentiel: 'var(--color-ink-3)',
  pro: 'var(--color-brand)',
  premium: 'var(--color-ink)',
};
const METHOD_COLOR: Record<PaymentMethod, string> = {
  orange_money: 'var(--color-brand)',
  mtn_momo: 'var(--color-call)',
  moov_money: 'var(--color-message)',
  wave: 'var(--color-progress)',
  bank_transfer: 'var(--color-pay)',
  cash: 'var(--color-done)',
};

/** Spec 050 : page d'accueil de la console. */
export function PlatformDashboardPage() {
  const query = useQuery({ queryKey: ['platform', 'dashboard'], queryFn: platformApi.dashboard, refetchInterval: 60_000 });

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[13px] font-medium text-ink-3 first-letter:uppercase">{today.format(new Date())}</p>
          <h1 className="mt-0.5 text-[26px] font-semibold tracking-[-0.02em] text-ink">Tableau de bord</h1>
        </div>
      </header>
      <Hero data={data} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Todo data={data} className="lg:col-span-2" />
        <Accounts data={data} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Usage data={data} className="lg:col-span-2" />
        <Methods data={data} />
      </div>
      <Activity data={data} />
    </div>
  );
}

function Panel({ title, aside, className, children }: { title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-[20px] bg-surface p-5 shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line lg:p-6', className)}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {aside && <div className="text-[13px] text-ink-3">{aside}</div>}
      </header>
      <div className="mt-4 flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/** P1 : le revenu, sa tendance sur 12 mois et l'état du parc, d'un seul regard. */
function Hero({ data }: { data: PlatformDashboard }) {
  const { revenue, accounts, usage } = data;
  const trend = trendPercent(revenue.monthToDateMinor, revenue.previousMonthToDateMinor);
  const conversion = conversionRate(accounts.conversion);
  const paying = accounts.byState.active + accounts.byState.past_due;
  return (
    <section className="relative overflow-hidden rounded-[24px] bg-ink text-white shadow-[0_20px_50px_-24px_rgb(27_25_23/0.6)]">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-[420px] rounded-full bg-brand/25 blur-[90px]" />
      <div className="relative grid gap-8 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:p-8">
        <div className="flex flex-col justify-between gap-6">
          <div>
            <p className="text-[13px] font-medium text-white/55">Revenu mensuel récurrent</p>
            <p className="tabular mt-2 text-[44px] leading-none font-semibold tracking-[-0.035em] lg:text-[52px]">{money(revenue.mrrMinor)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
            <span className="text-white/55">Encaissé ce mois-ci</span>
            <span className="tabular font-semibold">{money(revenue.monthToDateMinor)}</span>
            {trend !== null && (
              <span
                className={cn(
                  'tabular inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-semibold',
                  trend >= 0 ? 'bg-done/25 text-[#7ee2ad]' : 'bg-late/25 text-[#ffb4ab]',
                )}
                title="Par rapport au mois dernier, à la même date"
              >
                {trend >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
                {trend >= 0 ? '+' : ''}
                {trend} %
              </span>
            )}
          </div>
        </div>
        <Sparkline months={revenue.months} />
      </div>
      <dl className="relative grid grid-cols-3 border-t border-white/10">
        <HeroFigure label="Comptes payants" value={paying} detail={accounts.byState.past_due > 0 ? `dont ${accounts.byState.past_due} en retard` : 'tous à jour'} alert={accounts.byState.past_due > 0} />
        <HeroFigure label="En essai" value={accounts.byState.trial} detail={conversion === null ? 'conversion à venir' : `${conversion} % convertis sur 90 j`} />
        <HeroFigure label="Actifs sur 7 jours" value={usage.activeAccounts7d} detail="ont reçu une commande" />
      </dl>
    </section>
  );
}

function HeroFigure({ label, value, detail, alert }: { label: string; value: number; detail: string; alert?: boolean }) {
  return (
    <div className="border-white/10 px-6 py-5 not-first:border-l lg:px-8">
      <dt className="text-[12px] font-medium text-white/55">{label}</dt>
      <dd className="tabular mt-1 text-[26px] leading-tight font-semibold tracking-[-0.02em]">{value}</dd>
      <dd className={cn('mt-0.5 truncate text-[12px]', alert ? 'text-[#ffb4ab]' : 'text-white/45')}>{detail}</dd>
    </div>
  );
}

/** Encaissements des 12 derniers mois ; chaque point donne son montant au survol. */
function Sparkline({ months }: { months: PlatformDashboard['revenue']['months'] }) {
  const width = 560;
  const height = 150;
  const max = Math.max(1, ...months.map((row) => row.amountMinor));
  const step = months.length > 1 ? width / (months.length - 1) : width;
  const points = months.map((row, index) => [index * step, height - 8 - (row.amountMinor / max) * (height - 24)] as const);
  const line = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const last = points[points.length - 1];
  const description = months.map((row) => `${monthLabel(row.month)} : ${money(row.amountMinor)}`).join(', ');
  return (
    <figure className="flex min-w-0 flex-col justify-end">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-[150px] w-full overflow-visible" role="img" aria-label={`Encaissements sur 12 mois. ${description}`}>
        <defs>
          <linearGradient id="hero-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7ee2ad" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#7ee2ad" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#hero-area)" />
        <path d={line} fill="none" stroke="#7ee2ad" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {points.map(([x, y], index) => (
          <circle key={months[index].month} cx={x} cy={y} r="10" fill="transparent">
            <title>{`${monthLabel(months[index].month)} : ${money(months[index].amountMinor)}`}</title>
          </circle>
        ))}
        {last && <circle cx={last[0]} cy={last[1]} r="4" fill="#7ee2ad" stroke="#1b1917" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      </svg>
      <figcaption className="mt-2 flex justify-between text-[11px] font-medium tracking-wide text-white/40 uppercase">
        <span>{months[0] ? monthLabel(months[0].month) : ''}</span>
        <span>Encaissements · 12 mois</span>
        <span>{months.at(-1) ? monthLabel(months.at(-1)!.month) : ''}</span>
      </figcaption>
    </figure>
  );
}

/** P2, R5 et R6 : les comptes à relancer, contactables en un geste. */
function Todo({ data, className }: { data: PlatformDashboard; className?: string }) {
  const counts = (Object.keys(TODO_TITLES) as PlatformTodoReason[])
    .map((reason) => ({ reason, count: data.todo.filter((item) => item.reason === reason).length }))
    .filter((row) => row.count > 0);
  return (
    <Panel
      title={`À traiter${data.todo.length > 0 ? ` · ${data.todo.length}` : ''}`}
      className={className}
      aside={
        counts.length > 0 && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {counts.map(({ reason, count }) => (
              <li key={reason} className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full" style={{ background: REASON_COLOR[reason] }} aria-hidden />
                {TODO_TITLES[reason]} <span className="tabular font-medium text-ink-2">{count}</span>
              </li>
            ))}
          </ul>
        )
      }
    >
      {data.todo.length === 0 ? (
        <EmptyState title="Rien à traiter" description="Aucun retard, aucune échéance proche, aucun compte inactif." />
      ) : (
        <ul className="-mx-2 max-h-[392px] overflow-y-auto">
          {data.todo.map((item) => {
            const whatsapp = whatsappUrl(item.phone, todoMessage(item));
            return (
              <li key={`${item.tenantId}-${item.reason}`} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-paper">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold text-white"
                  style={{ background: REASON_COLOR[item.reason] }}
                >
                  {item.name.trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/plateforme/comptes/${item.tenantId}`} className="block truncate text-[14px] font-medium text-ink underline-offset-4 hover:underline">
                    {item.name}
                  </Link>
                  <p className="truncate text-[13px] text-ink-3">
                    <span className="font-medium" style={{ color: REASON_COLOR[item.reason] }}>
                      {TODO_TITLES[item.reason]}
                    </span>
                    {' · '}
                    {todoDetail(item)}
                  </p>
                </div>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Écrire à ${item.name} sur WhatsApp`}
                    title="Écrire sur WhatsApp"
                    className="grid size-9 shrink-0 place-items-center rounded-full text-done ring-1 ring-line transition-colors hover:bg-done hover:text-white hover:ring-done"
                  >
                    <MessageCircle className="size-4" aria-hidden />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function StackedBar({ parts, label }: { parts: { key: string; value: number; color: string }[]; label: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-sunken" role="img" aria-label={label}>
      {total > 0 &&
        parts
          .filter((part) => part.value > 0)
          .map((part) => <div key={part.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(part.value / total) * 100}%`, background: part.color }} />)}
    </div>
  );
}

function Legend({ rows }: { rows: { key: string; label: string; color: string; value: string; share: number }[] }) {
  return (
    <ul className="mt-4 flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-2.5 text-[14px]">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: row.color }} aria-hidden />
          <span className="flex-1 text-ink">{row.label}</span>
          <span className="tabular text-ink">{row.value}</span>
          <span className="tabular w-10 text-right text-[12px] text-ink-3">{row.share} %</span>
        </li>
      ))}
    </ul>
  );
}

const share = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 100) : 0);

/** P3, R4 : formules et mouvements du mois ; payants et essais sont déjà dans la bande du haut. */
function Accounts({ data }: { data: PlatformDashboard }) {
  const { accounts } = data;
  const total = accounts.byPlan.reduce((sum, row) => sum + row.count, 0);
  const parts = accounts.byPlan.map((row) => ({ key: row.plan, value: row.count, color: PLAN_COLOR[row.plan] }));
  return (
    <Panel title="Comptes par formule" aside={<span className="tabular">{total} au total</span>}>
      <StackedBar parts={parts} label={accounts.byPlan.map((row) => `${row.name} : ${row.count}`).join(', ')} />
      <Legend rows={accounts.byPlan.map((row) => ({ key: row.plan, label: row.name, color: PLAN_COLOR[row.plan], value: String(row.count), share: share(row.count, total) }))} />
      <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-4">
        <SmallFigure label="Nouveaux" value={accounts.newThisMonth} tone={accounts.newThisMonth > 0 ? 'text-done' : undefined} prefix="+" />
        <SmallFigure label="Perdus" value={accounts.lostThisMonth} tone={accounts.lostThisMonth > 0 ? 'text-late' : undefined} prefix="−" />
        <SmallFigure label="Suspendus" value={accounts.byState.suspended} />
      </dl>
      <p className="mt-1.5 text-[12px] text-ink-3">Mouvements de ce mois-ci</p>
    </Panel>
  );
}

function SmallFigure({ label, value, tone, prefix }: { label: string; value: number; tone?: string; prefix?: string }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-[20px] font-semibold tracking-[-0.02em]', tone ?? 'text-ink')}>
        {value > 0 && prefix}
        {value}
      </dd>
    </div>
  );
}

function Methods({ data }: { data: PlatformDashboard }) {
  const { byMethod, monthToDateMinor } = data.revenue;
  return (
    <Panel title="Moyens de paiement" aside="ce mois-ci">
      {byMethod.length === 0 ? (
        <p className="text-[14px] text-ink-3">Aucun paiement ce mois-ci.</p>
      ) : (
        <>
          <StackedBar
            parts={byMethod.map((row) => ({ key: row.method, value: row.amountMinor, color: METHOD_COLOR[row.method] }))}
            label={byMethod.map((row) => `${METHOD_LABELS[row.method]} : ${money(row.amountMinor)}`).join(', ')}
          />
          <Legend
            rows={byMethod.map((row) => ({
              key: row.method, label: METHOD_LABELS[row.method], color: METHOD_COLOR[row.method], value: money(row.amountMinor), share: share(row.amountMinor, monthToDateMinor),
            }))}
          />
        </>
      )}
    </Panel>
  );
}

/** P4, R7 : des totaux seulement. */
function Usage({ data, className }: { data: PlatformDashboard; className?: string }) {
  const { usage } = data;
  const rows = usage.ordersByDay.map((row) => ({ label: dayLabel(row.day), count: row.count }));
  const total = usage.ordersByDay.reduce((sum, row) => sum + row.count, 0);
  const best = Math.max(1, ...usage.topAccounts.map((row) => row.orders));
  return (
    <Panel title="Commandes sur 30 jours" aside={<span className="tabular">{total.toLocaleString('fr-FR')} au total</span>} className={className}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SeriesChart
          kind="area"
          rows={rows}
          series={[{ key: 'count', label: 'Commandes', color: 'var(--color-progress)' }]}
          height={200}
          ariaLabel={`Commandes par jour, tous comptes confondus : ${total} en 30 jours`}
        />
        {usage.topAccounts.length > 0 && (
          <div>
            <h3 className="text-[12px] font-medium tracking-wide text-ink-3 uppercase">Les plus actifs</h3>
            <ol className="mt-3 flex flex-col gap-3">
              {usage.topAccounts.map((row, index) => (
                <li key={row.tenantId} className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-2 text-[14px]">
                  <span className="tabular text-[12px] text-ink-3">{index + 1}</span>
                  <Link href={`/plateforme/comptes/${row.tenantId}`} className="truncate text-ink underline-offset-4 hover:underline">
                    {row.name}
                  </Link>
                  <span className="tabular text-ink-2">{row.orders.toLocaleString('fr-FR')}</span>
                  <span aria-hidden className="col-start-2 col-end-4 mt-1 h-1 rounded-full bg-sunken">
                    <span className="block h-full rounded-full bg-progress/70" style={{ width: `${(row.orders / best) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </Panel>
  );
}

/** R8 : les dernières actions de l'équipe sur les comptes. */
function Activity({ data }: { data: PlatformDashboard }) {
  if (data.recentActivity.length === 0) return null;
  return (
    <Panel title="Activité récente" aside="actions de l’équipe TABILO">
      <ol className="relative ml-1.5 border-l border-line">
        {data.recentActivity.map((entry) => (
          <li key={entry.id} className="relative pb-4 pl-5 last:pb-0">
            <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-ink ring-4 ring-surface" />
            <p className="text-[14px] text-ink">
              <span className="font-medium">{actionLabel(entry.action)}</span>
              {entry.tenantId && entry.tenantName && (
                <>
                  {' · '}
                  <Link href={`/plateforme/comptes/${entry.tenantId}`} className="text-ink-2 underline-offset-4 hover:underline">
                    {entry.tenantName}
                  </Link>
                </>
              )}
            </p>
            <p className="tabular mt-0.5 text-[12px] text-ink-3">
              {dateTime.format(new Date(entry.createdAt))}
              {entry.adminName && ` · ${entry.adminName}`}
            </p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
