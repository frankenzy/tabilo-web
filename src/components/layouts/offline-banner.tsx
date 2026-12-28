'use client';

import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRealtimeStore } from '@/stores/realtime.store';

const GRACE_MS = 3000;

/** Spec 062, R14. */
export function OfflineBanner() {
  const offline = useRealtimeStore((state) => state.status === 'offline');
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!offline) return setShown(false);
    const timer = setTimeout(() => setShown(true), GRACE_MS);
    return () => clearTimeout(timer);
  }, [offline]);
  if (!shown) return null;
  return (
    <div data-offline role="alert" className="no-print sticky top-16 z-30 mx-3 mt-3 flex min-h-11 items-center gap-2 rounded-2xl bg-ink px-4 py-1 text-sm font-medium text-white lg:mx-8">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      Connexion perdue. Les commandes peuvent arriver en retard.
    </div>
  );
}
