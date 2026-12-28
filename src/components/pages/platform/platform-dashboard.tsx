'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, buttonClass, Card, EmptyState, ErrorState, PageHeader } from '@/components/ui';
import { ButtonLink } from '@/components/ui/button-link';
import { SearchField } from '@/components/ui/filters';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import type { PaymentMethod, PlatformDashboard, PlatformTodoItem, PlatformTodoReason } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/utils/money';
import { METHOD_LABELS } from '@/components/pages/subscription/subscription-logic';
import {
  actionLabel, conversionRate, dayLabel, monthLabel, PAYMENT_ANCHOR, TODO_TITLES, todoDetail, todoMessage, trendPercent, whatsappUrl,
} from './platform-dashboard-logic';
import { planColors } from './platform-plans-logic';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { TOUCH_LINK } from './platform-ui';

const money = (minor: number) => formatMoney(minor, 'XOF');
const today = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const REASON_COLOR: Record<PlatformTodoReason, string> = {
  past_due: 'var(--color-late)',
  trial_expired: 'var(--color-late)',
  trial_ending: 'var(--color-call-ink)',
  renewal_due: 'var(--color-progress)',
  near_limit: 'var(--color-ink-2)',
  inactive: 'var(--color-ink-3)',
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

  if (query.isPending) {
    return (
      <SkeletonScreen className="flex flex-col gap-6">
        <Skeleton className="h-[3.6875rem] w-3/5" />
        <Skeleton className="h-88" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-120 lg:col-span-2" />
          <Skeleton className="h-120" />
        </div>
      </SkeletonScreen>
    );
  }
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        compact
        className="mb-0 max-sm:mb-0"
        title="Tableau de bord"
        description={today.format(new Date())}
        actions={
          <p className="inline-flex items-center gap-2 text-sm text-ink-3" title="Actualisé toutes les minutes">
            <span className="size-2 rounded-full bg-done" aria-hidden />
            Mis à jour à {clock.format(query.dataUpdatedAt)}
          </p>
        }
      />
      <ClientSearch />
      <Todo data={data} />
      <Hero data={data} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Accounts data={data} />
        <Methods data={data} />
      </div>
      <Usage data={data} />
      <Activity data={data} />
    </div>
  );
}

function ClientSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (q.trim()) router.push(`/plateforme/comptes?${new URLSearchParams({ q: q.trim() })}`);
  }
  return (
    <form role="search" onSubmit={submit} className="flex max-w-xl gap-2">
      <SearchField label="Rechercher un client" placeholder="Nom, téléphone, reçu…" value={q} onChange={setQ} className="flex-1" />
      <Button type="submit" variant="secondary">
        Chercher
      </Button>
    </form>
  );
}

/** Spec 065, R4 : les quatre chiffres, puis la tendance sur 12 mois. */
function Hero({ data }: { data: PlatformDashboard }) {
  const { revenue, accounts } = data;
  const trend = trendPercent(revenue.monthToDateMinor, revenue.previousMonthToDateMinor);
  const conversion = conversionRate(accounts.conversion);
  return (
    <section aria-label="Chiffres clés" className="overflow-hidden rounded-(--radius-card) bg-ink text-white">
      <dl className="grid grid-cols-2 gap-px bg-white/10 xl:grid-cols-[1.4fr_1.4fr_1fr_1fr]">
        <HeroFigure className="max-sm:col-span-2" label="Revenu mensuel" value={money(revenue.mrrMinor)} detail="abonnements en cours, par mois" />
        <HeroFigure
          className="max-sm:col-span-2"
          label="Encaissé ce mois-ci"
          value={money(revenue.monthToDateMinor)}
          detail={trend === null ? 'rien à comparer le mois dernier' : `${trend >= 0 ? '+' : ''}${trend} % contre le mois dernier à la même date`}
          alert={trend !== null && trend < 0}
        />
        <HeroFigure
          label="Comptes payants"
          value={String(accounts.paying)}
          detail={accounts.payingLate > 0 ? `dont ${accounts.payingLate} en retard` : accounts.paying > 0 ? 'tous à jour' : 'aucun paiement'}
          alert={accounts.payingLate > 0}
        />
        <HeroFigure label="En essai" value={String(accounts.byState.trial)} detail={conversion === null ? 'conversion à venir' : `${conversion} % convertis sur 90 j`} />
      </dl>
      <div className="border-t border-white/10 p-5 lg:p-6">
        {revenue.months.some((row) => row.amountMinor > 0) ? <Sparkline months={revenue.months} /> : <p className="text-sm text-white/70">Aucun encaissement sur 12 mois.</p>}
      </div>
    </section>
  );
}

function HeroFigure({ label, value, detail, alert, className }: { label: string; value: string; detail: string; alert?: boolean; className?: string }) {
  return (
    <div className={cn('bg-ink px-5 py-4 lg:px-6 lg:py-6', className)}>
      <dt className="text-sm text-white/70">{label}</dt>
      <dd className="tabular mt-1 text-2xl leading-tight font-semibold whitespace-nowrap">{value}</dd>
      <dd className={cn('mt-0.5 text-sm', alert ? 'text-late-soft' : 'text-white/60')}>{detail}</dd>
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
            <stop offset="0%" stopColor="var(--color-done-soft)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-done-soft)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#hero-area)" />
        <path d={line} fill="none" stroke="var(--color-done-soft)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {points.map(([x, y], index) => (
          <circle key={months[index].month} cx={x} cy={y} r="10" fill="transparent">
            <title>{`${monthLabel(months[index].month)} : ${money(months[index].amountMinor)}`}</title>
          </circle>
        ))}
        {last && <circle cx={last[0]} cy={last[1]} r="4" fill="var(--color-done-soft)" stroke="var(--color-ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs font-medium tracking-wide text-white/40 uppercase">
        <span>{months[0] ? monthLabel(months[0].month) : ''}</span>
        <span>Encaissements · 12 mois</span>
        <span>{months.at(-1) ? monthLabel(months.at(-1)!.month) : ''}</span>
      </figcaption>
    </figure>
  );
}

const TODO_SHOWN = 8;

/** Spec 050, P2 ; spec 065, R5 : qui relancer, combien, et par où. */
function Todo({ data }: { data: PlatformDashboard }) {
  const [all, setAll] = useState(false);
  const { todo, payoutsToApprove, eventPassesToConfirm } = data;
  const total = todo.length + (payoutsToApprove ? 1 : 0) + (eventPassesToConfirm > 0 ? 1 : 0);
  return (
    <Card title="À traiter" aside={total > 0 && <span className="tabular">{total}</span>}>
      {total === 0 ? (
        <EmptyState title="Rien à traiter" description="Aucun retard, aucune échéance proche, aucun compte inactif." />
      ) : (
        <ul className="-my-3 divide-y divide-line">
          {eventPassesToConfirm > 0 && (
            <li>
              <Link href="/plateforme/evenements" className="flex min-h-11 items-center justify-between gap-3 py-3 text-sm">
                <span className="font-medium text-ink">
                  {eventPassesToConfirm} pass d’événement à confirmer
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
              </Link>
            </li>
          )}
          {payoutsToApprove && (
            <li>
              <Link href={`/plateforme/parrainage?onglet=versements&mois=${payoutsToApprove.month}`} className="flex min-h-11 items-center justify-between gap-3 py-3 text-sm">
                <span className="font-medium text-ink">
                  {payoutsToApprove.count} versement{payoutsToApprove.count > 1 ? 's' : ''} de parrainage à valider
                </span>
                <span className="tabular flex shrink-0 items-center gap-1 font-semibold text-ink">
                  {money(payoutsToApprove.netMinor)}
                  <ChevronRight className="size-4 text-ink-3" aria-hidden />
                </span>
              </Link>
            </li>
          )}
          {(all ? todo : todo.slice(0, TODO_SHOWN)).map((item) => (
            <TodoLine key={`${item.tenantId}-${item.reason}`} item={item} />
          ))}
        </ul>
      )}
      {!all && todo.length > TODO_SHOWN && (
        <Button variant="secondary" className="mt-6 self-center" onClick={() => setAll(true)}>
          Voir les {todo.length}
        </Button>
      )}
    </Card>
  );
}

function TodoLine({ item }: { item: PlatformTodoItem }) {
  const whatsapp = whatsappUrl(item.phone, todoMessage(item));
  const href = `/plateforme/comptes/${item.tenantId}`;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <Link href={href} className={cn(TOUCH_LINK, 'min-w-0 truncate font-medium text-ink')}>
            {item.name}
          </Link>
          {item.expectedMinor !== undefined && <span className="tabular shrink-0 font-semibold text-ink">{money(item.expectedMinor)}</span>}
        </div>
        <p className="text-ink-2">
          <span className="font-medium" style={{ color: REASON_COLOR[item.reason] }}>
            {TODO_TITLES[item.reason]}
          </span>{' '}
          {todoDetail(item)}
        </p>
      </div>
      <div className="flex gap-2 max-sm:w-full sm:w-64 sm:justify-end">
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Écrire à ${item.name} sur WhatsApp`} className={buttonClass('secondary', 'sm', 'max-sm:flex-1')}>
            <MessageCircle className="size-4 text-done" aria-hidden />
            WhatsApp
          </a>
        )}
        {item.expectedMinor !== undefined && (
          <ButtonLink href={`${href}${PAYMENT_ANCHOR}`} aria-label={`Encaisser ${item.name}`} variant="secondary" size="sm" className="max-sm:flex-1">
            Encaisser
          </ButtonLink>
        )}
      </div>
    </li>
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
        <li key={row.key} className="flex items-center gap-2.5 text-sm">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: row.color }} aria-hidden />
          <span className="flex-1 text-ink">{row.label}</span>
          <span className="tabular text-ink">{row.value}</span>
          <span className="tabular w-10 text-right text-xs text-ink-3">{row.share} %</span>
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
  const colors = planColors(accounts.byPlan.map((row) => row.plan));
  const parts = accounts.byPlan.map((row) => ({ key: row.plan, value: row.count, color: colors.get(row.plan)! }));
  return (
    <Card title="Comptes par formule" aside={<span className="tabular">{total} au total</span>}>
      <StackedBar parts={parts} label={accounts.byPlan.map((row) => `${row.name} : ${row.count}`).join(', ')} />
      <Legend rows={accounts.byPlan.map((row) => ({ key: row.plan, label: row.name, color: colors.get(row.plan)!, value: String(row.count), share: share(row.count, total) }))} />
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
        <SmallFigure label="Nouveaux" value={accounts.newThisMonth} tone={accounts.newThisMonth > 0 ? 'text-done' : undefined} prefix="+" />
        <SmallFigure label="Perdus" value={accounts.lostThisMonth} tone={accounts.lostThisMonth > 0 ? 'text-late' : undefined} prefix="−" />
        <SmallFigure label="Suspendus" value={accounts.byState.suspended} />
      </dl>
      <p className="mt-1.5 text-xs text-ink-3">Mouvements de ce mois-ci</p>
    </Card>
  );
}

function SmallFigure({ label, value, tone, prefix }: { label: string; value: number; tone?: string; prefix?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-xl font-semibold tracking-[-0.02em]', tone ?? 'text-ink')}>
        {value > 0 && prefix}
        {value}
      </dd>
    </div>
  );
}

function Methods({ data }: { data: PlatformDashboard }) {
  const { byMethod, monthToDateMinor } = data.revenue;
  return (
    <Card title="Moyens de paiement" aside="ce mois-ci">
      {byMethod.length === 0 ? (
        <p className="text-sm text-ink-3">Aucun paiement ce mois-ci.</p>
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
    </Card>
  );
}

/** P4, R7 : des totaux seulement. */
function Usage({ data, className }: { data: PlatformDashboard; className?: string }) {
  const { usage } = data;
  const rows = usage.ordersByDay.map((row) => ({ label: dayLabel(row.day), count: row.count }));
  const total = usage.ordersByDay.reduce((sum, row) => sum + row.count, 0);
  const best = Math.max(1, ...usage.topAccounts.map((row) => row.orders));
  return (
    <Card title="Commandes sur 30 jours" aside={<span className="tabular">{total.toLocaleString('fr-FR')} au total, {usage.activeAccounts7d} compte{usage.activeAccounts7d > 1 ? 's' : ''} actif{usage.activeAccounts7d > 1 ? 's' : ''} sur 7 jours</span>} className={className}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SeriesChart
          kind="area"
          rows={rows}
          series={[{ key: 'count', label: 'Commandes', color: 'var(--color-progress)' }]}
          height={200}
          ariaLabel={`Commandes par jour, tous comptes confondus : ${total} en 30 jours`}
        />
        {usage.topAccounts.length > 0 && (
          <div>
            <h3 className="text-xs font-medium tracking-wide text-ink-3 uppercase">Les plus actifs</h3>
            <ol className="mt-3 flex flex-col gap-4">
              {usage.topAccounts.map((row, index) => (
                <li key={row.tenantId} className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-2 text-sm">
                  <span className="tabular text-xs text-ink-3">{index + 1}</span>
                  <Link href={`/plateforme/comptes/${row.tenantId}`} className={cn(TOUCH_LINK, 'truncate text-ink')}>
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
    </Card>
  );
}

/** R8 : les dernières actions de l'équipe sur les comptes. */
function Activity({ data }: { data: PlatformDashboard }) {
  if (data.recentActivity.length === 0) return null;
  return (
    <Card title="Activité récente" aside="actions de l’équipe TABILO">
      <ol className="-my-2 divide-y divide-line">
        {data.recentActivity.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
            <p className="min-w-0 text-sm text-ink">
              <span className="font-medium">{actionLabel(entry.action)}</span>
              {entry.tenantId && entry.tenantName && (
                <>
                  {' · '}
                  <Link href={`/plateforme/comptes/${entry.tenantId}`} className={cn(TOUCH_LINK, 'text-ink-2')}>
                    {entry.tenantName}
                  </Link>
                </>
              )}
            </p>
            <p className="tabular shrink-0 text-sm text-ink-3">
              {dateTime.format(new Date(entry.createdAt))}
              {entry.adminName && ` · ${entry.adminName}`}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
