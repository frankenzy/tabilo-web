import { Suspense } from 'react';
import { ReferralPage } from '@/components/pages/platform/referral-page';

export default function Page() {
  return (
    <Suspense>
      <ReferralPage />
    </Suspense>
  );
}
