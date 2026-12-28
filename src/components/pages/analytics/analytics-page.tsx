'use client';

import { RequestsByState } from './requests-by-state';
import { ExportPanel } from './export-panel';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ChartKindPicker, useChartKind } from '@/components/ui/charts/chart-kind';
import { SeriesChart } from '@/components/ui/charts/series-chart';
import { useFloor, useStaff } from '@/components/pages/requests/use-requests';
import { Card, EmptyState, ErrorState, FilterSelect, PageHeader, Tabs } from '@/components/ui';
import { Filters } from '@/components/ui/filters';
import { DataTable, TBody, Td, Th, THead, TRow } from '@/components/ui/data-table';
import type { Breakdown, Report } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { analyticsApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { currencyDigits, formatMoney } from '@/utils/money';
import { formatDuration } from '@/utils/time';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const PERIODS = [
  { value: 'today', label: 'Aujourd’hui', days: 0 },
  { value: '7d', label: '7 derniers jours', days: 6 },
  { value: '30d', label: '30 derniers jours', days: 29 },
  { value: '90d', label: '90 derniers jours', days: 89 },
];

const ON_TIME = 'var(--color-progress)';
const LATE = 'var(--color-late)';
const AMOUNT = 'var(--color-done)';

function range(period: string): { from: string; to: string } {
  const days = PERIODS.find((p) => p.value === period)?.days ?? 0;
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - days);
  const to = new Date();
  to.setHours(24, 0, 0, 0);
  return { from: from.toISOString(), to: to.toISOString() };
}

function bucketLabel(bucket: string, kind: Report['period']['bucket']): string {
  const date = new Date(bucket);
  return kind === 'hour'
    ? `${String(date.getHours()).padStart(2, '0')} h`
    : new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(date);
}

type ReportTab = 'sales' | 'service';

export function AnalyticsPage() {
  const [tab, setTab] = useState<ReportTab>('sales');
  const establishmentId = useEstablishmentId();
  const floor = useFloor();
  const staff = useStaff();
  const [period, setPeriod] = useState('7d');
  const [areaId, setAreaId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  // Bornes figées par période : la clé de cache reste stable entre deux rendus.
  const bounds = useMemo(() => range(period), [period]);
  const params = { ...bounds, areaId: areaId || undefined, assigneeId: assigneeId || undefined };
  const { data, isPending, isLoadingError, error, refetch } = useQuery({
    queryKey: estKey(establishmentId, 'report', params),
    queryFn: () => analyticsApi.report(establishmentId, params),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader compact title="Rapport" description="Indicateurs calculés à partir des demandes réelles de l’établissement." />
      <div className="flex gap-2 sm:flex-wrap">
        <FilterSelect label="Période" className="max-sm:flex-1" value={period} onChange={(e) => setPeriod(e.target.value)}>
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </FilterSelect>
        <Filters active={Number(areaId !== '') + Number(assigneeId !== '')}>
          <FilterSelect label="Zone" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">Toutes les zones</option>
            {(floor.data ?? []).map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Membre" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Toute l’équipe</option>
            {(staff.data ?? []).filter((m) => m.canHandleRequests).map((member) => (
              <option key={member.id} value={member.id}>
                {member.firstName} {member.lastName}
              </option>
            ))}
          </FilterSelect>
        </Filters>
      </div>
      <div className="mt-4 max-w-xs">
        <Tabs
          label="Rapport"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'sales', label: 'Ventes' },
            { value: 'service', label: 'Service' },
          ]}
        />
      </div>

      <div className="mt-6">
        {isPending ? (
          <SkeletonScreen className="flex flex-col gap-8">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-96" />
          </SkeletonScreen>
        ) : isLoadingError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        ) : data.totals.total === 0 ? (
          <EmptyState icon={<BarChart3 className="size-6" aria-hidden />} title="Aucune demande sur cette période" description="Les indicateurs apparaîtront dès les premières demandes." />
        ) : tab === 'sales' ? (
          <SalesReport report={data} />
        ) : (
          <ServiceReport report={data} />
        )}
      </div>
      {tab === 'sales' ? <ExportPanel /> : <RequestsByState />}
    </>
  );
}

function ServiceReport({ report }: { report: Report }) {
  const { totals } = report;
  const handled = totals.resolved + totals.cancelled;
  const lateShare = totals.total > 0 ? Math.round((totals.late / totals.total) * 100) : 0;
  const amountCurrency = report.sales.orders > 0 ? report.sales.currency : null;
  const [requestsKind, setRequestsKind] = useChartKind('rapport-demandes');
  const series = report.series.map((point) => ({
    label: bucketLabel(point.bucket, report.period.bucket),
    onTime: point.total - point.late,
    late: point.late,
    total: point.total,
  }));

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid grid-cols-2 gap-6">
        <Figure label="Demandes" value={totals.total} hint={`${totals.resolved} résolues · ${totals.cancelled} annulées · ${totals.total - handled} en cours`} />
        <Figure label="En retard" value={`${lateShare} %`} hint={`${totals.late} demande${totals.late > 1 ? 's' : ''} · ${totals.escalated} escaladée${totals.escalated > 1 ? 's' : ''}`} tone={totals.late > 0 ? 'late' : undefined} />
      </dl>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title" className="text-base font-semibold text-ink">
          Délais médians par étape
        </h2>
        <p className="mt-1 text-sm text-ink-2">Temps écoulé depuis la création de la demande.</p>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-(--radius-card) bg-line ring-1 ring-line sm:grid-cols-4">
          {[
            { label: 'Affectation', median: totals.medianAssignSeconds },
            { label: 'Prise en charge', median: totals.medianAcceptSeconds, average: totals.averageAcceptSeconds },
            { label: 'Début du traitement', median: totals.medianStartSeconds },
            { label: 'Résolution', median: totals.medianResolveSeconds, average: totals.averageResolveSeconds },
          ].map(({ label, median, average }) => (
            <div key={label} className="bg-surface px-4 py-3">
              <dt className="text-sm text-ink-2">{label}</dt>
              <dd className="tabular mt-1 text-lg font-semibold text-ink">{formatDuration(median)}</dd>
              {average !== undefined && <dd className="tabular text-xs text-ink-2">moyenne : {formatDuration(average)}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="series-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="series-title" className="text-base font-semibold text-ink">
            Demandes par {report.period.bucket === 'hour' ? 'heure' : 'jour'}
          </h2>
          <ul className="flex flex-wrap items-center gap-4 text-xs text-ink-2" aria-label="Légende">
            <li>
              <ChartKindPicker value={requestsKind} onChange={setRequestsKind} label="Type du graphique des demandes" />
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: ON_TIME }} aria-hidden />
              Dans les délais
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: LATE }} aria-hidden />
              En retard
            </li>
          </ul>
        </div>
        <Card className="mt-3 p-4">
          <SeriesChart
            kind={requestsKind}
            rows={series}
            series={[
              { key: 'onTime', label: 'Dans les délais', color: ON_TIME },
              { key: 'late', label: 'En retard', color: LATE },
            ]}
            ariaLabel={`Demandes par ${report.period.bucket === 'hour' ? 'heure' : 'jour'} ; le détail figure dans le tableau ci-dessous`}
          />
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-sm font-medium text-ink-2 hover:text-ink">Voir les données</summary>
            <DataTable label="Données du graphique" minWidth={280} className="mt-2">
              <THead>
                <Th>{report.period.bucket === 'hour' ? 'Heure' : 'Jour'}</Th>
                <Th align="right">Demandes</Th>
                <Th align="right">En retard</Th>
              </THead>
              <TBody>
                {series.map((point) => (
                  <TRow key={point.label}>
                    <Td className="text-ink">{point.label}</Td>
                    <Td align="right" numeric className="text-ink">
                      {point.total}
                    </Td>
                    <Td align="right" numeric className={point.late > 0 ? 'text-late' : 'text-ink-3'}>
                      {point.late}
                    </Td>
                  </TRow>
                ))}
              </TBody>
            </DataTable>
          </details>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <BreakdownTable title="Par type de demande" heading="Type" rows={report.byType} currency={amountCurrency} />
        <BreakdownTable title="Par zone" heading="Zone" rows={report.byArea} currency={amountCurrency} />
        <BreakdownTable title="Tables les plus sollicitées" heading="Table" rows={report.byTable} currency={amountCurrency} />
        <BreakdownTable title="Par membre de l’équipe" heading="Membre" rows={report.byStaff} currency={amountCurrency} empty="Aucune demande prise en charge sur la période." />
      </div>
    </div>
  );
}

function Figure({ label, value, hint, tone }: { label: string; value: number | string; hint: string; tone?: 'late' }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className={`tabular mt-1 text-3xl leading-none font-semibold whitespace-nowrap ${tone === 'late' ? 'text-late' : 'text-ink'}`}>{value}</dd>
      <dd className="mt-1.5 text-xs text-ink-3">{hint}</dd>
    </div>
  );
}

function BreakdownTable({ title, heading, rows, empty, currency }: { title: string; heading: string; rows: Breakdown[]; empty?: string; currency: string | null }) {
  const max = Math.max(1, ...rows.map((row) => row.total));
  return (
    <section>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-ink-2">{empty ?? 'Aucune donnée sur la période.'}</p>
      ) : (
        <>
          <Card className="mt-3 overflow-hidden sm:hidden">
            <ul aria-label={title} className="divide-y divide-line">
              {rows.map((row) => (
                <li key={row.id} className="px-4 py-3 text-sm">
                  <p className="flex items-baseline justify-between gap-3 font-medium text-ink">
                    <span className="min-w-0 truncate">{row.label}</span>
                    <span className="tabular shrink-0">{`${row.total} demande${row.total > 1 ? 's' : ''}`}</span>
                  </p>
                  <ShareBar share={row.total / max} />
                  <p className="tabular mt-1.5 flex flex-wrap justify-between gap-x-3 text-ink-2">
                    <span className={row.late > 0 ? 'font-semibold text-late' : undefined}>{row.late} en retard</span>
                    <span>prise en charge {formatDuration(row.medianAcceptSeconds)}</span>
                    {currency && row.amountMinor > 0 && <span className="font-medium text-ink">{formatMoney(row.amountMinor, currency)}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
          <DataTable label={title} minWidth={currency ? 500 : 400} className="mt-3 max-sm:hidden">
            <THead>
              <Th>{heading}</Th>
              <Th align="right">Demandes</Th>
              <Th align="right">En retard</Th>
              <Th align="right">Prise en ch.</Th>
              {currency && <Th align="right">Montant</Th>}
            </THead>
            <TBody>
              {rows.map((row) => (
                <TRow key={row.id}>
                  <Td header>
                    <span className="font-medium text-ink">{row.label}</span>
                    <ShareBar share={row.total / max} />
                  </Td>
                  <Td align="right" numeric className="font-semibold text-ink">
                    {row.total}
                  </Td>
                  <Td align="right" numeric className={row.late > 0 ? 'font-semibold text-late' : 'text-ink-3'}>
                    {row.late}
                  </Td>
                  <Td align="right" numeric className="text-ink-2">
                    {formatDuration(row.medianAcceptSeconds)}
                  </Td>
                  {currency && (
                    <Td align="right" numeric className="text-ink">
                      {row.amountMinor > 0 ? formatMoney(row.amountMinor, currency) : '—'}
                    </Td>
                  )}
                </TRow>
              ))}
            </TBody>
          </DataTable>
        </>
      )}
    </section>
  );
}

function ShareBar({ share }: { share: number }) {
  return (
    <span className="mt-1.5 block h-1.5 rounded-full bg-sunken" aria-hidden>
      <span className="block h-1.5 origin-left animate-grow rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
    </span>
  );
}

/** Ventes (spec 001, R15) : montant des commandes servies, jamais un encaissement. */
function SalesReport({ report }: { report: Report }) {
  const [salesKind, setSalesKind] = useChartKind('rapport-ventes');
  const { sales } = report;
  const unit = report.period.bucket === 'hour' ? 'heure' : 'jour';
  if (sales.orders === 0) {
    return (
      <section aria-label="Ventes">
        <p className="text-sm text-ink-2">Aucune commande servie sur la période.</p>
      </section>
    );
  }
  const money = (minor: number) => formatMoney(minor, sales.currency);
  const points = report.series.map((point) => ({ label: bucketLabel(point.bucket, report.period.bucket), amountMinor: point.amountMinor }));

  return (
    <section aria-label="Ventes" className="flex flex-col gap-6">
      <p className="text-sm text-ink-2">Commandes passées depuis la carte et servies. Montant déclaratif, hors encaissement.</p>
      <dl className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Figure label="Montant des commandes servies" value={money(sales.amountMinor)} hint={`${sales.orders} commande${sales.orders > 1 ? 's' : ''} servie${sales.orders > 1 ? 's' : ''}`} />
        <Figure label="Panier moyen" value={sales.averageMinor === null ? '—' : money(sales.averageMinor)} hint="par commande servie" />
      </dl>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Montant servi par {unit}</h2>
            <ChartKindPicker value={salesKind} onChange={setSalesKind} label="Type du graphique des ventes" />
          </div>
          <Card className="mt-3 p-4">
            <SeriesChart
              kind={salesKind}
              rows={points}
              series={[{ key: 'amountMinor', label: 'Montant servi', color: AMOUNT }]}
              height={224}
              format={money}
              axisFormat={(value) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(value / 10 ** currencyDigits(sales.currency))}
              ariaLabel={`Montant servi par ${unit} ; le détail figure dans le tableau ci-dessous`}
            />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-sm font-medium text-ink-2 hover:text-ink">Voir les données</summary>
              <DataTable label="Données des ventes" minWidth={240} className="mt-2">
                <THead>
                  <Th>{unit === 'heure' ? 'Heure' : 'Jour'}</Th>
                  <Th align="right">Montant servi</Th>
                </THead>
                <TBody>
                  {points.map((point) => (
                    <TRow key={point.label}>
                      <Td className="text-ink">{point.label}</Td>
                      <Td align="right" numeric className="text-ink">
                        {money(point.amountMinor)}
                      </Td>
                    </TRow>
                  ))}
                </TBody>
              </DataTable>
            </details>
          </Card>
        </div>

        <div>
          <h2 className="text-base font-semibold text-ink">Articles les plus vendus</h2>
          <Card className="mt-3 overflow-hidden sm:hidden">
            <ol aria-label="Articles les plus vendus" className="divide-y divide-line">
              {sales.topItems.map((item, index) => (
                <li key={item.menuItemId} className="tabular flex items-baseline gap-3 px-4 py-3 text-sm">
                  <span className="text-ink-3">{index + 1}</span>
                  <span className="min-w-0 flex-1 font-medium text-ink">{item.name}</span>
                  <span className="shrink-0 text-ink-2">×{item.quantity}</span>
                  <span className="shrink-0 font-semibold text-ink">{money(item.amountMinor)}</span>
                </li>
              ))}
            </ol>
          </Card>
          <DataTable label="Articles les plus vendus" minWidth={360} className="mt-3 max-sm:hidden">
            <THead>
              <Th className="w-12">#</Th>
              <Th>Article</Th>
              <Th align="right">Quantité</Th>
              <Th align="right">Montant</Th>
            </THead>
            <TBody>
              {sales.topItems.map((item, index) => (
                <TRow key={item.menuItemId}>
                  <Td numeric className="text-ink-3">
                    {index + 1}
                  </Td>
                  <Td header className="font-medium text-ink">
                    {item.name}
                  </Td>
                  <Td align="right" numeric className="text-ink">
                    ×{item.quantity}
                  </Td>
                  <Td align="right" numeric className="font-semibold text-ink">
                    {money(item.amountMinor)}
                  </Td>
                </TRow>
              ))}
            </TBody>
          </DataTable>
        </div>
      </div>
    </section>
  );
}
