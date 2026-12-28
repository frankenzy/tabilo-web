"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Layers,
  Plus,
  Printer,
  Search,
  Utensils,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Button,
  EmptyState,
  ErrorState,
  FilterSelect,
  PageHeader,
} from "@/components/ui";
import {
  FloorDialogs,
  type FloorDialog,
} from "@/components/pages/floor/floor-dialogs";
import {
  RequestCard,
  type Viewer,
} from "@/components/pages/requests/request-card";
import {
  RequestDialogs,
  type RequestDialog,
} from "@/components/pages/requests/request-dialogs";
import { TableRequestsDialog } from "@/components/pages/requests/table-requests-dialog";
import { PrecisionFlags, precisionLabel } from "@/components/pages/requests/precisions";
import {
  useActiveRequests,
  useFloor,
  useRequestAction,
} from "@/components/pages/requests/use-requests";
import type { ServiceRequest, TableStatusView } from "@/contracts";
import {
  estKey,
  useEstablishmentId,
  useLiveRefetchInterval,
} from "@/hooks/use-establishment";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import { floorApi } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useAuthStore, useCan, useMembership } from "@/stores/auth.store";
import { formatMoney } from "@/utils/money";
import { formatClock, secondsSince } from "@/utils/time";
import {
  areasOf,
  filterTables,
  tableCounts,
  CARD_BADGE,
  CARD_PLATE,
  isServed,
  tableLook,
  TONE_CARD,
  type TableFilters,
} from "./tables-logic";
import { ButtonLink } from "@/components/ui/button-link";
import { Filters, SearchField } from "@/components/ui/filters";
import { MoreMenu } from "@/components/ui/more-menu";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";

/**
 * Spec 006, R7 : les demandes viennent de la même requête que le tableau de bord (temps réel + repli HTTP).
 * L'occupation n'a pas d'événement temps réel : on la relit au moins toutes les 10 secondes,
 * et aussitôt qu'une demande change (voir use-staff-realtime).
 */
const OCCUPANCY_REFRESH_MS = 10_000;

export function TablesPage() {
  const establishmentId = useEstablishmentId();
  const liveInterval = useLiveRefetchInterval();
  const now = useNow();
  const { data, isPending, isLoadingError, error, refetch } = useQuery({
    queryKey: estKey(establishmentId, "tables-overview"),
    queryFn: () => floorApi.tablesOverview(establishmentId),
    refetchInterval: Math.min(liveInterval, OCCUPANCY_REFRESH_MS),
  });
  const active = useActiveRequests();
  const byTable = useMemo(() => {
    const map = new Map<string, ServiceRequest[]>();
    (active.data?.items ?? []).forEach((r) =>
      map.set(r.table.id, [...(map.get(r.table.id) ?? []), r]),
    );
    return map;
  }, [active.data]);
  const me = useAuthStore((state) => state.me);
  const membership = useMembership();
  const viewer: Viewer = useMemo(
    () => ({
      id: me?.id ?? "",
      can: (permission) =>
        membership?.permissions.includes(permission) ?? false,
    }),
    [me, membership],
  );
  const action = useRequestAction();
  const [dialog, setDialog] = useState<RequestDialog>(null);
  const [tableId, setTableId] = useState<string | null>(null);
  // Spec 006, R12 : la configuration de la salle (ancienne page « Salle ») se fait ici.
  const [floorDialog, setFloorDialog] = useState<FloorDialog>(null);
  const floor = useFloor();
  const floorAreas = floor.data ?? [];
  const canManage = useCan("floor.manage");
  const canQr = useCan("qr.manage");
  const [filters, setFilters] = useState<TableFilters>({
    query: "",
    status: "all",
    areaId: "all",
  });
  const tables = useMemo(() => data?.tables ?? [], [data]);
  const visible = useMemo(
    () => filterTables(tables, filters),
    [tables, filters],
  );
  const areas = useMemo(() => areasOf(tables), [tables]);
  const counts = tableCounts(tables);
  const canPrint = canQr && tables.length > 0;
  const selected = tables.find((table) => table.id === tableId) ?? null;
  const openFloor = (next: FloorDialog) => {
    setTableId(null);
    setFloorDialog(next);
  };

  return (
    <>
      <PageHeader
        compact
        title="Tables"
        description="État de chaque table en temps réel : occupation, couverts et montant commandé."
        actions={
          <>
            {canManage && (
              <Button variant="secondary" className="max-sm:hidden" onClick={() => setFloorDialog({ kind: "zones" })}>
                <Layers className="size-4" aria-hidden />
                Zones
              </Button>
            )}
            {canPrint && (
              <ButtonLink href="/app/tables/qr" variant="secondary" className="max-sm:hidden">
                <Printer className="size-4" aria-hidden />
                Imprimer les QR codes
              </ButtonLink>
            )}
            {canManage && (
              <Button
                onClick={() => setFloorDialog({ kind: "table" })}
                disabled={floorAreas.length === 0}
                title={floorAreas.length === 0 ? "Créez d’abord une zone" : undefined}
              >
                <Plus className="size-4" aria-hidden />
                Nouvelle table
              </Button>
            )}
            {(canManage || canPrint) && (
              <MoreMenu
                label="Autres actions"
                className="sm:hidden"
                actions={[
                  ...(canManage ? [{ label: "Zones", icon: Layers, onSelect: () => setFloorDialog({ kind: "zones" }) }] : []),
                  ...(canPrint ? [{ label: "Imprimer les QR codes", icon: Printer, href: "/app/tables/qr" }] : []),
                ]}
              />
            )}
          </>
        }
      />

      {isPending ? (
        <SkeletonScreen className="flex flex-col gap-4">
          <Skeleton className="h-[5.25rem]" />
          <Skeleton className="h-11" />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        </SkeletonScreen>
      ) : isLoadingError ? (
        <ErrorState
          message={errorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[1fr_1fr_auto] divide-x divide-line rounded-(--radius-card) bg-surface py-3 ring-1 ring-line sm:grid-cols-3 sm:py-4">
            <Counter label="Occupées" value={counts.occupied} total={counts.total} />
            <Counter label="Libres" value={counts.free} />
            <Counter label="Commandes du jour" value={data.ordersToday} testId="orders-today" />
          </dl>

          <section aria-label="Recherche et filtres" className="flex gap-2 sm:grid sm:grid-cols-[minmax(0,1fr)_12rem_12rem] sm:gap-3">
            <SearchField
              label="Rechercher une table"
              placeholder="Rechercher une table…"
              value={filters.query}
              onChange={(query) => setFilters((f) => ({ ...f, query }))}
              className="flex-1"
            />
            <Filters active={Number(filters.status !== "all") + Number(filters.areaId !== "all")}>
              <FilterSelect
                label="État"
                value={filters.status}
                onChange={(event) => setFilters((f) => ({ ...f, status: event.target.value as TableFilters["status"] }))}
              >
                <option value="all">Tous les états</option>
                <option value="occupied">Occupées</option>
                <option value="free">Libres</option>
              </FilterSelect>
              <FilterSelect label="Zone" value={filters.areaId} onChange={(event) => setFilters((f) => ({ ...f, areaId: event.target.value }))}>
                <option value="all">Toutes les zones</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </FilterSelect>
            </Filters>
          </section>

          {tables.length === 0 ? (
            <EmptyState
              icon={<Utensils className="size-6" aria-hidden />}
              title={
                floorAreas.length === 0
                  ? "Commencez par créer une zone"
                  : "Aucune table"
              }
              description={
                floorAreas.length === 0
                  ? "Une zone regroupe des tables : salle, terrasse, étage… Chaque table reçoit ensuite son QR code."
                  : "Ajoutez vos tables : chacune reçoit son QR code à poser dessus."
              }
              action={
                canManage &&
                (floorAreas.length === 0 ? (
                  <Button onClick={() => setFloorDialog({ kind: "area" })}>
                    Créer une zone
                  </Button>
                ) : (
                  <Button onClick={() => setFloorDialog({ kind: "table" })}>
                    Créer une table
                  </Button>
                ))
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<Search className="size-6" aria-hidden />}
              title="Aucune table trouvée"
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {visible.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  requests={byTable.get(table.id) ?? []}
                  now={now}
                  currency={data.currency}
                  onOpen={() => setTableId(table.id)}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {selected && data && (
        <TableRequestsDialog
          table={selected}
          areaName={selected.areaName}
          status={selected.status}
          requests={byTable.get(selected.id) ?? []}
          canClose={viewer.can("sessions.manage")}
          canSettle={viewer.can("requests.handle")}
          onClose={() => setTableId(null)}
          onQr={canQr ? () => openFloor({ kind: "qr", table: selected }) : undefined}
          onEdit={canManage ? () => openFloor({ kind: "table", table: selected }) : undefined}
          onDelete={canManage ? () => openFloor({ kind: "archive-table", table: selected }) : undefined}
        >
          {(request) => (
            <RequestCard
              request={request}
              now={now}
              viewer={viewer}
              busy={action.isPending && action.variables?.id === request.id}
              onAction={(name) =>
                action.mutate({ id: request.id, action: name })
              }
              onDialog={setDialog}
              inTableWindow
            />
          )}
        </TableRequestsDialog>
      )}
      <RequestDialogs dialog={dialog} onClose={() => setDialog(null)} />
      <FloorDialogs
        dialog={floorDialog}
        areas={floorAreas}
        onChange={setFloorDialog}
        onClose={() => setFloorDialog(null)}
      />
    </>
  );
}

function Counter({ label, value, total, testId }: { label: string; value: number; total?: number; testId?: string }) {
  return (
    <div className="min-w-0 px-3 sm:px-5">
      <dt className="text-xs font-medium whitespace-nowrap text-ink-2 sm:text-sm">{label}</dt>
      <dd className="tabular mt-1 text-2xl leading-none font-semibold tracking-tight text-ink sm:text-3xl" data-testid={testId}>
        <span key={value} className="inline-block animate-number-in">
          {value}
        </span>
        {total !== undefined && <span className="text-base font-medium text-ink-3"> / {total}</span>}
      </dd>
    </div>
  );
}

function TableCard({
  table,
  requests,
  now,
  currency,
  onOpen,
}: {
  table: TableStatusView;
  requests: ServiceRequest[];
  now: number;
  currency: string;
  onOpen: () => void;
}) {
  const look = tableLook(table.status, requests, now, isServed(table, requests.length), (table.unpaidMinor ?? 0) > 0);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex h-full w-full flex-col justify-between gap-3 rounded-(--radius-card) p-3 text-left sm:gap-6 sm:p-4 transition-[transform,box-shadow,background-color] duration-(--duree-micro) ease-apple hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98]",
          // Spec 023, R1 : toute la carte prend la couleur de l'état.
          TONE_CARD[look.tone],
          look.escalated && "animate-attention",
        )}
        data-testid={`table-${table.label}`}
        data-tone={look.tone}
        aria-label={`Table ${table.label}, ${look.label.toLowerCase()}${requests.length ? `, ${requests.length} demande${requests.length > 1 ? "s" : ""} en cours` : ""}${precisionLabel(requests.map((request) => request.note).filter(Boolean).join(" · ") || null)}`}
      >
        <div className="flex items-start justify-between gap-2 max-sm:flex-col">
          <span className="flex items-center gap-2">
            <TableDrawing label={table.label} plate={CARD_PLATE[look.tone]} />
            {/* Spec 022, R5 : une demande en cours porte une précision (à emporter, piment). */}
            <PrecisionFlags notes={requests.map((request) => request.note)} />
          </span>
          <span
            className={cn(
              "flex shrink-0 flex-col items-start rounded-2xl px-3 py-1 text-sm font-semibold whitespace-nowrap sm:items-end",
              CARD_BADGE[look.tone],
            )}
          >
            {look.label}
            {look.oldestCreatedAt && (
              <span className="tabular font-mono text-xs opacity-80">
                {formatClock(secondsSince(look.oldestCreatedAt, now))}
              </span>
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          <span className="opacity-75">
            {table.seats} couvert{table.seats > 1 ? "s" : ""}
          </span>
          {/* Spec 023, R4 : le montant prend la couleur du texte de la carte (lisible sur tous les fonds). */}
          <span
            className={cn(
              "tabular font-semibold",
              table.amountMinor === null && "opacity-50",
            )}
            data-testid="table-amount"
          >
            {table.amountMinor === null
              ? "—"
              : formatMoney(table.amountMinor, currency)}
          </span>
        </div>
      </button>
    </li>
  );
}

/** Dessin de la table vue de dessus : plateau avec son nom, une chaise par couvert (spec 006, R3). */
function TableDrawing({ label, plate }: { label: string; plate: string }) {
  return (
    <div
      className={cn(
        "flex h-10 min-w-10 items-center justify-center rounded-md px-2 font-mono text-sm font-semibold",
        plate,
      )}
      aria-hidden
    >
      <span className="max-w-24 truncate">{label}</span>
    </div>
  );
}
