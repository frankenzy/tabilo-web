import { create } from 'zustand';
import type { OrderReceipt } from '@/contracts';

/**
 * Spec 049, R6 : les reçus à montrer au personnel juste après un geste de règlement.
 * Un nouveau règlement remplace la feuille ouverte ; « Régler la table » en pousse plusieurs.
 */
interface ReceiptSheetState {
  receipts: OrderReceipt[];
  show: (receipts: OrderReceipt[] | undefined) => void;
  close: () => void;
}

export const useReceiptSheet = create<ReceiptSheetState>((set) => ({
  receipts: [],
  show: (receipts) => {
    if (receipts && receipts.length > 0) set({ receipts });
  },
  close: () => set({ receipts: [] }),
}));

/** Raccourci utilisable hors des composants (mutations). */
export const showReceipts = (receipts: OrderReceipt[] | undefined) => useReceiptSheet.getState().show(receipts);
