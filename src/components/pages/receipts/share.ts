import type { OrderReceipt } from '@/contracts';
import { publicReceiptUrl, receiptFileName, whatsappShareUrl } from './receipt-logic';

/** Ce dont le partage a besoin du navigateur : injecté pour être testé hors navigateur. */
export interface ShareEnv {
  canShareFiles: (files: File[]) => boolean;
  share: (data: { files: File[]; title: string }) => Promise<void>;
  open: (url: string) => void;
  origin: string;
}

export function browserShareEnv(): ShareEnv {
  return {
    canShareFiles: (files) => typeof navigator.canShare === 'function' && navigator.canShare({ files }),
    share: (data) => navigator.share(data),
    open: (url) => {
      // Fenêtre bloquée (appel après une attente) : on ouvre WhatsApp dans l'onglet.
      // (« noopener » ferait toujours renvoyer null : on coupe le lien à la main.)
      const opened = window.open(url, '_blank');
      if (opened) opened.opener = null;
      else window.location.href = url;
    },
    origin: window.location.origin,
  };
}

/**
 * Spec 049, R7 : le PDF part par le partage du téléphone (WhatsApp et les autres applications) ;
 * un navigateur qui ne partage pas de fichier ouvre WhatsApp avec le lien du reçu.
 * Renvoie la voie utilisée ; « cancelled » quand la personne ferme le partage.
 */
export async function shareReceipt(
  receipt: OrderReceipt,
  pdf: () => Promise<Blob>,
  link: () => Promise<{ token: string }>,
  env: ShareEnv,
): Promise<'file' | 'whatsapp' | 'cancelled'> {
  const file = new File([await pdf()], receiptFileName(receipt), { type: 'application/pdf' });
  if (env.canShareFiles([file])) {
    try {
      await env.share({ files: [file], title: `Reçu ${receipt.number}` });
      return 'file';
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      // Partage refusé par le navigateur : on passe au lien.
    }
  }
  const { token } = await link();
  env.open(whatsappShareUrl(receipt, publicReceiptUrl(env.origin, token)));
  return 'whatsapp';
}
