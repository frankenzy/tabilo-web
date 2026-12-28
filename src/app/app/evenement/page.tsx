import type { Metadata } from 'next';
import { EventPassPage } from '@/components/pages/event-pass/event-pass-page';

export const metadata: Metadata = { title: 'Événement' };

export default function Page() {
  return <EventPassPage />;
}
