'use client';

import { useQuery } from '@tanstack/react-query';
import { Clock3, Loader2, ReceiptText } from 'lucide-react';
import { guestApi } from '@/services/api/guest';
import { HttpError } from '@/services/http';
import { OrderReceiptView } from './order-receipt-view';

/**
 * Spec 049, R10 : le lien public d'un reçu. Expiré (60 minutes) : « Ce reçu n'est plus disponible » ;
 * modifié ou inconnu : « Reçu introuvable ». Le partage réutilise le même lien.
 */
export function PublicReceiptPage({ token }: { token: string }) {
  const query = useQuery({
    queryKey: ['public-receipt', token],
    queryFn: () => guestApi.publicReceipt(token),
    retry: (count, error) => !(error instanceof HttpError && (error.status === 404 || error.status === 410)) && count < 2,
  });

  if (query.isPending) {
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <Loader2 className="size-6 animate-spin text-ink-3" aria-label="Chargement du reçu" />
      </main>
    );
  }
  if (query.isError) {
    const expired = query.error instanceof HttpError && query.error.status === 410;
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-sunken text-ink-3" aria-hidden>
          {expired ? <Clock3 className="size-10" /> : <ReceiptText className="size-10" />}
        </span>
        <h1 className="text-lg font-semibold text-ink">{expired ? "Ce reçu n'est plus disponible." : 'Reçu introuvable'}</h1>
        <p className="max-w-xs text-sm text-ink-2">{expired ? "Demandez-le à l'établissement." : 'Vérifiez le lien reçu, ou demandez le reçu à l’établissement.'}</p>
      </main>
    );
  }
  return (
    <main className="min-h-dvh px-4 py-6">
      <OrderReceiptView receipt={query.data} link={async () => ({ token })} />
    </main>
  );
}
