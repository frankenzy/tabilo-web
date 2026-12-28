'use client';

import * as Menu from '@radix-ui/react-dropdown-menu';
import { AlertTriangle, MoreHorizontal, UserRound } from 'lucide-react';
import { Button } from '@/components/ui';
import { requestIcon, STATUS_LABELS } from '@/constants/requests';
import type { ServiceRequest } from '@/contracts';
import { cn } from '@/lib/utils';
import type { RequestAction } from '@/services/api';
import { useCurrency } from '@/hooks/use-currency';
import { formatMoney } from '@/utils/money';
import { formatClock, secondsSince } from '@/utils/time';
import { URGENCY_TILE, urgencyOf } from '@/utils/urgency';
import { SlideToConfirm } from '@/components/ui/slide-to-confirm';
import { isUnpaid, slideTone } from '@/components/pages/orders/orders-logic';
import { capabilitiesOf, type Viewer } from './capabilities';
import { RequestMarker, ZoneFlag, zoneLabel } from './client-tags';
import { OrderLines } from './order-lines';
import { PrecisionBanner, PrecisionFlags, precisionLabel } from './precisions';
import type { RequestDialog } from './request-dialogs';
import { useSeparateKitchen } from './use-requests';

export { capabilitiesOf, type Viewer };

interface RequestCardProps {
  request: ServiceRequest;
  now: number;
  viewer: Viewer;
  busy: boolean;
  onAction: (action: RequestAction) => void;
  onDialog: (dialog: NonNullable<RequestDialog>) => void;
  inTableWindow?: boolean;
}

export function RequestCard({ request, now, viewer, busy, onAction, onDialog, inTableWindow = false }: RequestCardProps) {
  const urgency = urgencyOf(request, now);
  const separateKitchen = useSeparateKitchen();
  const caps = capabilitiesOf(request, viewer, separateKitchen);
  const Icon = requestIcon(request.type.icon);
  const escalated = request.escalationStatus === 'escalated';
  const mine = request.assignee?.id === viewer.id;
  const hasMenu = caps.assign || caps.transfer || caps.release || caps.cancel || caps.acknowledge;
  const currency = useCurrency();
  // Spec 028, R5 : « Demande d'addition », montant dû du client en direct.
  const bill = request.type.kind === 'bill' ? (request.bill ?? { dueMinor: 0, pendingOrders: 0 }) : null;
  const title = bill ? 'Demande d’addition' : request.type.label;
  const hasMarker = request.marker !== null && request.marker !== undefined;
  const age = (
    <span className="tabular font-mono text-xs" aria-label="Ancienneté">
      {formatClock(secondsSince(request.createdAt, now))}
    </span>
  );

  return (
    <article
      aria-label={`Table ${request.table.label}, ${title}${bill ? `, ${formatMoney(bill.dueMinor, currency)}` : `, ${STATUS_LABELS[request.status]}`}${inTableWindow && urgency === 'late' ? ', en retard' : ''}${precisionLabel(request.note)}${zoneLabel(request.zone) ? `, ${zoneLabel(request.zone)}` : ''}`}
      className={cn('flex gap-3 rounded-(--radius-card) bg-surface p-3 ring-1', bill ? 'ring-2 ring-pay/40' : 'ring-line')}
    >
      {inTableWindow ? (
        // Spec 020, R3 révisée : l'en-tête dit déjà la table ; la carte dit qui demande et depuis quand.
        <div className="flex w-14 shrink-0 flex-col items-center gap-1.5">
          {hasMarker ? (
            <RequestMarker request={request} size="lg" />
          ) : (
            <span className="grid size-14 place-items-center rounded-full bg-sunken text-ink-2" aria-hidden>
              <Icon className="size-6" />
            </span>
          )}
          <span className={cn('rounded-full px-2 py-0.5', URGENCY_TILE[urgency], escalated && 'animate-attention')}>{age}</span>
        </div>
      ) : (
        <div
          className={cn(
            'flex w-[72px] shrink-0 flex-col items-center justify-center rounded-xl px-1 py-2 text-center',
            URGENCY_TILE[urgency],
            escalated && 'animate-attention',
          )}
        >
          <span className="tabular max-w-full truncate font-mono text-2xl leading-none font-semibold">{request.table.label}</span>
          {/* Spec 027, R2 : le repère du client, le même que sur son téléphone. */}
          <RequestMarker request={request} size="sm" className="mt-1.5 ring-2 ring-white/70" />
          <span className="mt-1.5 opacity-80">{age}</span>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-base font-semibold text-ink">
              {!(inTableWindow && !hasMarker) && <Icon className="size-4 shrink-0" aria-hidden />}
              <span className="truncate">
                {title}
                {request.quantity !== null && <span className="tabular"> × {request.quantity}</span>}
              </span>
              {/* Spec 022, R4 : repérable sans ouvrir. */}
              <PrecisionFlags notes={[request.note]} />
            </h3>
            {inTableWindow ? (
              request.priority === 'high' && <p className="mt-0.5 text-sm font-medium text-brand-strong">Prioritaire</p>
            ) : (
              <p className="mt-0.5 truncate text-sm text-ink-2">
                {request.area.name}
                {urgency === 'late' && <span className="font-medium text-late"> · En retard</span>}
                {request.priority === 'high' && <span className="font-medium text-brand-strong"> · Prioritaire</span>}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDialog({ kind: 'detail', request })}
            className="-m-2 min-h-11 shrink-0 rounded-lg px-3 text-sm text-ink-2 hover:bg-sunken hover:text-ink"
          >
            Détail
          </button>
        </div>

        {/* Spec 022, R2 : les précisions avant les plats. */}
        <PrecisionBanner note={request.note} className="mt-2" />
        {request.type.kind === 'order' && <OrderLines items={request.items} totalMinor={request.totalMinor} compact />}
        {bill && (
          <div className="mt-2 flex items-baseline justify-between gap-2 rounded-xl bg-pay-soft px-3 py-2">
            <span className="text-sm font-medium text-pay">À régler</span>
            <span className="tabular text-xl font-bold tracking-tight text-pay">{formatMoney(bill.dueMinor, currency)}</span>
          </div>
        )}
        {bill && bill.pendingOrders > 0 && (
          <p className="mt-1 text-xs text-ink-3">
            {bill.pendingOrders} commande{bill.pendingOrders > 1 ? 's' : ''} en cours, pas encore comptée{bill.pendingOrders > 1 ? 's' : ''}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          {/* Spec 027, R8 : commande hors de l'établissement, à vérifier. */}
          <ZoneFlag zone={request.zone} />
          {escalated && (
            <span className="inline-flex items-center gap-1 font-medium text-late">
              <AlertTriangle className="size-3.5" aria-hidden />
              Escaladée
            </span>
          )}
          {bill ? null : request.assignee ? (
            <span className="inline-flex items-center gap-1">
              <UserRound className="size-3.5" aria-hidden />
              {mine ? 'Vous' : request.assignee.firstName} · {isUnpaid(request) ? 'servie, à régler' : STATUS_LABELS[request.status].toLowerCase()}
            </span>
          ) : (
            <span>Personne ne s’en occupe encore</span>
          )}
        </div>

        {(caps.primary || hasMenu) && (
          <div className="mt-3 flex items-center justify-between gap-2">
            {caps.primary?.gesture === 'slide' ? (
              // Spec 025, R3 à R6 : prête ou servie se glisse, un toucher ne suffit pas.
              <SlideToConfirm
                className="min-w-0 flex-1 sm:max-w-xs"
                size="card"
                tone={caps.primary.tone === 'ink' ? 'ink' : slideTone(caps.primary.action)}
                label={bill ? `${caps.primary.label} · ${formatMoney(bill.dueMinor, currency)}` : caps.primary.label}
                ariaLabel={`${caps.primary.label}${bill ? `, ${formatMoney(bill.dueMinor, currency)}` : ''}, table ${request.table.label}`}
                busy={busy}
                onConfirm={() => onAction(caps.primary!.action)}
              />
            ) : (
              caps.primary && (
                <Button size="lg" className="flex-1 sm:flex-none sm:min-w-36" loading={busy} onClick={() => onAction(caps.primary!.action)}>
                  {caps.primary.label}
                </Button>
              )
            )}
            {hasMenu && (
              <Menu.Root>
                <Menu.Trigger asChild>
                  <Button variant="secondary" size="lg" className={cn('px-4', !caps.primary && 'flex-1 sm:flex-none')} aria-label="Autres actions">
                    <MoreHorizontal className="size-4" aria-hidden />
                    {!caps.primary && 'Actions'}
                  </Button>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content align="end" sideOffset={6} className="z-50 min-w-52 rounded-xl bg-surface p-1 shadow-pop ring-1 ring-line animate-rise">
                    {caps.acknowledge && <Item onSelect={() => onAction('acknowledge-escalation')}>Acquitter l’escalade</Item>}
                    {caps.assign && (
                      <Item onSelect={() => onDialog({ kind: 'assign', request })}>{request.assignee ? 'Réaffecter…' : 'Affecter…'}</Item>
                    )}
                    {caps.transfer && <Item onSelect={() => onDialog({ kind: 'transfer', request })}>Transférer…</Item>}
                    {caps.release && <Item onSelect={() => onDialog({ kind: 'release', request })}>Remettre en attente…</Item>}
                    {caps.cancel && (
                      <Item danger onSelect={() => onDialog({ kind: 'cancel', request })}>
                        Annuler la demande…
                      </Item>
                    )}
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function Item({ children, onSelect, danger }: { children: React.ReactNode; onSelect: () => void; danger?: boolean }) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className={cn(
        'flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-sunken pointer-fine:min-h-9',
        danger ? 'text-late' : 'text-ink',
      )}
    >
      {children}
    </Menu.Item>
  );
}
