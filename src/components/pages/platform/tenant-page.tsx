'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, KeyRound, MessageCircle, Phone } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge, Button, buttonClass, Card, Dialog, ErrorState, FormError, Input, Select, Spinner } from '@/components/ui';
import type { PaymentMethod, PlanKey, PlatformTenantDetail, Receipt } from '@/contracts';
import { cn } from '@/lib/utils';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { rateOf } from '@/utils/referral';
import { ReceiptView } from '@/components/pages/subscription/receipt-view';
import { METHOD_LABELS } from '@/components/pages/subscription/subscription-logic';
import { formatPhone } from '@/utils/phone';
import { usePlatformPlans } from './plans-page';
import { actionLabel, dateFr, daysFrom, PAYMENT_ANCHOR, relativeDay, whatsappUrl } from './platform-dashboard-logic';
import { REFERRAL_STATUS_LABELS } from './referral-logic';
import { AccountStatus, TOUCH_LINK } from './platform-ui';
import { DecisionDialog, type Decision } from './tenant-decision';
import { Avatar } from '@/components/ui/avatar';

/** Spec 036, P2 et P3 ; spec 037, P1 : la fiche d'un compte client. */
export function TenantPage({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const key = ['platform', 'tenant', id];
  const query = useQuery({ queryKey: key, queryFn: () => platformApi.tenant(id) });
  const refresh = (detail?: PlatformTenantDetail) => {
    if (detail) queryClient.setQueryData(key, detail);
    else void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
  };

  // Spec 065, R11 : le filtre et la recherche de la liste voyagent dans l'adresse de la fiche.
  const list = useSearchParams().toString();
  const plans = usePlatformPlans();
  const [decision, setDecision] = useState<Decision | null>(null);

  if (query.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const tenant = query.data;
  const due = daysFrom(tenant.paidUntil);
  const phone = tenant.owners.find((owner) => owner.phone)?.phone ?? tenant.establishmentsList.find((establishment) => establishment.phone)?.phone;
  const whatsapp = phone && whatsappUrl(phone, 'Bonjour, ici l’équipe TABILO.');
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Link href={`/plateforme/comptes${list && `?${list}`}`} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink max-lg:min-h-11">
        <ArrowLeft className="size-4" aria-hidden />
        Clients
      </Link>
      <section className="overflow-hidden rounded-(--radius-card) bg-surface ring-1 ring-line">
        <div className="flex items-center gap-4 p-5 lg:p-8">
          <Avatar tinted name={tenant.name} className="size-12 text-base sm:size-16 sm:text-xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight break-words sm:text-3xl text-ink">{tenant.name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
              <AccountStatus state={tenant.accountState} eventMode={tenant.eventMode && !tenant.manuallySuspended} />
              {!tenant.eventMode && <span>Formule {tenant.planName}</span>}
              <span>Client depuis le {dateFr(tenant.createdAt)}</span>
              {tenant.referral && (
                <span>
                  Parrainé par {tenant.referral.influencerName} ({tenant.referral.code}) · {REFERRAL_STATUS_LABELS[tenant.referral.status].toLowerCase()}
                </span>
              )}
            </p>
          </div>
        </div>
        {phone && (
          <div className="flex gap-2 border-t border-line px-6 py-4 lg:px-8">
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md', 'max-sm:flex-1')}>
                <MessageCircle className="size-4 text-done" aria-hidden />
                WhatsApp
              </a>
            )}
            <a href={`tel:${phone}`} className={buttonClass('secondary', 'md', 'max-sm:flex-1')}>
              <Phone className="size-4" aria-hidden />
              Appeler
            </a>
          </div>
        )}
        <dl className="grid grid-cols-2 border-t border-line bg-paper/50 sm:grid-cols-4">
          <HeadFigure label="Échéance" value={dateFr(tenant.paidUntil)} detail={relativeDay(due)} alert={due < 0} />
          <HeadFigure label="Établissements" value={String(tenant.establishments)} />
          <HeadFigure label="Tables" value={String(tenant.tables)} />
          <HeadFigure label="Commandes 30 j" value={tenant.orders30d.toLocaleString('fr-FR')} detail={tenant.lastActivity ? `dernière ${relativeDay(daysFrom(tenant.lastActivity))}` : 'aucune activité'} />
        </dl>
      </section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Payments tenant={tenant} onChanged={() => refresh()} onDecide={setDecision} />
          <Subscription tenant={tenant} onChanged={refresh} onDecide={setDecision} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Owners tenant={tenant} />
          <Card title="Établissements">
            <ul className="flex flex-col gap-3 text-sm">
              {tenant.establishmentsList.map((establishment) => (
                <li key={establishment.id} className="flex items-center gap-3">
                  <Avatar tinted name={establishment.name} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{establishment.name}</span>
                    <span className="block truncate text-sm text-ink-3">{[establishment.phone, establishment.address].filter(Boolean).join(' · ') || 'Ni téléphone ni adresse'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Journal" aside="actions de l’équipe TABILO">
            {tenant.log.length === 0 ? (
              <p className="text-sm text-ink-3">Aucune action.</p>
            ) : (
              <ol className="ml-1.5 border-l border-line">
                {tenant.log.map((entry) => (
                  <li key={entry.id} className="relative pb-4 pl-5 last:pb-0">
                    <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-ink ring-4 ring-surface" />
                    <p className="text-sm font-medium text-ink">{actionLabel(entry.action)}</p>
                    {entry.reason && <p className="mt-0.5 text-sm text-ink-2">« {entry.reason} »</p>}
                    <p className="mt-0.5 text-xs text-ink-3">
                      {dateFr(entry.createdAt)}
                      {entry.adminName && ` · ${entry.adminName}`}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Closure tenant={tenant} onDecide={setDecision} />
        </div>
      </div>
      {decision && plans.data && <DecisionDialog decision={decision} tenant={tenant} catalog={plans.data} onDone={() => refresh()} onClose={() => setDecision(null)} />}
    </div>
  );
}

function HeadFigure({ label, value, detail, alert }: { label: string; value: string; detail?: string; alert?: boolean }) {
  return (
    <div className="border-line px-6 py-4 not-first:border-l max-sm:nth-3:border-l-0 max-sm:nth-[n+3]:border-t lg:px-8">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="tabular mt-0.5 text-lg font-semibold tracking-[-0.02em] text-ink">{value}</dd>
      {detail && <dd className={alert ? 'text-xs font-medium text-late' : 'text-xs text-ink-3'}>{detail}</dd>}
    </div>
  );
}

interface SectionProps {
  tenant: PlatformTenantDetail;
  onDecide: (decision: Decision) => void;
}

function Subscription({ tenant, onChanged, onDecide }: SectionProps & { onChanged: (detail: PlatformTenantDetail) => void }) {
  const [plan, setPlan] = useState<PlanKey>(tenant.plan);
  const plans = usePlatformPlans().data?.plans ?? [];
  const [days, setDays] = useState('7');
  const suspended = tenant.manuallySuspended || (tenant.accountState === 'suspended' && !tenant.eventMode);
  const extend = useMutation({
    mutationFn: (count: number) => platformApi.extend(tenant.id, count),
    onSuccess: (detail) => {
      onChanged(detail);
      toast.success(`Échéance au ${dateFr(detail.paidUntil)}`);
    },
    onError: (error) => toast.error('Prolongation impossible', errorMessage(error)),
  });
  return (
    <Card title="Abonnement" aside={tenant.manuallySuspended ? <span className="font-medium text-late">Suspendu par l’éditeur</span> : undefined}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Select label="Formule" name="plan" value={plan} onChange={(event) => setPlan(event.target.value as PlanKey)}>
            {plans.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name}
              </option>
            ))}
          </Select>
          <Button variant="secondary" className="h-12" disabled={plan === tenant.plan} onClick={() => onDecide({ kind: 'plan', planKey: plan })}>
            Changer
          </Button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Input label="Prolonger de (jours)" name="days" type="number" min={1} max={90} value={days} onChange={(event) => setDays(event.target.value)} />
          <Button
            variant="secondary"
            className="h-12"
            loading={extend.isPending}
            disabled={tenant.eventMode}
            title={tenant.eventMode ? 'Compte en mode événement' : 'Lève aussi la limite de 10 commandes de l’essai'}
            onClick={() => {
              const value = Number(days);
              if (!Number.isInteger(value) || value < 1 || value > 90) return toast.error('De 1 à 90 jours');
              extend.mutate(value);
            }}
          >
            Prolonger
          </Button>
        </div>
      </div>
      {!tenant.closedAt && !tenant.erasedAt && (
        <Button variant="secondary" className={cn('mt-4 self-start', !suspended && 'text-late')} onClick={() => onDecide({ kind: suspended ? 'reactivate' : 'suspend' })}>
          {suspended ? 'Réactiver' : 'Suspendre'}
        </Button>
      )}
    </Card>
  );
}

/** Spec 041, P3 : fermer un compte à la demande du client, ou le rétablir avant l'effacement. */
function Closure({ tenant, onDecide }: SectionProps) {
  if (tenant.erasedAt) return <Card className="p-5 text-sm text-ink-2 lg:p-6">Compte effacé le {dateFr(tenant.erasedAt)}.</Card>;
  if (tenant.closedAt) {
    return (
      <Card title="Compte fermé">
        <p className="text-sm text-ink-2">Effacement prévu le {tenant.deleteAfter ? dateFr(tenant.deleteAfter) : '—'}.</p>
        <Button className="mt-4 self-start" onClick={() => onDecide({ kind: 'restore' })}>
          Rétablir
        </Button>
      </Card>
    );
  }
  return (
    <Button variant="ghost" className="self-start text-late" onClick={() => onDecide({ kind: 'close' })}>
      Fermer le compte
    </Button>
  );
}

function Owners({ tenant }: { tenant: PlatformTenantDetail }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string; email: string } | null>(null);
  const create = useMutation({
    mutationFn: (userId: string) => platformApi.resetLink(tenant.id, userId),
    onSuccess: setLink,
    onError: (error) => toast.error('Lien impossible', errorMessage(error)),
  });
  return (
    <Card title="Propriétaire">
      <ul className="flex flex-col gap-3">
        {tenant.owners.map((owner) => (
          <li key={owner.id} className="flex items-center justify-between gap-3 text-sm max-sm:flex-col max-sm:items-start">
            <span className="min-w-0 max-w-full">
              <span className="block font-medium text-ink">
                {owner.firstName} {owner.lastName}
              </span>
              <span className="block truncate text-ink-2">{owner.email}</span>
              {owner.phone && (
                <a href={`tel:${owner.phone}`} className={cn(TOUCH_LINK, 'text-ink-2')}>
                  {formatPhone(owner.phone)}
                </a>
              )}
            </span>
            <Button variant="secondary" size="sm" loading={create.isPending} onClick={() => create.mutate(owner.id)}>
              <KeyRound className="size-4" aria-hidden />
              Lien de réinitialisation
            </Button>
          </li>
        ))}
      </ul>
      {link && (
        // R5 : affiché une seule fois ; à envoyer au propriétaire par WhatsApp.
        <div className="mt-4 rounded-xl bg-wait p-3 text-sm text-wait-ink">
          <p className="font-semibold">Lien pour {link.email}, valable jusqu’au {new Date(link.expiresAt).toLocaleString('fr-FR')} :</p>
          <p className="mt-1 break-all font-mono text-xs">{link.url}</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => void navigator.clipboard.writeText(link.url).then(() => toast.success('Lien copié'))}
          >
            <Copy className="size-4" aria-hidden />
            Copier
          </Button>
          <p className="mt-2">Il ne sera plus affiché : copiez-le maintenant.</p>
        </div>
      )}
    </Card>
  );
}

function Payments({ tenant, onChanged, onDecide }: SectionProps & { onChanged: () => void }) {
  const section = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === PAYMENT_ANCHOR) section.current?.scrollIntoView();
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanKey>(tenant.plan);
  const [months, setMonths] = useState(1);
  const [shown, setShown] = useState<Receipt | null>(null);
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const plans = usePlatformPlans().data?.plans ?? [];
  const price = (plans.find((option) => option.key === plan)?.monthlyPriceMinor ?? 0) * months;
  const listAmount = typedAmount ?? String(price);
  const listAmountMinor = Number(listAmount.replace(/\s/g, ''));
  const discountMinor = Number.isInteger(listAmountMinor) ? rateOf(listAmountMinor, tenant.referral?.nextDiscountRateBps ?? 0) : 0;
  const record = useMutation({
    mutationFn: (body: Parameters<typeof platformApi.recordPayment>[1]) => platformApi.recordPayment(tenant.id, body),
    onSuccess: (receipt) => {
      toast.success(`Reçu ${receipt.number} créé`);
      setShown(receipt);
      setTypedAmount(null);
      onChanged();
    },
    onError: (failure) => setError(errorMessage(failure)),
  });
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!Number.isInteger(listAmountMinor) || listAmountMinor <= 0) return setError('Montant en F CFA, entier et positif.');
    setError(null);
    record.mutate({
      listAmountMinor,
      method: form.get('method') as PaymentMethod,
      reference: String(form.get('reference') ?? '').trim() || undefined,
      months,
      plan,
    });
  }

  return (
    <div ref={section} className="scroll-mt-4">
      <Card title="Enregistrer un paiement">
        <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
          <Select label="Formule payée" name="plan" value={plan} onChange={(event) => { setPlan(event.target.value as PlanKey); setTypedAmount(null); }}>
            {plans.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name} · {formatMoney(option.monthlyPriceMinor, 'XOF')} / mois
              </option>
            ))}
          </Select>
          <Select label="Durée" name="months" value={String(months)} onChange={(event) => { setMonths(Number(event.target.value)); setTypedAmount(null); }}>
            {[1, 3, 6, 12].map((value) => (
              <option key={value} value={value}>
                {value} mois
              </option>
            ))}
          </Select>
          <Input
            label={discountMinor > 0 ? 'Prix normal (F CFA)' : 'Montant reçu (F CFA)'}
            name="amount"
            inputMode="numeric"
            value={listAmount}
            onChange={(event) => setTypedAmount(event.target.value)}
          />
          <Select label="Moyen" name="method" defaultValue="wave">
            {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((method) => (
              <option key={method} value={method}>
                {METHOD_LABELS[method]}
              </option>
            ))}
          </Select>
          <Input label="Référence (facultatif)" name="reference" maxLength={80} />
          {discountMinor > 0 && (
            <p className="tabular rounded-xl bg-done-soft px-3 py-2.5 text-sm text-done sm:col-span-2">
              Premier paiement parrainé, − {formatMoney(discountMinor, 'XOF')} : encaissez <strong>{formatMoney(listAmountMinor - discountMinor, 'XOF')}</strong>.
            </p>
          )}
          <div className="flex items-end">
            <Button type="submit" loading={record.isPending} className="w-full">
              Enregistrer et créer le reçu
            </Button>
          </div>
          <div className="sm:col-span-2">
            <FormError message={error} />
          </div>
        </form>

        <h3 className="mt-7 text-sm font-medium text-ink-3">Historique des paiements</h3>
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {tenant.payments.length === 0 && <li className="py-2 text-sm text-ink-3">Aucun paiement.</li>}
          {tenant.payments.map((payment) => (
            <li key={payment.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm ${payment.cancelledAt ? 'opacity-60' : ''}`}>
              <button type="button" onClick={() => setShown(payment)} className={cn(TOUCH_LINK, 'tabular w-24 text-left font-medium text-ink')}>
                N° {payment.number}
              </button>
              <span className="min-w-0 flex-1">
                <span className={`tabular block font-semibold text-ink ${payment.cancelledAt ? 'line-through' : ''}`}>{formatMoney(payment.amountMinor, 'XOF')}</span>
                <span className="block text-sm text-ink-3">
                  {METHOD_LABELS[payment.method]} · {!payment.isEventPass && `${payment.months} mois · `}{payment.planName} · {dateFr(payment.createdAt)}
                </span>
              </span>
              {payment.cancelledAt ? (
                <Badge tone="late">Annulé</Badge>
              ) : payment.isEventPass ? (
                <Link href="/plateforme/evenements" className={buttonClass('ghost', 'sm')}>
                  Voir le pass
                </Link>
              ) : (
                <Button size="sm" variant="ghost" aria-label={`Annuler le reçu ${payment.number}`} onClick={() => onDecide({ kind: 'cancel-payment', payment })}>
                  Annuler
                </Button>
              )}
            </li>
          ))}
        </ul>
        {shown && (
          <Dialog open onOpenChange={(open) => !open && setShown(null)} title={`Reçu ${shown.number}`}>
            <ReceiptView receipt={shown} />
          </Dialog>
        )}
      </Card>
    </div>
  );
}
