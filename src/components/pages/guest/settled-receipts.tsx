'use client';

import { ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/ui';
import { OrderReceiptView } from '@/components/pages/receipts/order-receipt-view';
import type { OrderReceipt } from '@/contracts';
import { guestApi } from '@/services/api/guest';
import { formatMoney } from '@/utils/money';
import { formatTime } from '@/utils/time';
import { useGuestReceipts } from './use-guest-receipts';

/** Spec 049, R5 et R12 : un reçu du client, avec « Partager » et « Télécharger ». */
export function GuestReceipt({ token, receipt }: { token: string; receipt: OrderReceipt }) {
  return <OrderReceiptView receipt={receipt} compact link={() => guestApi.receiptLink(token, receipt.id)} />;
}

/**
 * Spec 049, R5 : sur « Réglé · Merci », le reçu du dernier règlement ; les précédents de la session
 * s'ouvrent depuis « Mes reçus », du plus récent au plus ancien. Rien après 60 minutes (R10).
 */
export function SettledReceipts({ token }: { token: string }) {
  const { receipts } = useGuestReceipts(token);
  const [open, setOpen] = useState(false);
  const [latest, ...older] = receipts;
  if (!latest) return null;
  return (
    <div className="w-full max-w-md text-left">
      <GuestReceipt token={token} receipt={latest} />
      {older.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mx-auto mt-3 flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-[14px] font-semibold text-ink ring-1 ring-line active:scale-[0.97]"
        >
          <ReceiptText className="size-4" aria-hidden />
          Mes reçus · {receipts.length}
        </button>
      )}
      {open && <ReceiptList token={token} receipts={receipts} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** « Mes reçus » : chaque reçu de la session, touchable pour l'ouvrir. */
function ReceiptList({ token, receipts, onClose }: { token: string; receipts: OrderReceipt[]; onClose: () => void }) {
  const [selected, setSelected] = useState<OrderReceipt | null>(null);
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()} title={selected ? `Reçu N° ${selected.number}` : 'Mes reçus'}>
      {selected ? (
        <GuestReceipt token={token} receipt={selected} />
      ) : (
        <ul className="-mx-1 flex flex-col">
          {receipts.map((receipt) => (
            <li key={receipt.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => setSelected(receipt)} className="flex w-full items-center gap-3 rounded-xl px-1 py-3 text-left active:bg-sunken">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-done-soft text-done" aria-hidden>
                  <ReceiptText className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="tabular block text-[15px] font-semibold text-ink">N° {receipt.number}</span>
                  <span className="tabular text-[12px] text-ink-3">{formatTime(receipt.createdAt, receipt.timezone)}</span>
                </span>
                <span className="tabular shrink-0 text-[15px] font-semibold text-ink">{formatMoney(receipt.amountMinor, receipt.currency)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
