import type { ReactNode } from 'react';
import type { EventOffer } from '@/contracts';
import { formatMoney } from '@/utils/money';
import { offerLines } from './event-pass-logic';

export function EventOfferCard({ offer, action }: { offer: EventOffer; action?: ReactNode }) {
  return (
    <li className="flex flex-col rounded-xl bg-surface p-4 ring-1 ring-line">
      <h3 className="text-base font-semibold text-ink">{offer.name}</h3>
      <p className="tabular mt-1 text-2xl font-semibold tracking-tight text-ink">{formatMoney(offer.priceMinor, 'XOF')}</p>
      <ul className="mt-3 flex flex-col gap-1 text-sm text-ink-2">
        {offerLines(offer).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {action && <div className="mt-auto pt-4">{action}</div>}
    </li>
  );
}
