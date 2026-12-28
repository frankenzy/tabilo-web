import { Suspense } from 'react';
import { FinancePage } from '@/components/pages/platform/finance-page';

export default function Page() {
  return (
    <Suspense>
      <FinancePage />
    </Suspense>
  );
}
