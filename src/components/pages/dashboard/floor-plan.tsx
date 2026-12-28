import { Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { PrecisionFlags, precisionLabel } from '@/components/pages/requests/precisions';
import { TableRequestsDialog } from '@/components/pages/requests/table-requests-dialog';
import type { Viewer } from '@/components/pages/requests/request-card';
import { isServed, tableLook, TONE_CARD, TONE_LEGEND } from '@/components/pages/tables/tables-logic';
import { Card, EmptyState, FilterSelect } from '@/components/ui';
import { requestIcon } from '@/constants/requests';
import type { Area, ServiceRequest, Table, TableStatusView } from '@/contracts';
import { cn } from '@/lib/utils';
import { formatClock, secondsSince } from '@/utils/time';

export function FloorPlan({ areas, overview, requests, now, viewer, card }: {
  areas: Area[];
  overview: TableStatusView[];
  requests: ServiceRequest[];
  now: number;
  viewer: Viewer;
  card: (request: ServiceRequest, inTableWindow: boolean) => ReactNode;
}) {
  const [areaId, setAreaId] = useState('all');
  const [tableId, setTableId] = useState<string | null>(null);
  const tables = areas.filter((area) => areaId === 'all' || area.id === areaId).flatMap((area) => area.tables);
  const requestsOf = (id: string) => requests.filter((request) => request.table.id === id);
  const selectedArea = areas.find((area) => area.tables.some((table) => table.id === tableId));
  const selected = selectedArea?.tables.find((table) => table.id === tableId);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Plan de salle</h2>
        {areas.length > 1 && (
          <FilterSelect label="Zone" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
            <option value="all">Toutes les zones</option>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </FilterSelect>
        )}
      </div>
      <div className="mt-2">
        <Legend />
      </div>
      {areas.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="Aucune table configurée"
            description="Créez vos zones et vos tables pour générer les QR codes."
            action={
              <Link href="/app/tables" className="text-sm font-medium text-ink underline underline-offset-4">
                Configurer la salle
              </Link>
            }
          />
        </div>
      ) : tables.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">Aucune table dans cette zone.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 xl:grid-cols-10">
          {tables.map((table) => (
            <li key={table.id}>
              <TableTile
                table={table}
                overview={overview.find((view) => view.id === table.id)}
                requests={requestsOf(table.id)}
                now={now}
                onOpen={() => setTableId(table.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <TableRequestsDialog
          table={selected}
          areaName={selectedArea?.name}
          status={selected.openSessions > 0 || requestsOf(selected.id).length > 0 ? 'occupied' : 'free'}
          requests={requestsOf(selected.id)}
          canClose={viewer.can('sessions.manage')}
          canSettle={viewer.can('requests.handle')}
          onClose={() => setTableId(null)}
        >
          {(request) => card(request, true)}
        </TableRequestsDialog>
      )}
    </Card>
  );
}

/** Spec 023, R5 et R6 : même légende que la vue « Tables ». */
function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2" aria-label="Légende">
      {TONE_LEGEND.map((item) => (
        <li key={item.tone} className="flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-sm', item.swatch)} aria-hidden />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function TableTile({
  table,
  overview,
  requests,
  now,
  onOpen,
}: {
  table: Table;
  /** Absent pour une table créée depuis la dernière lecture : l'occupation se lit alors aux téléphones connectés. */
  overview?: TableStatusView;
  requests: ServiceRequest[];
  now: number;
  onOpen: () => void;
}) {
  const status = overview?.status ?? (table.openSessions > 0 || requests.length > 0 ? 'occupied' : 'free');
  const look = tableLook(status, requests, now, overview ? isServed(overview, requests.length) : false, (overview?.unpaidMinor ?? 0) > 0);
  const oldest = requests.reduce<ServiceRequest | null>((min, r) => (!min || r.createdAt < min.createdAt ? r : min), null);
  const escalated = look.escalated;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-tone={look.tone}
      aria-label={`Table ${table.label}, ${look.label.toLowerCase()}, ${requests.length} demande${requests.length > 1 ? 's' : ''} en cours${precisionLabel(requests.map((request) => request.note).filter(Boolean).join(' · ') || null)}`}
      className={cn(
        'relative flex aspect-square w-full flex-col items-center justify-center rounded-lg p-0.5 text-center transition-transform duration-(--duree-micro) ease-apple hover:scale-[1.04] active:scale-95',
        // Spec 023, R6 : mêmes fonds que les cartes de la vue « Tables ».
        TONE_CARD[look.tone],
        escalated && 'animate-attention',
      )}
    >
      {/* Spec 022, R5 : une demande en cours porte une précision (à emporter, piment). */}
      <PrecisionFlags notes={requests.map((request) => request.note)} size="sm" className="absolute -top-1.5 -right-1.5 drop-shadow-sm" />
      <span className="tabular max-w-full truncate font-mono text-base leading-none font-semibold">{table.label}</span>
      {oldest ? (
        <>
          <span className="mt-1 flex gap-0.5" aria-hidden>
            {requests.slice(0, 3).map((request) => {
              const Icon = requestIcon(request.type.icon);
              return <Icon key={request.id} className="size-3" />;
            })}
          </span>
          <span className="tabular mt-0.5 font-mono text-xs tracking-tighter leading-none opacity-80">{formatClock(secondsSince(oldest.createdAt, now))}</span>
        </>
      ) : (
        table.openSessions > 0 && <Smartphone className="mt-1 size-3 opacity-60" aria-label="Client connecté" />
      )}
    </button>
  );
}
