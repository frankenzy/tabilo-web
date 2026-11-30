'use client';

import { useQuery } from '@tanstack/react-query';
import type { OrderReceipt } from '@/contracts';
import { guestApi } from '@/services/api/guest';

/** Spec 049, R10 : le reçu reste ouvert au client 60 minutes après le règlement. */
export const GUEST_RECEIPT_MS = 60 * 60_000;

export const guestReceiptsKey = (token: string) => ['guest', token, 'receipts'];

/** Reçus encore ouverts, le plus récent en premier (spec 048). Le serveur filtre déjà ; on retire ceux expirés depuis. */
export function openReceipts(receipts: OrderReceipt[], now: number): OrderReceipt[] {
  return receipts
    .filter((receipt) => new Date(receipt.createdAt).getTime() + GUEST_RECEIPT_MS > now)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Le reçu qui couvre une commande, s'il est encore ouvert. */
export function receiptForOrder(receipts: OrderReceipt[], requestId: string): OrderReceipt | null {
  return receipts.find((receipt) => receipt.requestIds?.includes(requestId)) ?? null;
}

/**
 * Spec 049, R5 : les reçus de la session. `paidCount` (commandes réglées) relance la lecture à chaque
 * règlement ; l'événement « receipt.created » l'invalide aussi (use-guest-requests).
 */
export function useGuestReceipts(token: string | null, paidCount = 0) {
  const query = useQuery({
    queryKey: [...guestReceiptsKey(token ?? ''), paidCount],
    queryFn: () => guestApi.receipts(token!),
    enabled: !!token,
    refetchInterval: 60_000,
    retry: 1,
  });
  return { ...query, receipts: openReceipts(query.data ?? [], Date.now()) };
}
