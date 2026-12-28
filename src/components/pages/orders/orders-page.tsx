'use client';

import * as Menu from '@radix-ui/react-dropdown-menu';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, Check, CheckCheck, ClipboardList, CookingPot, Info, MoreHorizontal, Search, SlidersHorizontal, X, type LucideIcon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { CategoryImage } from '@/components/pages/menu/category-image';
import { capabilitiesOf, type Viewer } from '@/components/pages/requests/capabilities';
import { RequestCard } from '@/components/pages/requests/request-card';
import { RequestDialogs, type RequestDialog } from '@/components/pages/requests/request-dialogs';
import { useActiveRequests, useFloor, useRequestAction, useRequestTypes, useUnpaidOrders } from '@/components/pages/requests/use-requests';
import { Button, Dialog, EmptyState, ErrorState, FilterSelect, moveChoiceWithKeys, Spinner } from '@/components/ui';
import { SlideToConfirm } from '@/components/ui/slide-to-confirm';
import type { ServiceRequest } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { useCurrency } from '@/hooks/use-currency';
import { useNow } from '@/hooks/use-now';
import { requestIcon } from '@/constants/requests';
import { cn } from '@/lib/utils';
import { establishmentApi, menuApi, requestsApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { useAuthStore, useMembership } from '@/stores/auth.store';
import { formatMoney } from '@/utils/money';
import { formatClock, secondsSince } from '@/utils/time';
import { URGENCY_LABEL, URGENCY_TILE, urgencyOf } from '@/utils/urgency';
import { PrecisionBanner, PrecisionFlags, precisionLabel } from '@/components/pages/requests/precisions';
import {
  COLUMN_LABELS, COLUMN_STYLE, columnOf, columnsFor, countFilters, dishImages, filterOrders, groupOrders, hasFilters, liveGrid, nextStep, NO_FILTERS, serviceDemands, slideTone, startOfToday, STATUS_PILL,
  type DishImage, type OrderFilters, type WhoFilter, type OrderColumn, type OrderStep,
} from './orders-logic';
import { RequestMarker, ZoneFlag, zoneLabel } from '@/components/pages/requests/client-tags';
import { useTouchGuard } from './use-touch-guard';
import { ArrivalItem, ArrivalScope } from '@/components/ui/arrival';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

/** Spec 007 : écran « Commandes », pensé pour une tablette en cuisine ou au comptoir. */

type View = 'live' | 'served';

/** Boutons à toucher (spec 025) : « prête » et « servie » se glissent et n'ont pas d'icône. */
const STEP_ICON: Partial<Record<OrderStep['label'], LucideIcon>> = {
  Accepter: Check,
  Préparation: CookingPot,
};

export function OrdersPage() {
  const establishmentId = useEstablishmentId();
  const now = useNow();
  const me = useAuthStore((state) => state.me);
  const membership = useMembership();
  const viewer: Viewer = useMemo(
    () => ({ id: me?.id ?? '', can: (permission) => membership?.permissions.includes(permission) ?? false }),
    [me, membership],
  );
  const active = useActiveRequests();
  // Spec 026, R2 : les commandes servies non réglées restent dans la grille « En cours ».
  const unpaid = useUnpaidOrders();
  const establishment = useQuery({ queryKey: estKey(establishmentId, 'establishment'), queryFn: () => establishmentApi.get(establishmentId) });
  const menu = useQuery({ queryKey: estKey(establishmentId, 'menu'), queryFn: () => menuApi.overview(establishmentId) });
  const action = useRequestAction();
  const [dialog, setDialog] = useState<RequestDialog>(null);
  const [view, setView] = useState<View>('live');
  const [filters, setFilters] = useState<OrderFilters>(NO_FILTERS);
  const floor = useFloor();
  const areas = floor.data ?? [];

  const separateKitchen = establishment.data?.separateKitchen ?? false;
  const columns = columnsFor(separateKitchen, establishment.data?.serviceMode);
  // Compteurs du filtre « État » : calculés avec les autres filtres, mais sans lui.
  const groups = useMemo(
    () => groupOrders(filterOrders([...(active.data?.items ?? []), ...(unpaid.data?.items ?? [])], filters, viewer.id), separateKitchen),
    [active.data, unpaid.data, separateKitchen, filters, viewer.id],
  );
  const status = filters.status !== 'all' && !columns.includes(filters.status) ? 'all' : filters.status;
  const grid = useMemo(() => liveGrid(groups, status), [groups, status]);
  const demands = useMemo(() => serviceDemands(filterOrders(active.data?.items ?? [], filters, viewer.id)), [active.data, filters, viewer.id]);
  const demandsSection = useRef<HTMLElement>(null);
  const images = useMemo(() => dishImages(menu.data), [menu.data]);
  const everything = useMemo(() => {
    const all = groupOrders([...(active.data?.items ?? []), ...(unpaid.data?.items ?? [])], separateKitchen);
    return liveGrid(all, 'all').length + serviceDemands(active.data?.items ?? []).length;
  }, [active.data, unpaid.data, separateKitchen]);
  const hidden = everything - grid.length - demands.length;
  const guard = useTouchGuard([...grid, ...demands].map((request) => request.id).join());
  const [filtersOpen, setFiltersOpen] = useState(false);

  if (active.isPending || establishment.isPending) {
    return (
      <SkeletonScreen>
        <Skeleton className="h-12 sm:h-16 sm:w-3/5" />
        <Skeleton className="mt-4 hidden h-25 sm:block xl:h-11" />
        <div className="mt-3 grid grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      </SkeletonScreen>
    );
  }
  if (active.isLoadingError || establishment.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(active.error ?? establishment.error)}
        onRetry={() => {
          void active.refetch();
          void establishment.refetch();
        }}
      />
    );
  }

  const card = (request: ServiceRequest) => (
    <OrderCard
      key={request.id}
      request={request}
      now={now}
      viewer={viewer}
      images={images}
      step={nextStep(request, separateKitchen, viewer)}
      busy={action.isPending && action.variables?.id === request.id}
      onStep={(step) => action.mutate({ id: request.id, action: step.action })}
      onAcknowledge={() => action.mutate({ id: request.id, action: 'acknowledge-escalation' })}
      onDialog={setDialog}
    />
  );
  const demandsLabel = `${demands.length} demande${demands.length > 1 ? 's' : ''}`;
  const demandIcons = [...new Set(demands.map((request) => request.type.icon))].map((icon) => ({ icon, Icon: requestIcon(icon) }));
  const statuses = view === 'live' ? columns.map((column) => ({ value: column, label: COLUMN_LABELS[column], count: groups[column].length })) : null;
  const activeFilters = countFilters(filters);

  return (
    <ArrivalScope>
      <header className="flex items-center justify-between gap-2 sm:mb-2 sm:items-start sm:gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-[1.1] font-bold tracking-tight text-ink sm:text-3xl">Commandes</h1>
          <p className="mt-1.5 hidden text-base text-ink-2 sm:block">
            {view === 'served' ? 'Commandes servies aujourd’hui.' : separateKitchen ? 'Accepter, signaler prête, servir, régler.' : 'Accepter, servir, puis régler.'}
          </p>
        </div>
        <div role="tablist" aria-label="Affichage" onKeyDown={moveChoiceWithKeys} className="relative flex shrink-0 items-center gap-1 rounded-full bg-sunken/80 p-0.5 sm:mr-12 sm:gap-5 sm:p-2 lg:mr-20">
          {/*
            Décalage du fond blanc : icône (44 px) + écart (4 px) sur téléphone ;
            icône + écart (20 px) + barre (1 px) + écart (20 px) au-delà.
          */}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-0.5 left-0.5 size-11 rounded-full bg-surface shadow-raised transition-transform duration-(--duree-micro) ease-spring motion-reduce:transition-none sm:top-2 sm:left-2',
              view === 'served' && 'translate-x-12 sm:translate-x-[85px]',
            )}
          />
          <ViewIcon active={view === 'live'} onClick={() => setView('live')} label="En cours" icon={CookingPot} />
          <span className="relative z-10 hidden w-px self-stretch bg-line sm:block" aria-hidden />
          <ViewIcon active={view === 'served'} onClick={() => setView('served')} label="Servies aujourd’hui" icon={CheckCheck} />
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label={activeFilters > 0 ? `Filtrer, ${activeFilters} filtre${activeFilters > 1 ? 's actifs' : ' actif'}` : 'Filtrer'}
          className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink ring-1 ring-line-strong sm:hidden"
        >
          <SlidersHorizontal className="size-5" aria-hidden />
          {activeFilters > 0 && (
            <span className="tabular absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-ink text-xs font-semibold text-white" aria-hidden>
              {activeFilters}
            </span>
          )}
        </button>
      </header>

      <OrderToolbar filters={filters} onChange={setFilters} areas={areas} statuses={statuses} className="mt-4 max-sm:hidden" />
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen} title="Filtrer" variant="sheet">
        <OrderToolbar filters={filters} onChange={setFilters} areas={areas} statuses={statuses} />
      </Dialog>
      {view === 'live' && hidden > 0 && (
        <button type="button" onClick={() => setFilters(NO_FILTERS)} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2">
          {hidden} masquée{hidden > 1 ? 's' : ''} ·<span className="font-semibold text-ink underline underline-offset-4">Tout voir</span>
        </button>
      )}

      {view === 'served' ? (
        <ServedToday now={now} images={images} filters={filters} viewerId={viewer.id} onClear={() => setFilters(NO_FILTERS)} />
      ) : grid.length === 0 && demands.length === 0 ? (
        hasFilters(filters) ? (
          <NoMatch />
        ) : (
          <div className="mt-5">
            <EmptyState icon={<CookingPot className="size-6" aria-hidden />} title="Aucune commande en cours" description="Les commandes des clients apparaissent ici dès qu’elles sont passées." />
          </div>
        )
      ) : (
        <>
          {grid.length > 0 && demands.length > 0 && (
            <button
              type="button"
              onClick={() => demandsSection.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
              className="sticky top-(--sous-la-barre) z-20 mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-wait px-4 text-sm font-semibold text-wait-ink shadow-raised sm:mt-4"
            >
              {demandIcons.map(({ icon, Icon }) => (
                <Icon key={icon} className="size-4" aria-hidden />
              ))}
              {demandsLabel}
              <ArrowDown className="size-4" aria-hidden />
            </button>
          )}
          {/* Spec 062, R5 : une commande par ligne sur téléphone. */}
          {grid.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 items-start gap-3 sm:mt-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4" {...guard}>
              {grid.map((request) => (
                <ArrivalItem key={request.id} id={request.id} className="min-w-0">
                  {card(request)}
                </ArrivalItem>
              ))}
            </ul>
          )}
          {demands.length > 0 && (
            <section ref={demandsSection} aria-labelledby="demands-title" className="mt-7 scroll-mt-20">
              <h2 id="demands-title" className="text-lg font-semibold text-ink">Demandes</h2>
              <ul className="mt-3 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3" {...guard}>
                {demands.map((request) => (
                  <ArrivalItem key={request.id} id={request.id} className="min-w-0">
                    <RequestCard
                      request={request}
                      now={now}
                      viewer={viewer}
                      busy={action.isPending && action.variables?.id === request.id}
                      onAction={(name) => action.mutate({ id: request.id, action: name })}
                      onDialog={setDialog}
                    />
                  </ArrivalItem>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <RequestDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </ArrivalScope>
  );
}

interface OrderCardProps {
  request: ServiceRequest;
  now: number;
  viewer: Viewer;
  images: Map<string, DishImage>;
  step: OrderStep | null;
  busy: boolean;
  onStep: (step: OrderStep) => void;
  onAcknowledge: () => void;
  onDialog: (dialog: NonNullable<RequestDialog>) => void;
}

function OrderCard({ request, now, viewer, images, step, busy, onStep, onAcknowledge, onDialog }: OrderCardProps) {
  const urgency = urgencyOf(request, now);
  const caps = capabilitiesOf(request, viewer);
  const escalated = request.escalationStatus === 'escalated';
  const mine = request.assignee?.id === viewer.id;
  const column = columnOf(request) ?? 'todo';
  const toPay = column === 'collect' || column === 'unpaid';
  const currency = useCurrency();
  const StepIcon = step ? STEP_ICON[step.label] : null;
  const hasMenu = caps.cancel || caps.assign || caps.transfer || caps.release || caps.acknowledge;

  return (
    <article
      aria-label={`Table ${request.table.label}, commande, ${STATUS_PILL[column].toLowerCase()}${precisionLabel(request.note)}${zoneLabel(request.zone) ? `, ${zoneLabel(request.zone)}` : ''}`}
      className="flex flex-col overflow-hidden rounded-(--radius-card) bg-surface ring-1 ring-line transition-[transform,box-shadow] duration-(--duree-micro) ease-apple hover:-translate-y-0.5 hover:shadow-lg"
      data-testid={`order-${request.id}`}
      data-column={column}
    >
      {/* En-tête clair (R4) : table colorée par l'urgence, pastille d'état, heure, menu. */}
      <header className="flex items-start gap-2 bg-sunken/70 p-3">
        <span
          className={cn('relative grid size-12 shrink-0 place-items-center rounded-xl', URGENCY_TILE[urgency], escalated && 'animate-attention')}
          title={URGENCY_LABEL[urgency]}
        >
          <span className="tabular max-w-full truncate px-1 font-mono text-xl leading-none font-bold">{request.table.label}</span>
          {/* Spec 027, R2 : repère du client, posé sur le coin de la table. */}
          <RequestMarker request={request} className="absolute -right-1.5 -bottom-1.5 ring-2 ring-surface" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('inline-flex max-w-full items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', COLUMN_STYLE[column])}>{STATUS_PILL[column]}</span>
          {/* Spec 022, R4 : précision, à emporter, piment — visibles avant d'ouvrir. */}
          <PrecisionFlags notes={[request.note]} className="ml-1.5 align-middle" />
          {/* Spec 027, R8 : signalement de zone, à vérifier avant d'accepter. */}
          <ZoneFlag zone={request.zone} className="mt-1 flex w-fit" />
          <span className="mt-1 flex items-center gap-1 truncate text-xs text-ink-3">
            <span className="font-medium text-ink-2">{new Date(request.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
            <span aria-hidden>·</span>
            <span className={cn('tabular font-mono', urgency === 'late' && 'font-semibold text-late')} aria-label="Ancienneté">
              {formatClock(secondsSince(request.createdAt, now))}
            </span>
            {request.assignee && (
              <span className="truncate">
                <span aria-hidden> · </span>
                {mine ? 'Vous' : request.assignee.firstName}
              </span>
            )}
          </span>
        </span>
        {hasMenu && (
          <Menu.Root>
            <Menu.Trigger className="-m-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface hover:text-ink" aria-label="Autres actions">
              <MoreHorizontal className="size-5" aria-hidden />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content align="end" sideOffset={6} className="z-50 min-w-52 rounded-xl bg-surface p-1 shadow-pop ring-1 ring-line animate-rise">
                {caps.acknowledge && <Item onSelect={onAcknowledge}>Acquitter l’escalade</Item>}
                {caps.assign && <Item onSelect={() => onDialog({ kind: 'assign', request })}>{request.assignee ? 'Réaffecter…' : 'Affecter…'}</Item>}
                {caps.transfer && <Item onSelect={() => onDialog({ kind: 'transfer', request })}>Transférer…</Item>}
                {caps.release && <Item onSelect={() => onDialog({ kind: 'release', request })}>Remettre en attente…</Item>}
                {caps.cancel && (
                  <Item danger onSelect={() => onDialog({ kind: 'cancel', request })}>
                    Annuler la commande…
                  </Item>
                )}
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        )}
      </header>

      {/* Spec 022, R2 : les précisions en tête, avant les plats. */}
      <PrecisionBanner note={request.note} className="mx-3 mt-2" />

      {/* Une ligne par plat (R4) : image, nom, quantité à droite. */}
      <ul className="flex flex-1 flex-col px-3 py-1">
        {request.items.map((line, index) => {
          const image = line.menuItemId ? images.get(line.menuItemId) : undefined;
          return (
            <li key={`${line.menuItemId ?? ''}-${index}`} className="flex items-center gap-3 py-2">
              <CategoryImage icon={image?.icon ?? 'utensils'} imageId={image?.imageId ?? null} name="" className="size-11 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-base leading-tight font-medium text-ink">{line.name}</span>
                {/* Spec 032, CA-032-06 : les choix de la formule, sous son nom. */}
                {((line.choices?.length ?? 0) > 0 || (line.options?.length ?? 0) > 0) && (
                  <span className="mt-0.5 block text-sm leading-tight font-semibold text-brand-strong">
                    {[...(line.choices ?? []), ...(line.options ?? [])].map((part) => part.name).join(' · ')}
                  </span>
                )}
              </span>
              <span className="tabular shrink-0 rounded-md bg-surface px-2 py-1 text-base font-bold text-ink ring-1 ring-line">×{line.quantity}</span>
            </li>
          );
        })}
      </ul>

      {toPay && request.totalMinor !== null && (
        <p className="tabular px-3 pb-2 text-right text-2xl font-bold tracking-tight text-pay">{formatMoney(request.totalMinor, currency)}</p>
      )}

      <div className="flex gap-2 border-t border-line p-3">
        <button
          type="button"
          onClick={() => onDialog({ kind: 'detail', request })}
          className="grid size-14 shrink-0 place-items-center rounded-full bg-sunken text-ink-2 hover:bg-line/60"
          aria-label="Détail de la commande"
          title="Détail"
        >
          <Info className="size-5" aria-hidden />
        </button>
        {step?.gesture === 'slide' ? (
          // Spec 025, R3 à R6 : « prête » et « servie » se glissent.
          <SlideToConfirm
            className="min-w-0 flex-1"
            size="card"
            tone={slideTone(step.action)}
            label={step.label}
            ariaLabel={`${step.label}, table ${request.table.label}`}
            busy={busy}
            onConfirm={() => onStep(step)}
          />
        ) : step && StepIcon ? (
          <Button size="lg" loading={busy} onClick={() => onStep(step)} className="min-w-0 flex-1">
            <StepIcon className="size-5" aria-hidden />
            {step.label}
          </Button>
        ) : (
          <span className="inline-flex h-14 min-w-0 flex-1 items-center justify-center rounded-full px-3 text-center text-sm leading-tight text-ink-2 ring-1 ring-line ring-inset">
            {request.assignee ? `${request.assignee.firstName} s’en occupe` : 'En attente'}
          </span>
        )}
      </div>
    </article>
  );
}

function Item({ children, onSelect, danger }: { children: React.ReactNode; onSelect: () => void; danger?: boolean }) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className={cn('flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm outline-none pointer-fine:min-h-9 data-[highlighted]:bg-sunken', danger ? 'text-late' : 'text-ink')}
    >
      {children}
    </Menu.Item>
  );
}

/** Spec 007, R10 : commandes servies depuis minuit, la plus récente en premier, sans action. */
function ServedToday({
  now, images, filters, viewerId, onClear,
}: { now: number; images: Map<string, DishImage>; filters: OrderFilters; viewerId: string; onClear: () => void }) {
  const establishmentId = useEstablishmentId();
  const types = useRequestTypes();
  const orderTypeId = types.data?.find((type) => type.kind === 'order')?.id;
  const from = startOfToday(now);
  const served = useQuery({
    queryKey: estKey(establishmentId, 'requests', 'served', from, orderTypeId),
    queryFn: () => requestsApi.list(establishmentId, { scope: 'closed', status: 'resolved', requestTypeId: orderTypeId, from, pageSize: 100 }),
    enabled: Boolean(orderTypeId),
  });
  if (types.isPending || served.isPending) return <Spinner />;
  if (served.isLoadingError) return <ErrorState message={errorMessage(served.error)} onRetry={() => void served.refetch()} />;
  const items = filterOrders(served.data.items, filters, viewerId).sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''));
  if (items.length === 0 && hasFilters(filters)) return <NoMatch onClear={onClear} />;
  if (items.length === 0) {
    return (
      <div className="mt-5">
        <EmptyState icon={<ClipboardList className="size-6" aria-hidden />} title="Aucune commande servie aujourd’hui" />
      </div>
    );
  }
  return (
    <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((request) => (
        <li key={request.id} className="rounded-(--radius-card) bg-surface p-4 ring-1 ring-line">
          <div className="flex items-baseline justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="tabular font-mono text-2xl font-bold text-ink">{request.table.label}</span>
              <RequestMarker request={request} size="sm" />
            </span>
            <span className="text-sm text-ink-3">
              Servie à {request.resolvedAt ? new Date(request.resolvedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}
              {request.assignee && ` · ${request.assignee.firstName}`}
            </span>
          </div>
          {/* Spec 026, R2 : réglée ou encore à régler. */}
          <span className={cn('mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold', request.paidAt ? 'bg-done-soft text-done' : 'bg-ink text-white')}>
            {request.paidAt ? 'Réglée' : 'À régler'}
          </span>
          <ul className="mt-2 flex flex-col gap-1.5">
            {request.items.map((line, index) => {
              const image = line.menuItemId ? images.get(line.menuItemId) : undefined;
              return (
                <li key={`${line.menuItemId ?? ''}-${index}`} className="flex items-center gap-2 text-sm text-ink">
                  <CategoryImage icon={image?.icon ?? 'utensils'} imageId={image?.imageId ?? null} name="" className="size-7 shrink-0 rounded-md" />
                  <span className="tabular font-semibold">×{line.quantity}</span>
                  <span className="truncate">
                    {line.name}
                    {((line.choices?.length ?? 0) > 0 || (line.options?.length ?? 0) > 0) && (
                      <span className="text-ink-2"> ({[...(line.choices ?? []), ...(line.options ?? [])].map((part) => part.name).join(' · ')})</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

const WHO_LABELS: Record<WhoFilter, string> = { all: 'Tout le monde', mine: 'Mes commandes', nobody: 'Sans personne' };

/** Spec 007, R11 : recherche (table, plats, note) et filtres zone / qui. */
function OrderToolbar({
  filters, onChange, areas, statuses, className,
}: {
  filters: OrderFilters;
  onChange: (filters: OrderFilters) => void;
  areas: { id: string; name: string }[];
  /** Étapes proposées avec leur nombre ; null dans « Servies », où le filtre n'a pas de sens. */
  statuses: { value: OrderColumn; label: string; count: number }[] | null;
  className?: string;
}) {
  return (
    <section
      aria-label="Recherche et filtres"
      className={cn(
        'grid grid-cols-2 gap-3',
        statuses ? 'md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_12rem_12rem_12rem]' : 'md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_12rem]',
        className,
      )}
    >
      <label className={cn('relative col-span-2 xl:col-span-1', statuses && 'md:col-span-3')}>
        <span className="sr-only">Rechercher une commande</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search"
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
          placeholder="Table, plat ou note…"
          className="h-11 w-full rounded-(--radius-card) bg-surface pr-9 pl-9 text-sm text-ink ring-1 ring-line-strong outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-brand [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.query && (
          <button
            type="button"
            onClick={() => onChange({ ...filters, query: '' })}
            className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink"
            aria-label="Vider la recherche"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </label>
      {statuses && (
        <FilterSelect label="État" value={filters.status} onChange={(event) => onChange({ ...filters, status: event.target.value as OrderFilters['status'] })}>
          <option value="all">Tous les états</option>
          {statuses.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label} ({status.count})
            </option>
          ))}
        </FilterSelect>
      )}
      <FilterSelect label="Zone" value={filters.areaId} onChange={(event) => onChange({ ...filters, areaId: event.target.value })}>
        <option value="all">Toutes les zones</option>
        {areas.map((area) => (
          <option key={area.id} value={area.id}>
            {area.name}
          </option>
        ))}
      </FilterSelect>
      <FilterSelect label="Qui" value={filters.who} className={statuses ? 'col-span-2 md:col-span-1' : undefined} onChange={(event) => onChange({ ...filters, who: event.target.value as WhoFilter })}>
        {(Object.keys(WHO_LABELS) as WhoFilter[]).map((who) => (
          <option key={who} value={who}>
            {WHO_LABELS[who]}
          </option>
        ))}
      </FilterSelect>
    </section>
  );
}

function NoMatch({ onClear }: { onClear?: () => void }) {
  return (
    <div className="mt-5">
      <EmptyState
        icon={<Search className="size-6" aria-hidden />}
        title="Aucune commande trouvée"
        action={
          onClear && (
            <Button variant="secondary" onClick={onClear}>
              Effacer les filtres
            </Button>
          )
        }
      />
    </div>
  );
}

function ViewIcon({ active, onClick, label, icon: Icon }: { active: boolean; onClick: () => void; label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'relative z-10 grid size-11 place-items-center rounded-full transition-colors duration-(--duree-micro)',
        active ? 'text-ink' : 'text-ink-3 hover:text-ink',
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
