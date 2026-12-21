'use client';

import { ArrowDownToLine, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Brand } from '@/components/layouts/brand';
import { EstablishmentLogo } from '@/components/ui/establishment-logo';
import type { OrderReceipt } from '@/contracts';
import { menuImageUrl } from '@/services/api';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { footerThanks, linePrice, receiptRows, TABILO_MENTION } from './receipt-logic';
import { browserShareEnv, shareReceipt } from './share';

/** Spec 049, R12 : l'icône WhatsApp sur « Partager », compris sans lire. */
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.24 8.24 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.29Z" />
    </svg>
  );
}

/**
 * Spec 049, R3 : le reçu d'un règlement, même présentation que le reçu d'abonnement (spec 037) ;
 * « Partager » (R7) et « Télécharger » (R8) en dessous. Le PDF se prépare dès l'affichage, pour que
 * le partage parte tout de suite au toucher (le téléphone exige un geste récent).
 * `link` demande un lien public de 60 minutes, utilisé quand le navigateur ne partage pas de fichier.
 */
export function OrderReceiptView({ receipt, link, compact = false }: { receipt: OrderReceipt; link: () => Promise<{ token: string }>; compact?: boolean }) {
  const pdf = usePreparedPdf(receipt);
  const [busy, setBusy] = useState<'share' | 'download' | null>(null);

  const share = async () => {
    setBusy('share');
    try {
      await shareReceipt(receipt, pdf, link, browserShareEnv());
    } catch (error) {
      toast.error('Partage impossible', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  const download = async () => {
    setBusy('download');
    try {
      const { downloadBlob } = await import('./receipt-pdf');
      downloadBlob(await pdf(), receipt);
    } catch (error) {
      toast.error('Téléchargement impossible', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[380px]">
      <ReceiptCard receipt={receipt} compact={compact} />
      <div className="mt-3 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => void share()}
          disabled={busy !== null}
          aria-label="Partager"
          title="Partager"
          className="grid size-12 place-items-center rounded-full bg-surface text-[#25D366] ring-1 ring-line active:scale-90 disabled:opacity-60"
        >
          {busy === 'share' ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <WhatsAppIcon className="size-6" />}
        </button>
        <button
          type="button"
          onClick={() => void download()}
          disabled={busy !== null}
          aria-label="Télécharger"
          title="Télécharger"
          className="grid size-12 place-items-center rounded-full bg-surface text-ink ring-1 ring-line active:scale-90 disabled:opacity-60"
        >
          {busy === 'download' ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowDownToLine className="size-5" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

/** Le PDF préparé une fois par reçu ; un échec se retente au toucher suivant. */
function usePreparedPdf(receipt: OrderReceipt): () => Promise<Blob> {
  const cache = useRef<{ id: string; blob: Promise<Blob> } | null>(null);
  const prepare = () => {
    if (cache.current?.id !== receipt.id) {
      const blob = (async () => {
        const { buildReceiptPdf, logoAsPng } = await import('./receipt-pdf');
        const logo = receipt.establishment.logoImageId ? await logoAsPng(menuImageUrl(receipt.establishment.logoImageId)) : null;
        return buildReceiptPdf(receipt, logo);
      })();
      blob.catch(() => {
        if (cache.current?.blob === blob) cache.current = null;
      });
      cache.current = { id: receipt.id, blob };
    }
    return cache.current.blob;
  };
  useEffect(() => {
    void prepare().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une préparation par reçu.
  }, [receipt.id]);
  return prepare;
}

/** La carte du reçu (R3), sans les boutons. */
export function ReceiptCard({ receipt, compact = false }: { receipt: OrderReceipt; compact?: boolean }) {
  const { establishment } = receipt;
  return (
    <article className={compact ? 'rounded-2xl bg-surface p-4 ring-1 ring-line' : 'rounded-2xl bg-surface p-5 ring-1 ring-line sm:p-6'}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          {establishment.logoImageId ? (
            <EstablishmentLogo name={establishment.name} logoImageId={establishment.logoImageId} />
          ) : (
            <Brand />
          )}
          {establishment.logoImageId && <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{establishment.name}</span>}
        </span>
        <p className="shrink-0 text-right text-[12px] text-ink-2">
          Reçu
          <br />
          <span className="tabular text-[15px] font-semibold text-ink">N° {receipt.number}</span>
        </p>
      </div>
      {!establishment.logoImageId && <p className="mt-2 text-[15px] font-semibold text-ink">{establishment.name}</p>}
      {(establishment.address || establishment.phone) && (
        <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
          {establishment.address}
          {establishment.address && establishment.phone && <br />}
          {establishment.phone}
        </p>
      )}

      <dl className="mt-4 flex flex-col gap-2 text-[14px]">
        {receiptRows(receipt).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-dashed border-line pb-2">
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-3 flex flex-col gap-2 text-[14px]">
        {receipt.lines.map((line, index) => (
          <li key={index} className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="text-ink">
                <span className="tabular text-ink-2">{line.quantity} ×</span> {line.name}
              </span>
              {line.details.length > 0 && <span className="block text-[12px] text-ink-3">{line.details.join(', ')}</span>}
            </span>
            <span className={line.offered ? 'tabular shrink-0 font-semibold text-done' : 'tabular shrink-0 text-ink'}>{linePrice(line, receipt.currency)}</span>
          </li>
        ))}
      </ul>

      <p className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-[14px] text-ink-2">Montant réglé</span>
        <span className="tabular text-2xl font-semibold text-ink">{formatMoney(receipt.amountMinor, receipt.currency)}</span>
      </p>
      <p className="mt-5 text-center text-[12px] text-ink-2">{footerThanks(receipt)}</p>
      <p className="mt-1 text-center text-[11px] text-ink-3">{TABILO_MENTION}</p>
    </article>
  );
}
