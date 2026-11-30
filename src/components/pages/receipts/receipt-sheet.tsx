'use client';

import { Dialog } from '@/components/ui';
import type { OrderReceipt } from '@/contracts';
import { useEstablishmentId } from '@/hooks/use-establishment';
import { receiptsApi } from '@/services/api';
import { useReceiptSheet } from '@/stores/receipt.store';
import { OrderReceiptView } from './order-receipt-view';

/**
 * Spec 049, R6 : la feuille « Reçu » par-dessus l'écran, juste après un règlement. Plusieurs reçus
 * (« Régler la table ») s'affichent l'un sous l'autre. Elle se ferme d'un toucher et ne bloque rien.
 */
export function ReceiptSheet() {
  const receipts = useReceiptSheet((state) => state.receipts);
  const close = useReceiptSheet((state) => state.close);
  if (receipts.length === 0) return null;
  return <ReceiptDialog receipts={receipts} onClose={close} />;
}

/** Un ou plusieurs reçus dans une fenêtre ; partagée par la feuille et la fiche d'une commande (R11). */
export function ReceiptDialog({ receipts, onClose }: { receipts: OrderReceipt[]; onClose: () => void }) {
  const establishmentId = useEstablishmentId();
  const title = receipts.length > 1 ? `${receipts.length} reçus` : `Reçu N° ${receipts[0].number}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title}>
      <div className="flex flex-col gap-6">
        {receipts.map((receipt) => (
          <OrderReceiptView key={receipt.id} receipt={receipt} compact link={() => receiptsApi.link(establishmentId, receipt.id)} />
        ))}
      </div>
    </Dialog>
  );
}
