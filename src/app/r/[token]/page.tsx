import type { Metadata } from 'next';
import { PublicReceiptPage } from '@/components/pages/receipts/public-receipt-page';

export const metadata: Metadata = {
  title: 'Reçu',
  robots: { index: false, follow: false },
  // Le jeton ne part pas vers d'autres sites (lien WhatsApp ouvert depuis la page).
  referrer: 'no-referrer',
};

/** Spec 049, R10 : le reçu ouvert par son lien, sans connexion. */
export default async function ReceiptLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicReceiptPage token={token} />;
}
