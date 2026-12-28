'use client';

import { createContext, useContext, useEffect } from 'react';

/** Spec 064, R20 : la section ouverte signale un changement non enregistré à la page. */
export const UnsavedContext = createContext<(unsaved: boolean) => void>(() => {});

export function useUnsaved(unsaved: boolean): void {
  const report = useContext(UnsavedContext);
  useEffect(() => {
    report(unsaved);
    return () => report(false);
  }, [report, unsaved]);
}
