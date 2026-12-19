'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, EmptyState, ErrorState, FormError, Input, Select, Spinner } from '@/components/ui';
import { fieldErrors, financeOpeningSchema, financeReasonSchema, financeTransferSchema, type FinanceTransfer, type FinanceTreasury, type PaymentMethod } from '@/contracts';
import { cn } from '@/lib/utils';
import { financeApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { ACCOUNT_LABELS, ACCOUNTS, dayLabel, defaultDate, FINANCE_KEY, fullDayLabel, money, periodKey, today, type Period } from './finance-logic';
import { Panel } from './platform-ui';

type Account = FinanceTreasury['accounts'][number];

/** P4, R3, R4, R9 : le solde de chaque caisse et les virements de la période. */
export function TreasuryTab({ period }: { period: Period }) {
  const [opening, setOpening] = useState<Account | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [cancelling, setCancelling] = useState<FinanceTransfer | null>(null);
  const query = useQuery({ queryKey: [...FINANCE_KEY, 'treasury', periodKey(period)], queryFn: () => financeApi.treasury(periodKey(period)) });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const byAccount = new Map(query.data.accounts.map((row) => [row.account, row]));

  return (
    <>
      <Panel title="Caisses" aside={<span className={cn('tabular font-semibold', query.data.totalMinor < 0 ? 'text-late' : 'text-ink')}>Total {money(query.data.totalMinor)}</span>}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACCOUNTS.map((account) => {
            const row = byAccount.get(account)!;
            return (
              <li key={account} className="flex flex-col rounded-2xl bg-paper p-4 ring-1 ring-line/70">
                <span className="text-[13px] font-medium text-ink-3">{ACCOUNT_LABELS[account]}</span>
                <span className={cn('tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.02em]', row.balanceMinor < 0 ? 'text-late' : 'text-ink')}>
                  {money(row.balanceMinor)}
                </span>
                <button type="button" onClick={() => setOpening(row)} className="mt-2 self-start text-[12px] text-ink-3 underline-offset-4 hover:text-ink hover:underline">
                  {row.opening.isDefault ? 'Saisir le solde de départ' : `Départ : ${money(row.opening.amountMinor)} au ${dayLabel(row.opening.date)}`}
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="Virements entre caisses">
        <div className="mb-4">
          <Button size="sm" onClick={() => setTransferring(true)}>
            <Plus className="size-4" aria-hidden />
            Nouveau virement
          </Button>
        </div>
        {query.data.transfers.length === 0 ? (
          <EmptyState title="Aucun virement" description="Un retrait Wave en espèces, un dépôt à la banque : enregistrez-le ici pour garder des soldes justes." />
        ) : (
          <ul className="-mx-2 divide-y divide-line/60">
            {query.data.transfers.map((transfer) => (
              <li key={transfer.id} className="flex items-center gap-3 px-2 py-3">
                <span className="min-w-0 flex-1">
                  <span className={cn('flex items-center gap-1.5 text-[14px] font-medium', transfer.cancelledAt ? 'text-ink-3 line-through' : 'text-ink')}>
                    {ACCOUNT_LABELS[transfer.fromAccount]}
                    <ArrowRight className="size-3.5" aria-label="vers" />
                    {ACCOUNT_LABELS[transfer.toAccount]}
                  </span>
                  <span className="block truncate text-[13px] text-ink-3">
                    {transfer.cancelledAt
                      ? `Annulé : ${transfer.cancelReason ?? ''}`
                      : [dayLabel(transfer.date), transfer.feeMinor > 0 && `frais ${money(transfer.feeMinor)}`, transfer.note].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={cn('tabular text-[14px] font-semibold', transfer.cancelledAt ? 'text-ink-3 line-through' : 'text-ink')}>{money(transfer.amountMinor)}</span>
                {!transfer.cancelledAt && (
                  <Button size="sm" variant="secondary" onClick={() => setCancelling(transfer)}>Annuler</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {opening && <OpeningDialog row={opening} onClose={() => setOpening(null)} />}
      {transferring && <TransferDialog period={period} onClose={() => setTransferring(false)} />}
      {cancelling && <CancelTransferDialog transfer={cancelling} onClose={() => setCancelling(null)} />}
    </>
  );
}

function useFinanceMutation<T>(mutationFn: (values: T) => Promise<unknown>, success: string, onClose: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      toast.success(success);
      void queryClient.invalidateQueries({ queryKey: FINANCE_KEY });
      onClose();
    },
  });
}

/** R3 : le solde relevé à une date ; tout ce qui précède cette date ne compte plus pour cette caisse. */
function OpeningDialog({ row, onClose }: { row: Account; onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useFinanceMutation(
    (values: { amountMinor: number; date: string; reason: string }) => financeApi.setOpeningBalance(row.account, values),
    'Solde de départ enregistré',
    onClose,
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeOpeningSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Solde de départ · ${ACCOUNT_LABELS[row.account]}`}
      description={row.opening.isDefault ? 'Le montant relevé sur la caisse à une date ; le solde se calcule ensuite tout seul.' : `Actuellement ${money(row.opening.amountMinor)} au ${fullDayLabel(row.opening.date)}.`}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Solde (F CFA)" name="amountMinor" inputMode="numeric" autoFocus defaultValue={row.opening.isDefault ? '' : row.opening.amountMinor} error={errors.amountMinor} />
          <Input label="À la date du" name="date" type="date" max={today()} defaultValue={row.opening.isDefault ? today() : row.opening.date} error={errors.date} />
        </div>
        <Input label="Motif" name="reason" placeholder="Solde relevé sur l’application" error={errors.reason} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/** R9 : les frais sortent de la caisse de départ et deviennent une dépense « Frais financiers ». */
function TransferDialog({ period, onClose }: { period: Period; onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useFinanceMutation(financeApi.createTransfer, 'Virement enregistré', onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeTransferSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Nouveau virement">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <AccountSelect label="De" name="fromAccount" error={errors.fromAccount} />
          <AccountSelect label="Vers" name="toAccount" error={errors.toAccount} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Montant (F CFA)" name="amountMinor" inputMode="numeric" error={errors.amountMinor} />
          <Input label="Frais (F CFA)" name="feeMinor" inputMode="numeric" placeholder="0" error={errors.feeMinor} />
        </div>
        <Input label="Date" name="date" type="date" max={today()} defaultValue={defaultDate(period)} error={errors.date} />
        <Input label="Note (facultatif)" name="note" error={errors.note} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function AccountSelect({ label, name, error }: { label: string; name: string; error?: string }) {
  return (
    <Select label={label} name={name} defaultValue="" error={error}>
      <option value="" disabled>Choisir…</option>
      {ACCOUNTS.map((value: PaymentMethod) => (
        <option key={value} value={value}>{ACCOUNT_LABELS[value]}</option>
      ))}
    </Select>
  );
}

function CancelTransferDialog({ transfer, onClose }: { transfer: FinanceTransfer; onClose: () => void }) {
  const [error, setError] = useState<string>();
  const cancel = useFinanceMutation((reason: string) => financeApi.cancelTransfer(transfer.id, reason), 'Virement annulé', onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeReasonSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setError(fieldErrors(parsed.error).reason);
    setError(undefined);
    cancel.mutate(parsed.data.reason);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Annuler le virement"
      description={`${ACCOUNT_LABELS[transfer.fromAccount]} → ${ACCOUNT_LABELS[transfer.toAccount]}, ${money(transfer.amountMinor)}${transfer.feeMinor > 0 ? ` ; ses frais de ${money(transfer.feeMinor)} sont annulés avec lui` : ''}.`}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input label="Motif" name="reason" autoFocus error={error} />
        <FormError message={cancel.isError ? errorMessage(cancel.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Retour</Button>
          <Button type="submit" variant="danger" loading={cancel.isPending}>Annuler le virement</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
