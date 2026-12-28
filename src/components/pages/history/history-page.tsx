'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Inbox, ReceiptText } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { RequestDialogs, type RequestDialog } from '@/components/pages/requests/request-dialogs';
import { useFloor, useRequestTypes, useStaff } from '@/components/pages/requests/use-requests';
import { Badge, Button, Card, EmptyState, ErrorState, FilterSelect, PageHeader, Pagination, Spinner } from '@/components/ui';
import { CellStack, ChevronCell, DataTable, TBody, Td, Th, THead, TRow } from '@/components/ui/data-table';
import { requestIcon, STATUS_LABELS, STATUS_TONE } from '@/constants/requests';
import { cn } from '@/lib/utils';
import { REQUEST_STATUSES, type ServiceRequest } from '@/contracts';
import { estKey, useEstablishmentId, useTimezone } from '@/hooks/use-establishment';
import { receiptsApi, requestsApi, type RequestFilters } from '@/services/api';
import { errorMessage, toHttpError } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { useCan } from '@/stores/auth.store';
import { formatDuration } from '@/utils/time';
import { Filters } from '@/components/ui/filters';
import { Avatar } from '@/components/ui/avatar';

function formatTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
}

function formatDay(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(new Date(iso));
}

function delay(request: ServiceRequest, until: string | null): string | null {
  return until && formatDuration((new Date(until).getTime() - new Date(request.createdAt).getTime()) / 1000);
}

const takenLate = (request: ServiceRequest) => request.acceptedAt !== null && request.acceptedAt > request.dueAt;

const PERIODS = [
  { value: 'today', label: 'Aujourd’hui', days: 0 },
  { value: '7d', label: '7 derniers jours', days: 7 },
  { value: '30d', label: '30 derniers jours', days: 30 },
  { value: 'all', label: 'Toute la période', days: null },
] as const;

function periodStart(value: string): string | undefined {
  const period = PERIODS.find((p) => p.value === value);
  if (!period || period.days === null) return undefined;
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - period.days);
  return date.toISOString();
}

/**
 * Spec 049, R11 et CA-049-12 : « 2026-0042 » ouvre la commande réglée ; son bouton « Reçu » ouvre le reçu.
 * La recherche porte sur toute la période, quels que soient les filtres.
 */
function ReceiptSearch({ onFound }: { onFound: (request: Awaited<ReturnType<typeof requestsApi.get>>) => void }) {
  const establishmentId = useEstablishmentId();
  const [number, setNumber] = useState('');
  const search = useMutation({
    mutationFn: async (value: string) => {
      const receipt = await receiptsApi.byNumber(establishmentId, value);
      return requestsApi.get(establishmentId, receipt.requestIds?.[0] ?? '');
    },
    onSuccess: (request) => {
      setNumber('');
      onFound(request);
    },
    onError: (error) =>
      toHttpError(error).code === 'RECEIPT_NOT_FOUND'
        ? toast.error('Reçu introuvable', `Aucun reçu N° ${number.trim()} dans cet établissement.`)
        : toast.error('Recherche impossible', errorMessage(error)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (number.trim()) search.mutate(number.trim());
  };
  return (
    <form onSubmit={submit} role="search" className="flex h-11 items-center gap-1.5 rounded-(--radius-card) bg-surface pl-3 ring-1 ring-line transition-shadow duration-(--duree-micro) ease-apple ring-inset hover:ring-line-strong/50 focus-within:ring-2 focus-within:ring-ink max-sm:order-1 max-sm:w-full">
      <ReceiptText className="size-4 shrink-0 text-ink-3" aria-hidden />
      <input
        value={number}
        onChange={(event) => setNumber(event.target.value)}
        inputMode="numeric"
        placeholder="N° de reçu"
        aria-label="Rechercher un reçu par son numéro"
        className="tabular h-full w-28 min-w-0 flex-1 bg-transparent text-base sm:text-sm text-ink outline-none placeholder:text-ink-3"
      />
      <Button type="submit" loading={search.isPending} disabled={!number.trim()}>
        Ouvrir
      </Button>
    </form>
  );
}

export function HistoryPage() {
  const establishmentId = useEstablishmentId();
  const timezone = useTimezone();
  const canSeeStaff = useCan('staff.read');
  const floor = useFloor();
  const types = useRequestTypes();
  const staff = useStaff(canSeeStaff);
  const [period, setPeriod] = useState('today');
  const [filters, setFilters] = useState<RequestFilters>({ scope: 'all', page: 1, pageSize: 25 });
  const [dialog, setDialog] = useState<RequestDialog>(null);

  const query = { ...filters, from: periodStart(period) };
  const { data, isPending, isLoadingError, error, refetch, isFetching } = useQuery({
    queryKey: estKey(establishmentId, 'requests', 'history', query),
    queryFn: () => requestsApi.list(establishmentId, query),
    placeholderData: keepPreviousData,
  });
  const activeFilters = [filters.status, filters.areaId, filters.requestTypeId, filters.assigneeId, filters.escalated].filter(Boolean).length;
  const set = (patch: RequestFilters) => setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));

  return (
    <>
      <PageHeader compact title="Historique" description="Toutes les demandes, avec leurs délais et leur déroulé." />

      <div className="flex flex-wrap gap-2">
        <FilterSelect label="Période" className="max-sm:flex-1" value={period} onChange={(e) => { setPeriod(e.target.value); set({}); }}>
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </FilterSelect>
        <Filters active={activeFilters}>
          <FilterSelect label="Statut" value={filters.status ?? ''} onChange={(e) => set({ status: e.target.value || undefined })}>
            <option value="">Tous les statuts</option>
            {REQUEST_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Zone" value={filters.areaId ?? ''} onChange={(e) => set({ areaId: e.target.value || undefined })}>
            <option value="">Toutes les zones</option>
            {(floor.data ?? []).map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Type de demande" value={filters.requestTypeId ?? ''} onChange={(e) => set({ requestTypeId: e.target.value || undefined })}>
            <option value="">Tous les types</option>
            {(types.data ?? []).map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </FilterSelect>
          {canSeeStaff && (
            <FilterSelect label="Membre" value={filters.assigneeId ?? ''} onChange={(e) => set({ assigneeId: e.target.value || undefined })}>
              <option value="">Toute l’équipe</option>
              {(staff.data ?? []).map((member) => (
                <option key={member.id} value={member.id}>
                  {member.firstName} {member.lastName}
                </option>
              ))}
            </FilterSelect>
          )}
          <FilterSelect
            label="Alerte"
            value={filters.escalated ? 'escalated' : ''}
            onChange={(e) => set({ escalated: e.target.value === 'escalated' || undefined })}
          >
            <option value="">Avec ou sans escalade</option>
            <option value="escalated">Escaladées</option>
          </FilterSelect>
        </Filters>
        <ReceiptSearch onFound={(request) => setDialog({ kind: 'detail', request })} />
      </div>

      <div className="mt-4">
        {isPending ? (
          <Spinner />
        ) : isLoadingError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={<Inbox className="size-6" aria-hidden />} title="Aucune demande" description="Aucune demande ne correspond à ces filtres." />
        ) : (
          <div className={cn('transition-opacity duration-(--duree-micro) ease-apple', isFetching && 'opacity-60')}>
            <Card className="overflow-hidden sm:hidden">
              <ul aria-label="Historique des demandes" className="divide-y divide-line">
                {data.items.map((request) => (
                  <RequestLine key={request.id} request={request} timezone={timezone} onOpen={() => setDialog({ kind: 'detail', request })} />
                ))}
              </ul>
            </Card>
            <DataTable label="Historique des demandes" minWidth={860} className="max-sm:hidden">
              <THead>
                <Th className="w-20">Table</Th>
                <Th>Demande</Th>
                <Th>Créée</Th>
                <Th>Statut</Th>
                <Th>Responsable</Th>
                <Th align="right">Prise en charge</Th>
                <Th align="right">Résolution</Th>
                <th className="w-10 border-b border-line bg-sunken/85" aria-hidden />
              </THead>
              <TBody>
                {data.items.map((request) => {
                  const Icon = requestIcon(request.type.icon);
                  const open = () => setDialog({ kind: 'detail', request });
                  return (
                    <TRow key={request.id} onOpen={open} label={`Table ${request.table.label}, ${request.type.label}, ${STATUS_LABELS[request.status]}${request.assignee ? `, ${request.assignee.firstName} ${request.assignee.lastName}` : ''}, créée à ${formatTime(request.createdAt, timezone)}`}>
                      <Td>
                        <span className="tabular grid h-9 min-w-9 place-items-center rounded-lg bg-sunken px-2 font-mono text-base font-semibold text-ink">
                          {request.table.label}
                        </span>
                      </Td>
                      <Td>
                        <span className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                            <Icon className="size-4" aria-hidden />
                          </span>
                          <CellStack
                            primary={
                              <>
                                {request.type.label}
                                {request.quantity !== null && <span className="tabular text-ink-2"> × {request.quantity}</span>}
                              </>
                            }
                            secondary={request.area.name}
                          />
                        </span>
                      </Td>
                      <Td>
                        <CellStack primary={<span className="tabular">{formatTime(request.createdAt, timezone)}</span>} secondary={formatDay(request.createdAt, timezone)} />
                      </Td>
                      <Td>
                        <span className="flex flex-wrap gap-1">
                          <Badge tone={STATUS_TONE[request.status]}>
                            <span className="size-1.5 rounded-full bg-current" aria-hidden />
                            {STATUS_LABELS[request.status]}
                          </Badge>
                          {request.escalatedAt && <Badge tone="late">Escaladée</Badge>}
                        </span>
                      </Td>
                      <Td>
                        {request.assignee ? (
                          <span className="flex items-center gap-2">
                            <Avatar name={`${request.assignee.firstName} ${request.assignee.lastName}`} className="size-7 text-xs" />
                            <span className="truncate text-ink">
                              {request.assignee.firstName} {request.assignee.lastName}
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </Td>
                      <Td align="right" numeric className={takenLate(request) ? 'font-semibold text-late' : 'text-ink'}>
                        {delay(request, request.acceptedAt) ?? '—'}
                      </Td>
                      <Td align="right" numeric className="text-ink-2">
                        {delay(request, request.resolvedAt) ?? '—'}
                      </Td>
                      <ChevronCell />
                    </TRow>
                  );
                })}
              </TBody>
            </DataTable>
          </div>
        )}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={(page) => set({ page })} />}
      </div>

      <RequestDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
}

function RequestLine({ request, timezone, onOpen }: { request: ServiceRequest; timezone?: string; onOpen: () => void }) {
  const late = takenLate(request);
  const taken = delay(request, request.acceptedAt);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="tabular grid h-11 min-w-11 shrink-0 place-items-center rounded-lg bg-sunken px-2 font-mono text-base font-semibold text-ink">
          <span className="sr-only">Table </span>
          {request.table.label}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium text-ink">
              {request.type.label}
              {request.quantity !== null && <span className="tabular text-ink-2"> × {request.quantity}</span>}
            </span>
            <Badge tone={STATUS_TONE[request.status]}>{STATUS_LABELS[request.status]}</Badge>
          </span>
          <span className="tabular mt-1 flex items-baseline justify-between gap-2 text-sm text-ink-2">
            <span className="truncate">
              {formatTime(request.createdAt, timezone)}
              {request.assignee && ` · ${request.assignee.firstName}`}
            </span>
            {taken && (
              <span className={cn('shrink-0', late && 'font-semibold text-late')}>
                {late ? 'retard · ' : 'pris en '}
                {taken}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
