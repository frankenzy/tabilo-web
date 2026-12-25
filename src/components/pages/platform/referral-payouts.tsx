'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Dialog, DialogActions, EmptyState, ErrorState, FormError, Input, Spinner } from '@/components/ui';
import type { Payout } from '@/contracts';
import { platformApi, referralsApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { formatPhone } from '@/utils/phone';
import { ACCOUNT_LABELS, currentMonth, isCurrentOrFuture, money, periodLabel, shiftPeriod, type Period } from './finance-logic';
import { PLATFORM_ME } from './platform-shell';
import { Panel } from './platform-ui';
import { payoutObstacle, PAYOUT_STATUS_LABELS, PAYOUT_STATUS_TONES, REFERRALS_KEY } from './referral-logic';
import { ReasonDialog, useReferralMutation } from './referral-ui';

type Action = 'approve' | 'pay' | 'fail';

export function PayoutsTab() {
  const [month, setMonth] = useState(currentMonth());
  const [opened, setOpened] = useState<{ action: Action; payout: Payout } | null>(null);
  const isOwner = useQuery({ queryKey: PLATFORM_ME, queryFn: platformApi.me }).data?.isOwner ?? false;
  const query = useQuery({ queryKey: [...REFERRALS_KEY, 'payouts', month], queryFn: () => referralsApi.payouts(month) });
  const prepare = useReferralMutation(() => referralsApi.preparePayouts(month), 'Versements préparés');
  const period: Period = { kind: 'month', month };
  const shift = (step: number) => {
    const next = shiftPeriod(period, step);
    if (next.kind === 'month') setMonth(next.month);
  };
  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center rounded-full p-1 ring-1 ring-line">
          <button type="button" onClick={() => shift(-1)} className="rounded-full p-1.5 text-ink-2 hover:bg-sunken hover:text-ink" aria-label="Mois précédent">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <span className="tabular min-w-[9.5rem] text-center text-[14px] font-semibold text-ink" aria-live="polite">{periodLabel(period)}</span>
          <button type="button" onClick={() => shift(1)} disabled={isCurrentOrFuture(period)} className="rounded-full p-1.5 text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30" aria-label="Mois suivant">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        {query.data && query.data.toSendMinor > 0 && <span className="tabular mr-auto text-[14px] font-semibold text-ink">{money(query.data.toSendMinor)} à envoyer</span>}
        <Button size="sm" loading={prepare.isPending} onClick={() => prepare.mutate(undefined)}>Préparer les versements</Button>
      </div>
      <FormError message={prepare.isError ? errorMessage(prepare.error) : null} />
      {!isOwner && <p className="mb-3 text-[13px] text-ink-3">Seul le compte propriétaire de TABILO valide un versement.</p>}
      {query.isPending && <Spinner />}
      {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.items.length === 0 && <EmptyState title="Aucun versement ce mois-ci" description="Préparez-les : seules les commissions validées qui atteignent le minimum y entrent, le reste est reporté." />}
      <ul className="divide-y divide-line/60">
        {query.data?.items.map((payout) => <PayoutRow key={payout.id} payout={payout} canAct={isOwner} onAction={(action) => setOpened({ action, payout })} />)}
      </ul>
      {opened?.action === 'fail' && (
        <ReasonDialog
          title="Transfert échoué"
          description="Le versement reste dû ; il se revalide ensuite."
          confirmLabel="Enregistrer l’échec"
          success="Échec enregistré"
          onConfirm={(reason) => referralsApi.failPayout(opened.payout.id, reason)}
          onClose={() => setOpened(null)}
        />
      )}
      {opened && opened.action !== 'fail' && <ConfirmPayoutDialog payout={opened.payout} action={opened.action} onClose={() => setOpened(null)} />}
    </Panel>
  );
}

function PayoutRow({ payout, canAct, onAction }: { payout: Payout; canAct: boolean; onAction: (action: Action) => void }) {
  const obstacle = payoutObstacle(payout);
  const actionable = canAct && !obstacle;
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          {payout.influencerName}
          <Badge tone={PAYOUT_STATUS_TONES[payout.status]}>{PAYOUT_STATUS_LABELS[payout.status]}</Badge>
        </p>
        <p className="text-[13px] text-ink-3">
          {ACCOUNT_LABELS[payout.operator]} {formatPhone(payout.phone)} · {payout.accountName}
        </p>
        {payout.transactionRef && <p className="text-[13px] text-ink-3">Référence {payout.transactionRef}</p>}
        {payout.failureReason && <p className="text-[13px] text-late">{payout.failureReason}</p>}
        {obstacle && <p className="text-[13px] text-late">{obstacle}</p>}
      </div>
      <div className="tabular text-right">
        <p className="text-[17px] font-semibold text-ink">{money(payout.netMinor)}</p>
        <p className="text-[12px] text-ink-3">{money(payout.grossMinor)} − {money(payout.withholdingMinor)} de retenue</p>
      </div>
      {actionable && (payout.status === 'draft' || payout.status === 'failed') && <Button size="sm" onClick={() => onAction('approve')}>Valider</Button>}
      {actionable && payout.status === 'approved' && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => onAction('pay')}>Marquer versé</Button>
          <Button size="sm" variant="ghost" onClick={() => onAction('fail')}>Échec</Button>
        </div>
      )}
    </li>
  );
}

function ConfirmPayoutDialog({ payout, action, onClose }: { payout: Payout; action: 'approve' | 'pay'; onClose: () => void }) {
  const [missingReference, setMissingReference] = useState(false);
  const paying = action === 'pay';
  const save = useReferralMutation(
    ({ password, reference }: { password: string; reference: string }) =>
      paying ? referralsApi.payPayout(payout.id, password, reference) : referralsApi.approvePayout(payout.id, password),
    paying ? 'Versement enregistré, dépense ajoutée à Finance' : 'Versement validé',
    onClose,
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const reference = String(form.get('reference') ?? '').trim();
    setMissingReference(paying && reference.length < 3);
    if (paying && reference.length < 3) return;
    save.mutate({ password: String(form.get('password') ?? ''), reference });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${paying ? 'Marquer versé' : 'Valider'} : ${money(payout.netMinor)}`}
      description={`${payout.influencerName}, ${ACCOUNT_LABELS[payout.operator]} ${formatPhone(payout.phone)}. ${paying ? 'À faire après le transfert.' : 'TABILO n’envoie pas l’argent : faites le transfert ensuite.'}`}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {paying && <Input label="Référence du transfert" name="reference" maxLength={80} autoFocus error={missingReference ? 'Référence du transfert requise.' : undefined} />}
        <Input label="Votre mot de passe" name="password" type="password" autoComplete="current-password" autoFocus={!paying} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>{paying ? 'Marquer versé' : 'Valider'}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
