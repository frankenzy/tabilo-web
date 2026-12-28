'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { countToTake, isUnpaid } from '@/components/pages/orders/orders-logic';
import type { ServiceRequest } from '@/contracts';
import { estKey, useEstablishmentId, useLiveRefetchInterval } from '@/hooks/use-establishment';
import { establishmentApi, floorApi, requestsApi, requestTypesApi, staffApi, type RequestAction } from '@/services/api';
import { errorMessage } from '@/services/http';
import { showReceipts } from '@/stores/receipt.store';
import { toast } from '@/stores/toast.store';

/** Demandes actives de l'établissement : source commune du tableau de service et du tableau de bord. */
export function useActiveRequests() {
  const establishmentId = useEstablishmentId();
  const refetchInterval = useLiveRefetchInterval();
  return useQuery({
    queryKey: estKey(establishmentId, 'requests', 'active'),
    queryFn: () => requestsApi.list(establishmentId, { scope: 'active', pageSize: 100 }),
    refetchInterval,
  });
}

/** Spec 062, R12 : ce que personne n'a pris, pour la navigation. */
export function useCountToTake(): number {
  return countToTake(useActiveRequests().data?.items ?? []);
}

/** Spec 026 : commandes servies et non réglées, la plus ancienne en premier. Invalidées avec les autres demandes. */
export function useUnpaidOrders(enabled = true) {
  const establishmentId = useEstablishmentId();
  const refetchInterval = useLiveRefetchInterval();
  return useQuery({
    queryKey: estKey(establishmentId, 'requests', 'unpaid'),
    queryFn: () => requestsApi.list(establishmentId, { scope: 'unpaid', pageSize: 100 }),
    refetchInterval,
    enabled,
  });
}

/** Réglage « Cuisine séparée » (spec 007, R6) : décide si une commande passe par « Prête » (spec 025, R4). */
export function useSeparateKitchen(): boolean {
  const establishmentId = useEstablishmentId();
  const establishment = useQuery({ queryKey: estKey(establishmentId, 'establishment'), queryFn: () => establishmentApi.get(establishmentId) });
  return establishment.data?.separateKitchen ?? false;
}

export function useFloor() {
  const establishmentId = useEstablishmentId();
  return useQuery({ queryKey: estKey(establishmentId, 'floor'), queryFn: () => floorApi.overview(establishmentId) });
}

export function useRequestTypes() {
  const establishmentId = useEstablishmentId();
  return useQuery({ queryKey: estKey(establishmentId, 'request-types'), queryFn: () => requestTypesApi.list(establishmentId) });
}

export function useStaff(enabled = true) {
  const establishmentId = useEstablishmentId();
  return useQuery({ queryKey: estKey(establishmentId, 'staff'), queryFn: () => staffApi.list(establishmentId), enabled });
}

/** Spec 062, R13 : un message seulement quand la carte quitte l'écran ; sinon le changement se voit. */
export function leavingMessage(request: ServiceRequest, action: RequestAction): string | null {
  const table = `Table ${request.table.label}`;
  if (action === 'settle') return `${table} réglée`;
  if (action === 'settle-bill') return `${table} · client réglé`;
  if (action === 'cancel') return `${table} · ${request.type.label} : annulée`;
  if (action !== 'resolve') return null;
  if (request.type.kind !== 'order') return `${table} · ${request.type.label} : fait`;
  return isUnpaid(request) ? null : `${table} servie`;
}

/**
 * L'interface n'anticipe jamais le résultat : la liste n'est mise à jour
 * qu'avec la réponse du serveur. En cas de refus (quelqu'un a été plus rapide), on recharge.
 */
export function useRequestAction() {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  /** La promesse rendue garde le bouton occupé jusqu'à l'arrivée de la liste à jour. */
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'live') });
    void queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'tables-overview') });
    void queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'today') });
    // Spec 026 : la fiche de table suit les règlements.
    void queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'table-occupation') });
    return queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'requests') });
  };
  return useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: RequestAction; body?: object }) =>
      requestsApi.act(establishmentId, id, action, body),
    onSuccess: (result, { action }) => {
      const message = leavingMessage(result, action);
      if (message) toast.success(message);
      // Spec 049, R6 : le reçu du règlement s'ouvre aussitôt.
      showReceipts(result.receipts);
      return refresh();
    },
    onError: (error) => {
      toast.error('Action impossible', errorMessage(error), true);
      return refresh();
    },
  });
}
