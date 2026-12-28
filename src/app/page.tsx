import type { Metadata } from 'next';
import { MarketingPage } from '@/components/pages/marketing/marketing-page';
import { SHARED_PREVIEW } from '@/constants/site';
import { fetchEventOffers, fetchPublicPlans } from '@/services/public-plans';

export const revalidate = 60;

export const metadata: Metadata = { ...SHARED_PREVIEW, title: { absolute: 'TABILO · La commande à table par QR' }, alternates: { canonical: '/' } };

export default async function HomePage() {
  const [plans, eventOffers] = await Promise.all([fetchPublicPlans(), fetchEventOffers()]);
  return <MarketingPage plans={plans} eventOffers={eventOffers} />;
}
