'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, FormError, Input } from '@/components/ui';
import { fieldErrors, financeReasonSchema } from '@/contracts';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { FINANCE_KEY } from './finance-logic';
import { REFERRALS_KEY } from './referral-logic';

export function useReferralMutation<T, R>(mutationFn: (values: T) => Promise<R>, success: string | null, onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      if (success) toast.success(success);
      void queryClient.invalidateQueries({ queryKey: REFERRALS_KEY });
      void queryClient.invalidateQueries({ queryKey: FINANCE_KEY });
      onDone?.();
    },
  });
}

interface ReasonDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  success: string;
  danger?: boolean;
  onConfirm: (reason: string) => Promise<unknown>;
  onClose: () => void;
}

export function ReasonDialog({ title, description, confirmLabel, success, danger, onConfirm, onClose }: ReasonDialogProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation(onConfirm, success, onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeReasonSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data.reason);
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description={description}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input label="Motif" name="reason" maxLength={200} autoFocus error={errors.reason} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={save.isPending}>{confirmLabel}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
