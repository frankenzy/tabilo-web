import { Suspense } from 'react';
import { TenantsPage } from '@/components/pages/platform/tenants-page';

export default function Page() {
  return (
    <Suspense>
      <TenantsPage />
    </Suspense>
  );
}
