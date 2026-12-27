'use client';

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/utils';

interface Seen {
  ready: boolean;
  ids: Set<string>;
}

const SeenContext = createContext<RefObject<Seen> | null>(null);

/** Spec 061, R7 : retient ce qui est déjà affiché, pour n'animer que ce qui arrive ensuite. */
export function ArrivalScope({ children }: { children: ReactNode }) {
  const seen = useRef<Seen>({ ready: false, ids: new Set() });
  useEffect(() => {
    seen.current.ready = true;
  }, []);
  return <SeenContext value={seen}>{children}</SeenContext>;
}

export function useArrivalClass(id: string): string | undefined {
  const seen = useContext(SeenContext);
  const [arriving] = useState(() => Boolean(seen?.current.ready && !seen.current.ids.has(id)));
  useEffect(() => {
    seen?.current.ids.add(id);
  }, [seen, id]);
  return arriving ? 'animate-item-in' : undefined;
}

export function ArrivalItem({ id, className, ...props }: ComponentProps<'li'> & { id: string }) {
  return <li className={cn(useArrivalClass(id), className)} {...props} />;
}
