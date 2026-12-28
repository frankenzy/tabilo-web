'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Badge, Button, buttonClass, Card, Dialog, DialogActions, DialogCancel, EmptyState, ErrorState, FormError, Input, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { EventOfferCard } from '@/components/pages/event-pass/event-offer-card';
import { formatEventDate, fromDateInput, PASS_STATUS_LABELS, PASS_STATUS_TONES, toDateInput } from '@/components/pages/event-pass/event-pass-logic';
import { METHOD_LABELS, whatsappLink } from '@/components/pages/subscription/subscription-logic';
import type { PaymentMethod, PlatformEventOffer, PlatformEventPass, PlatformEventPasses } from '@/contracts';
import { eventPassesApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';

const EVENT_PASSES = ['platform', 'event-passes'] as const;

type Action =
  | { kind: 'confirm' | 'reschedule' | 'cancel'; pass: PlatformEventPass }
  | { kind: 'offer'; offer: PlatformEventOffer }
  | { kind: 'settings'; settings: PlatformEventPasses['settings'] };

/** Spec 069 : confirmer les paiements, fixer les débuts, régler les offres. */
export function EventPassesPage() {
  const query = useQuery({ queryKey: EVENT_PASSES, queryFn: eventPassesApi.list, refetchInterval: 60_000 });
  const [action, setAction] = useState<Action | null>(null);
  if (query.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const { passes, offers, settings } = query.data;
  const pending = passes.filter((pass) => pass.status === 'pending_payment');
  const others = passes.filter((pass) => pass.status !== 'pending_payment');
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader compact className="mb-0 max-sm:mb-0" title="Événements" description="Confirmez le paiement d’un pass, puis fixez l’heure de début." />
      <Card title="Paiements à confirmer" aside={pending.length > 0 && <span className="tabular">{pending.length}</span>}>
        {pending.length === 0 ? <EmptyState title="Aucune demande en attente" /> : <PassList passes={pending} onAct={setAction} />}
      </Card>
      {others.length > 0 && (
        <Card title="Pass confirmés et passés">
          <PassList passes={others} onAct={setAction} />
        </Card>
      )}
      <Card title="Offres" aside="Un changement vaut pour les prochaines demandes">
        <ul className="grid gap-3 sm:grid-cols-2">
          {offers.map((offer) => (
            <EventOfferCard
              key={offer.key}
              offer={offer}
              action={
                <Button variant="secondary" size="sm" aria-label={`Modifier ${offer.name}`} onClick={() => setAction({ kind: 'offer', offer })}>
                  <Pencil className="size-3.5" aria-hidden />
                  Modifier
                </Button>
              }
            />
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink">
          <p>
            <strong className="tabular">{settings.maxPasses}</strong> pass au plus par établissement sur <strong className="tabular">{settings.windowDays}</strong> jours glissants
          </p>
          <Button variant="secondary" size="sm" aria-label="Modifier la limite" onClick={() => setAction({ kind: 'settings', settings })}>
            <Pencil className="size-3.5" aria-hidden />
            Modifier
          </Button>
        </div>
      </Card>
      {action && <ActionDialog action={action} onClose={() => setAction(null)} />}
    </div>
  );
}

function PassList({ passes, onAct }: { passes: PlatformEventPass[]; onAct: (action: Action) => void }) {
  return (
    <ul className="-my-4 divide-y divide-line">
      {passes.map((pass) => (
        <li key={pass.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4 text-sm">
          <div className="min-w-0 flex-1 basis-64">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link href={`/plateforme/comptes/${pass.tenantId}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                {pass.tenantName}
              </Link>
              {pass.status !== 'pending_payment' && <Badge tone={PASS_STATUS_TONES[pass.status]}>{PASS_STATUS_LABELS[pass.status]}</Badge>}
            </p>
            <p className="tabular mt-1 text-ink-2">
              {pass.name} · {formatMoney(pass.priceMinor, 'XOF')}
              {pass.receiptNumber && ` · reçu ${pass.receiptNumber}`}
            </p>
            <p className="mt-0.5 text-ink-2">
              {pass.startsAt ? `Du ${formatEventDate(pass.startsAt)} au ${formatEventDate(pass.endsAt!)}` : `Début souhaité : ${formatEventDate(pass.desiredStartAt)}`}
            </p>
            {pass.cancelReason && <p className="mt-0.5 text-ink-3">{pass.cancelReason}</p>}
          </div>
          <PassActions pass={pass} onAct={onAct} />
        </li>
      ))}
    </ul>
  );
}

function PassActions({ pass, onAct }: { pass: PlatformEventPass; onAct: (action: Action) => void }) {
  if (pass.status === 'expired' || pass.status === 'cancelled') return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {pass.phone && (
        <a
          href={whatsappLink(pass.phone, `Bonjour, ici l’équipe TABILO, au sujet de votre pass ${pass.name}.`)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Écrire à ${pass.tenantName} sur WhatsApp`}
          className={buttonClass('ghost', 'sm')}
        >
          <MessageCircle className="size-4 text-done" aria-hidden />
        </a>
      )}
      <Button variant="ghost" size="sm" aria-label={`Annuler le pass de ${pass.tenantName}`} onClick={() => onAct({ kind: 'cancel', pass })}>
        Annuler
      </Button>
      {pass.status === 'scheduled' && (
        <Button variant="secondary" size="sm" aria-label={`Déplacer le pass de ${pass.tenantName}`} onClick={() => onAct({ kind: 'reschedule', pass })}>
          Déplacer
        </Button>
      )}
      {pass.status === 'pending_payment' && (
        <Button size="sm" aria-label={`Confirmer le paiement de ${pass.tenantName}`} onClick={() => onAct({ kind: 'confirm', pass })}>
          Confirmer le paiement
        </Button>
      )}
    </div>
  );
}

function ActionDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  switch (action.kind) {
    case 'confirm':
      return <ConfirmPass pass={action.pass} onClose={onClose} />;
    case 'reschedule':
      return <ReschedulePass pass={action.pass} onClose={onClose} />;
    case 'cancel':
      return <CancelPass pass={action.pass} onClose={onClose} />;
    case 'offer':
      return <EditOffer offer={action.offer} onClose={onClose} />;
    case 'settings':
      return <EditSettings settings={action.settings} onClose={onClose} />;
  }
}

interface ActionFormProps {
  title: string;
  description?: string;
  submitLabel: string;
  success: string;
  danger?: boolean;
  submit: (form: FormData) => Promise<PlatformEventPasses>;
  onClose: () => void;
  children: ReactNode;
}

function ActionForm({ title, description, submitLabel, success, danger, submit, onClose, children }: ActionFormProps) {
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: submit,
    onSuccess: (list) => {
      queryClient.setQueryData(EVENT_PASSES, list);
      void queryClient.invalidateQueries({ queryKey: ['platform'], predicate: ({ queryKey }) => queryKey[1] !== EVENT_PASSES[1] });
      toast.success(success);
      onClose();
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: EVENT_PASSES }),
  });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run.mutate(new FormData(event.currentTarget));
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description={description}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {children}
        <FormError message={run.error && errorMessage(run.error)} />
        <DialogActions>
          <DialogCancel variant="ghost">Retour</DialogCancel>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={run.isPending}>
            {submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const number = (form: FormData, name: string) => Number(text(form, name).replace(/\s/g, ''));
const startOf = (form: FormData) => fromDateInput(text(form, 'startsAt'));

const Reason = () => <Textarea label="Motif" name="reason" required minLength={3} maxLength={200} />;

function StartInput({ pass, defaultStart }: { pass: PlatformEventPass; defaultStart: string }) {
  return <Input label="Début" name="startsAt" type="datetime-local" required defaultValue={defaultStart} hint={`Heure d’Abidjan. Le pass dure ${pass.durationHours} heures.`} />;
}

function ConfirmPass({ pass, onClose }: { pass: PlatformEventPass; onClose: () => void }) {
  const [now] = useState(() => Date.now());
  return (
    <ActionForm
      title={`${pass.tenantName}, ${formatMoney(pass.priceMinor, 'XOF')}`}
      description="Confirmez seulement après avoir reçu l’argent. Un reçu est créé."
      submitLabel="Confirmer le paiement"
      success="Pass confirmé"
      submit={(form) => eventPassesApi.confirm(pass.id, { startsAt: startOf(form), method: text(form, 'method') as PaymentMethod, reference: text(form, 'reference') || undefined })}
      onClose={onClose}
    >
      <StartInput pass={pass} defaultStart={toDateInput(Math.max(Date.parse(pass.desiredStartAt), now))} />
      <Select label="Moyen" name="method" defaultValue="wave">
        {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((method) => (
          <option key={method} value={method}>
            {METHOD_LABELS[method]}
          </option>
        ))}
      </Select>
      <Input label="Référence (facultatif)" name="reference" maxLength={80} />
    </ActionForm>
  );
}

function ReschedulePass({ pass, onClose }: { pass: PlatformEventPass; onClose: () => void }) {
  return (
    <ActionForm
      title={`Déplacer le pass de ${pass.tenantName}`}
      submitLabel="Déplacer"
      success="Pass déplacé"
      submit={(form) => eventPassesApi.reschedule(pass.id, { startsAt: startOf(form), reason: text(form, 'reason') })}
      onClose={onClose}
    >
      <StartInput pass={pass} defaultStart={toDateInput(Date.parse(pass.startsAt!))} />
      <Reason />
    </ActionForm>
  );
}

const CANCEL_EFFECT = {
  pending_payment: 'Rien n’a été payé. Un premier pass annulé rend au client son essai ou son état d’avant.',
  scheduled: 'Le reçu est annulé. Remboursez le client en dehors de TABILO.',
  active: 'Les commandes s’arrêtent tout de suite et le reçu est annulé. Remboursez le client en dehors de TABILO.',
};

function CancelPass({ pass, onClose }: { pass: PlatformEventPass; onClose: () => void }) {
  return (
    <ActionForm
      title={`Annuler le pass de ${pass.tenantName}`}
      description={CANCEL_EFFECT[pass.status as keyof typeof CANCEL_EFFECT]}
      submitLabel="Annuler le pass"
      success="Pass annulé"
      danger
      submit={(form) => eventPassesApi.cancel(pass.id, text(form, 'reason'))}
      onClose={onClose}
    >
      <Reason />
    </ActionForm>
  );
}

function EditOffer({ offer, onClose }: { offer: PlatformEventOffer; onClose: () => void }) {
  return (
    <ActionForm
      title={`Modifier ${offer.name}`}
      submitLabel="Enregistrer"
      success="Offre enregistrée"
      submit={(form) =>
        eventPassesApi.updateOffer(offer.key, {
          name: text(form, 'name'),
          priceMinor: number(form, 'priceMinor'),
          maxTables: number(form, 'maxTables'),
          maxStaff: number(form, 'maxStaff'),
          durationHours: number(form, 'durationHours'),
          reason: text(form, 'reason'),
          version: offer.version,
        })
      }
      onClose={onClose}
    >
      <Input label="Nom" name="name" required minLength={2} maxLength={30} defaultValue={offer.name} />
      <Input label="Prix (F CFA)" name="priceMinor" inputMode="numeric" required defaultValue={offer.priceMinor} />
      <div className="grid grid-cols-3 gap-3">
        <Input label="Tables" name="maxTables" type="number" min={1} max={1000} required defaultValue={offer.maxTables} />
        <Input label="Équipe" name="maxStaff" type="number" min={1} max={1000} required defaultValue={offer.maxStaff} />
        <Input label="Heures" name="durationHours" type="number" min={1} max={720} required defaultValue={offer.durationHours} />
      </div>
      <Reason />
    </ActionForm>
  );
}

function EditSettings({ settings, onClose }: { settings: PlatformEventPasses['settings']; onClose: () => void }) {
  return (
    <ActionForm
      title="Limite de pass"
      submitLabel="Enregistrer"
      success="Limite enregistrée"
      submit={(form) => eventPassesApi.updateSettings({ maxPasses: number(form, 'maxPasses'), windowDays: number(form, 'windowDays'), reason: text(form, 'reason') })}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <Input label="Pass au plus" name="maxPasses" type="number" min={1} max={100} required defaultValue={settings.maxPasses} />
        <Input label="Sur (jours)" name="windowDays" type="number" min={1} max={365} required defaultValue={settings.windowDays} />
      </div>
      <Reason />
    </ActionForm>
  );
}
