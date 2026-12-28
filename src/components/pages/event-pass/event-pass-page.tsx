'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge, Button, buttonClass, Card, Dialog, DialogActions, DialogCancel, ErrorState, FormError, Input, PageHeader, Spinner } from '@/components/ui';
import { whatsappLink } from '@/components/pages/subscription/subscription-logic';
import type { EventOffer, EventPass, EventPassOverview } from '@/contracts';
import { useAccount } from '@/hooks/use-account';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { useNow } from '@/hooks/use-now';
import { eventPassApi } from '@/services/api';
import { restoreSession } from '@/services/auth/session';
import { errorMessage } from '@/services/http';
import { useAuthStore } from '@/stores/auth.store';
import { formatMoney } from '@/utils/money';
import { EventOfferCard } from './event-offer-card';
import { formatEventDate, fromDateInput, offerLines, PASS_STATUS_LABELS, PASS_STATUS_TONES, requestMessage, timeLeft, toDateInput } from './event-pass-logic';
import { EventSelectionCard } from './event-selection';

const HOUR_MS = 3_600_000;
const CURRENT = ['pending_payment', 'scheduled', 'active'];

/** Spec 069 : le pass de l'établissement, pour le propriétaire et le gérant. */
export function EventPassPage() {
  const establishmentId = useEstablishmentId();
  const query = useQuery({ queryKey: estKey(establishmentId, 'event-pass'), queryFn: () => eventPassApi.overview(establishmentId), refetchInterval: 60_000 });
  const [offer, setOffer] = useState<EventOffer | null>(null);

  if (query.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;
  const current = data.passes.filter((pass) => CURRENT.includes(pass.status));
  const past = data.passes.filter((pass) => !CURRENT.includes(pass.status));

  return (
    <>
      <PageHeader title="Événement" description="Paiement unique, sans abonnement. Vos menus, vos tables et vos QR codes restent d’un événement à l’autre." />
      <div className="flex max-w-3xl flex-col gap-5">
        {current.map((pass) => (
          <CurrentPass key={pass.id} pass={pass} contact={data.contact} />
        ))}
        {data.selection && <EventSelectionCard key={data.selection.maxTables} selection={data.selection} />}
        <Offers data={data} hasCurrent={current.length > 0} onChoose={setOffer} />
        {past.length > 0 && <History passes={past} />}
      </div>
      {offer && <RequestDialog offer={offer} onClose={() => setOffer(null)} />}
    </>
  );
}

function CurrentPass({ pass, contact }: { pass: EventPass; contact: string }) {
  const now = useNow(30_000);
  const tenantName = useAuthStore((state) => state.me?.tenant.name ?? '');
  return (
    <Card title={`Pass ${pass.name}`} aside={<Badge tone={PASS_STATUS_TONES[pass.status]}>{PASS_STATUS_LABELS[pass.status]}</Badge>}>
      {pass.status === 'active' && (
        <p className="tabular mb-4 text-3xl font-semibold tracking-tight text-ink">
          {timeLeft(pass.endsAt!, now)} <span className="text-base font-normal tracking-normal text-ink-2">restantes</span>
        </p>
      )}
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        {pass.startsAt && pass.endsAt ? (
          <>
            <Fact label="Début" value={formatEventDate(pass.startsAt)} />
            <Fact label="Fin" value={formatEventDate(pass.endsAt)} />
          </>
        ) : (
          <Fact label="Début souhaité" value={formatEventDate(pass.desiredStartAt)} />
        )}
        <Fact label="Compris" value={offerLines(pass).join(' · ')} />
      </dl>
      {pass.status === 'pending_payment' && (
        <>
          <p className="mt-4 text-sm text-ink-2">
            Réglez {formatMoney(pass.priceMinor, 'XOF')} à TABILO, qui fixe ensuite l’heure de début. D’ici là, préparez vos menus, vos tables et vos QR codes.
          </p>
          <a href={whatsappLink(contact, requestMessage(tenantName, pass))} target="_blank" rel="noreferrer" className={buttonClass('primary', 'md', 'mt-4 self-start')}>
            <MessageCircle className="size-4" aria-hidden />
            Payer sur WhatsApp
          </a>
        </>
      )}
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-3">{label}</dt>
      <dd className="mt-0.5 font-medium text-ink first-letter:uppercase">{value}</dd>
    </div>
  );
}

function Offers({ data, hasCurrent, onChoose }: { data: EventPassOverview; hasCurrent: boolean; onChoose: (offer: EventOffer) => void }) {
  if (data.refusal) return data.refusal.code === 'EVENT_PASS_PENDING' ? null : <Card className="p-5 text-sm text-ink-2">{data.refusal.message}</Card>;
  const resuming = data.phase === 'paused' || data.phase === 'closing';
  const title = hasCurrent ? 'Prévoir le pass suivant' : resuming ? 'Reprendre un pass' : 'Choisir un pass';
  return (
    <Card title={title}>
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.offers.map((offer) => (
          <EventOfferCard
            key={offer.key}
            offer={offer}
            action={
              <Button className="w-full" aria-label={`Prendre le pass ${offer.name}`} onClick={() => onChoose(offer)}>
                Prendre ce pass
              </Button>
            }
          />
        ))}
      </ul>
    </Card>
  );
}

function RequestDialog({ offer, onClose }: { offer: EventOffer; onClose: () => void }) {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const account = useAccount();
  const [start, setStart] = useState(() => toDateInput(Math.ceil((Date.now() + 24 * HOUR_MS) / HOUR_MS) * HOUR_MS));
  const [now] = useState(() => Date.now());
  const trialRunning = account && !account.eventMode && account.state !== 'suspended';
  const request = useMutation({
    mutationFn: () => eventPassApi.request(establishmentId, { offerKey: offer.key, desiredStartAt: fromDateInput(start) }),
    onSuccess: async (overview) => {
      queryClient.setQueryData(estKey(establishmentId, 'event-pass'), overview);
      void queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'event-status') });
      await restoreSession();
      onClose();
    },
  });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    request.mutate();
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Pass ${offer.name}, ${formatMoney(offer.priceMinor, 'XOF')}`}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Input
          label="Début souhaité"
          name="desiredStartAt"
          type="datetime-local"
          required
          min={toDateInput(now)}
          value={start}
          onChange={(event) => setStart(event.target.value)}
          hint="Heure d’Abidjan. TABILO fixe l’heure exacte avec vous, après le paiement."
        />
        {trialRunning && <p className="rounded-lg bg-wait px-3 py-2 text-sm text-wait-ink">Votre essai gratuit s’arrête dès cette demande : les commandes ferment jusqu’au début du pass.</p>}
        <FormError message={request.error && errorMessage(request.error)} />
        <DialogActions>
          <DialogCancel variant="ghost" />
          <Button type="submit" loading={request.isPending}>
            Demander ce pass
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function History({ passes }: { passes: EventPass[] }) {
  return (
    <Card title="Pass passés">
      <ul className="-my-3 divide-y divide-line">
        {passes.map((pass) => (
          <li key={pass.id} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0">
              <span className="block font-medium text-ink">{pass.name}</span>
              <span className="block text-ink-2 first-letter:uppercase">{formatEventDate(pass.startsAt ?? pass.desiredStartAt)}</span>
              {pass.cancelReason && <span className="block text-ink-3">{pass.cancelReason}</span>}
            </span>
            <Badge tone={PASS_STATUS_TONES[pass.status]}>{PASS_STATUS_LABELS[pass.status]}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
