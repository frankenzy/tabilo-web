'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { eventBanner } from '@/components/pages/event-pass/event-pass-logic';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import { eventPassApi } from '@/services/api';
import { useCan } from '@/stores/auth.store';

const TONES = { info: 'bg-progress-soft text-progress', warn: 'bg-wait text-wait-ink', danger: 'bg-late text-white' };
const PAGE = '/app/evenement';

/** Spec 069 : où en est le pass, sur toutes les pages, pour toute l'équipe. */
export function EventBanner() {
  const establishmentId = useEstablishmentId();
  const canManage = useCan('establishment.update');
  const pathname = usePathname();
  const now = useNow(30_000);
  const { data } = useQuery({ queryKey: estKey(establishmentId, 'event-status'), queryFn: () => eventPassApi.status(establishmentId), refetchInterval: 60_000 });
  if (!data?.phase) return null;
  const banner = eventBanner(data.phase, data.pass, now);
  return (
    <div role="status" className={cn('no-print mx-3 mt-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-xs sm:px-4 sm:text-sm lg:mx-8', TONES[banner.tone])}>
      <CalendarClock className="size-4 shrink-0" aria-hidden />
      <p>
        <span className="font-semibold">{banner.text}</span>{' '}
        {canManage && pathname !== PAGE && (
          <Link href={PAGE} className="whitespace-nowrap underline underline-offset-4">
            {data.phase === 'paused' ? 'Reprendre un pass' : 'Voir le pass'}
          </Link>
        )}
      </p>
    </div>
  );
}
