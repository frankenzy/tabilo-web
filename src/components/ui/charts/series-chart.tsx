'use client';

import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import type { SeriesChartProps } from './series-chart-view';

const SeriesChartView = lazy(() => import('./series-chart-view'));

/** Spec 061, R12 : la bibliothèque de graphiques se charge après l'écran. */
export function SeriesChart(props: SeriesChartProps) {
  return (
    <Suspense
      fallback={
        <div style={{ height: props.height ?? 256 }}>
          <Skeleton className="h-full" />
        </div>
      }
    >
      <SeriesChartView {...props} />
    </Suspense>
  );
}
