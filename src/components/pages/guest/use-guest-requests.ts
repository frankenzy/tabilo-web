'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { guestRequestSchema, type GuestRequest } from '@/contracts';
import { upsert } from './upsert';

export { upsert };
import { guestApi } from '@/services/api/guest';
import { HttpError, REALTIME_URL } from '@/services/http';

export const guestRequestsKey = (token: string) => ['guest', token, 'requests'];

const REALTIME_GRACE_MS = 3_000;

/**
 * Le temps réel accélère l'affichage ; la vérité vient toujours du serveur :
 * resynchronisation HTTP à chaque (re)connexion, puis interrogation régulière
 * (toutes les 5 s si le temps réel est coupé).
 */
export function useGuestRequests(token: string, onSessionClosed: () => void, onSettled: () => void = onSessionClosed) {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);
  const [realtimeMissing, setRealtimeMissing] = useState(false);

  const query = useQuery({
    queryKey: guestRequestsKey(token),
    queryFn: () => guestApi.requests(token),
    refetchInterval: live ? 30_000 : 5_000,
  });

  const unauthorized = query.error instanceof HttpError && query.error.status === 401;
  // Spec 027, R4 : une session réglée affiche « Réglé · Merci », pas « Session terminée ».
  const settled = unauthorized && query.error instanceof HttpError && query.error.code === 'TABLE_SESSION_SETTLED';
  useEffect(() => {
    if (settled) onSettled();
    else if (unauthorized) onSessionClosed();
  }, [unauthorized, settled, onSessionClosed, onSettled]);

  useEffect(() => {
    const seen = new Set<string>();
    const socket = io(REALTIME_URL, { transports: ['websocket', 'polling'], auth: { sessionToken: token }, reconnectionDelayMax: 10_000 });
    socket.on('connect', () => {
      setLive(true);
      void queryClient.invalidateQueries({ queryKey: guestRequestsKey(token) });
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.on('session.closed', onSessionClosed);
    socket.on('session.settled', onSettled);
    // Spec 049, R5 : un règlement partiel a créé un reçu ; « Ma note » le relit.
    socket.on('receipt.created', () => void queryClient.invalidateQueries({ queryKey: ['guest', token, 'receipts'] }));
    socket.on('request.changed', (event: { eventId: string; request: unknown }) => {
      if (seen.has(event.eventId)) return;
      seen.add(event.eventId);
      const parsed = guestRequestSchema.safeParse(event.request);
      if (!parsed.success) return void queryClient.invalidateQueries({ queryKey: guestRequestsKey(token) });
      queryClient.setQueryData<GuestRequest[]>(guestRequestsKey(token), (current = []) => upsert(current, parsed.data));
    });
    return () => {
      socket.close();
    };
  }, [token, queryClient, onSessionClosed, onSettled]);

  useEffect(() => {
    if (live) return;
    const timer = window.setTimeout(() => setRealtimeMissing(true), REALTIME_GRACE_MS);
    return () => {
      window.clearTimeout(timer);
      setRealtimeMissing(false);
    };
  }, [live]);

  return { ...query, realtimeMissing };
}
