'use client';

import { useMutation } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, DialogCancel, FormError, Input } from '@/components/ui';
import type { PlatformPlans, PlatformTenantDetail } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { planChangeLines, type PreviewLine } from './platform-plans-logic';
import { dateFr } from './platform-dashboard-logic';

export type Decision =
  | { kind: 'suspend' | 'reactivate' | 'close' | 'restore' }
  | { kind: 'plan'; planKey: string }
  | { kind: 'cancel-payment'; payment: PlatformTenantDetail['payments'][number] };

interface Consequence {
  title: string;
  confirmLabel: string;
  lines: PreviewLine[];
  danger?: boolean;
  success: string;
}

const REASON_MIN = 3;
const ERASE_DEFAULT_DAYS = '7';
const warning = (text: string): PreviewLine => ({ text, warning: true });
const info = (text: string): PreviewLine => ({ text, warning: false });

function consequenceOf(decision: Decision, tenant: PlatformTenantDetail, catalog: PlatformPlans): Consequence {
  switch (decision.kind) {
    case 'suspend':
      return {
        title: `Suspendre ${tenant.name}`,
        confirmLabel: 'Suspendre',
        danger: true,
        success: 'Compte suspendu',
        lines: [warning('Ses clients ne peuvent plus commander et son équipe n’a plus accès qu’à la page « Abonnement ».'), info('Aucune donnée n’est effacée.')],
      };
    case 'reactivate':
      return {
        title: `Réactiver ${tenant.name}`,
        confirmLabel: 'Réactiver',
        success: 'Compte mis à jour',
        lines: [
          new Date(tenant.paidUntil) < new Date()
            ? warning(`Son échéance est passée depuis le ${dateFr(tenant.paidUntil)} : sans paiement ni prolongation, il restera limité.`)
            : info('Ses clients peuvent de nouveau commander et son équipe retrouve son espace.'),
        ],
      };
    case 'close':
      return {
        title: `Fermer ${tenant.name}`,
        confirmLabel: 'Fermer le compte',
        danger: true,
        success: 'Compte fermé',
        lines: [warning('À la demande du client. Plus personne ne s’y connecte et ses QR ne répondent plus.'), warning('Ses données sont effacées à la fin du délai ; on peut le rétablir d’ici là.')],
      };
    case 'restore':
      return { title: `Rétablir ${tenant.name}`, confirmLabel: 'Rétablir', success: 'Compte rétabli', lines: [info('Son équipe retrouve son espace et l’effacement prévu est annulé.')] };
    case 'plan': {
      const from = catalog.plans.find((plan) => plan.key === tenant.plan)!;
      const to = catalog.plans.find((plan) => plan.key === decision.planKey)!;
      const labels = Object.fromEntries(catalog.features.map((feature) => [feature.key, feature.label])) as Parameters<typeof planChangeLines>[3];
      return { title: `Passer ${tenant.name} en ${to.name}`, confirmLabel: 'Changer la formule', success: `Formule ${to.name}`, lines: planChangeLines(from, to, tenant.usage, labels) };
    }
    case 'cancel-payment': {
      const { payment } = decision;
      return {
        title: `Annuler le reçu ${payment.number}`,
        confirmLabel: 'Annuler le paiement',
        danger: true,
        success: 'Paiement annulé',
        lines: [
          info(`${tenant.name}, ${formatMoney(payment.amountMinor, 'XOF')}. Le reçu reste dans l’historique, marqué « Annulé ».`),
          warning(`L’échéance passe du ${dateFr(tenant.paidUntil)} au ${dateFr(payment.paidUntilIfCancelled ?? tenant.paidUntil)}.`),
        ],
      };
    }
  }
}

function send(decision: Decision, tenant: PlatformTenantDetail, values: { reason: string; confirmName: string; days: number }): Promise<unknown> {
  switch (decision.kind) {
    case 'suspend':
      return platformApi.suspend(tenant.id, values.reason);
    case 'reactivate':
      return platformApi.reactivate(tenant.id, values.reason);
    case 'restore':
      return platformApi.restore(tenant.id, values.reason);
    case 'close':
      return platformApi.close(tenant.id, values);
    case 'plan':
      return platformApi.changePlan(tenant.id, decision.planKey);
    case 'cancel-payment':
      return platformApi.cancelPayment(decision.payment.id, values.reason);
  }
}

interface DecisionDialogProps {
  decision: Decision;
  tenant: PlatformTenantDetail;
  catalog: PlatformPlans;
  onDone: () => void;
  onClose: () => void;
}

/** Spec 065, R14 à R16 : rien ne touche le client ou l'argent sans dire d'abord ce qui va se passer. */
export function DecisionDialog({ decision, tenant, catalog, onDone, onClose }: DecisionDialogProps) {
  const [reason, setReason] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [days, setDays] = useState(ERASE_DEFAULT_DAYS);
  const [error, setError] = useState<string | null>(null);
  const { title, confirmLabel, lines, danger, success } = consequenceOf(decision, tenant, catalog);
  const closing = decision.kind === 'close';
  const needsReason = decision.kind !== 'plan';
  const run = useMutation({
    mutationFn: () => send(decision, tenant, { reason: reason.trim(), confirmName: confirmName.trim(), days: Number(days) }),
    onSuccess: () => {
      toast.success(success);
      onDone();
      onClose();
    },
    onError: (failure) => setError(errorMessage(failure)),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsReason && reason.trim().length < REASON_MIN) return setError('Indiquez un motif, 3 caractères au moins.');
    if (closing && !(Number.isInteger(Number(days)) && Number(days) >= 1 && Number(days) <= 90)) return setError('Effacement : de 1 à 90 jours.');
    setError(null);
    run.mutate();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} locked={run.isPending}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.text} className={`flex gap-2 rounded-lg px-3 py-2 text-sm ${line.warning ? 'bg-wait text-wait-ink' : 'bg-sunken text-ink'}`}>
              {line.warning && <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
              {line.text}
            </li>
          ))}
        </ul>
        {needsReason && <Input label="Motif" name="reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} autoFocus />}
        {closing && (
          <>
            <Input label="Effacement dans (jours)" name="days" type="number" min={1} max={90} value={days} onChange={(event) => setDays(event.target.value)} />
            <Input label={`Recopiez le nom : ${tenant.name}`} name="confirmName" value={confirmName} onChange={(event) => setConfirmName(event.target.value)} />
          </>
        )}
        <FormError message={error} />
        <DialogActions>
          <DialogCancel>Retour</DialogCancel>
          <Button
            type="submit"
            variant={danger ? 'danger' : 'primary'}
            loading={run.isPending}
            disabled={closing && confirmName.trim().toLowerCase() !== tenant.name.trim().toLowerCase()}
          >
            {confirmLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
