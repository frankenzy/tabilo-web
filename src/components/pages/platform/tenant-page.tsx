'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, Dialog, ErrorState, FormError, Input, Select, Spinner } from '@/components/ui';
import type { PaymentMethod, PlanKey, PlatformTenantDetail, Receipt } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { rateOf } from '@/utils/referral';
import { ReceiptView } from '@/components/pages/subscription/receipt-view';
import { METHOD_LABELS } from '@/components/pages/subscription/subscription-logic';
import { formatPhone } from '@/utils/phone';
import { usePlatformPlans } from './plans-page';
import { actionLabel, daysFrom, relativeDay } from './platform-dashboard-logic';
import { REFERRAL_STATUS_LABELS } from './referral-logic';
import { AccountStatus } from './platform-ui';
import { dateFr } from './tenants-page';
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

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const tenant = query.data;
  const due = daysFrom(tenant.paidUntil);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/plateforme/comptes" className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Comptes clients
      </Link>
      <section className="overflow-hidden rounded-[24px] bg-surface shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line">
        <div className="flex flex-wrap items-center gap-5 p-6 lg:p-8">
          <Avatar tinted name={tenant.name} className="size-16 text-xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-ink">{tenant.name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-3">
              <AccountStatus state={tenant.accountState} />
              <span>Formule {tenant.planName}</span>
              <span>Client depuis le {dateFr(tenant.createdAt)}</span>
              {tenant.referral && (
                <span>
                  Parrainé par {tenant.referral.influencerName} ({tenant.referral.code}) · {REFERRAL_STATUS_LABELS[tenant.referral.status].toLowerCase()}
                </span>
              )}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t border-line bg-paper/50 sm:grid-cols-4">
          <HeadFigure label="Échéance" value={dateFr(tenant.paidUntil)} detail={relativeDay(due)} alert={due < 0} />
          <HeadFigure label="Établissements" value={String(tenant.establishments)} />
          <HeadFigure label="Tables" value={String(tenant.tables)} />
          <HeadFigure label="Commandes 30 j" value={tenant.orders30d.toLocaleString('fr-FR')} detail={tenant.lastActivity ? `dernière ${relativeDay(daysFrom(tenant.lastActivity))}` : 'aucune activité'} />
        </dl>
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          <Subscription tenant={tenant} onChanged={refresh} />
          <Payments tenant={tenant} onChanged={() => refresh()} />
        </div>
        <div className="flex flex-col gap-6">
          <Owners tenant={tenant} />
          <Card title="Établissements">
            <ul className="flex flex-col gap-3 text-[14px]">
              {tenant.establishmentsList.map((establishment) => (
                <li key={establishment.id} className="flex items-center gap-3">
                  <Avatar tinted name={establishment.name} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{establishment.name}</span>
                    <span className="block truncate text-[13px] text-ink-3">{[establishment.phone, establishment.address].filter(Boolean).join(' · ') || 'Ni téléphone ni adresse'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Journal" aside="actions de l’équipe TABILO">
            {tenant.log.length === 0 ? (
              <p className="text-[14px] text-ink-3">Aucune action.</p>
            ) : (
              <ol className="ml-1.5 border-l border-line">
                {tenant.log.map((entry) => (
                  <li key={entry.id} className="relative pb-4 pl-5 last:pb-0">
                    <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-ink ring-4 ring-surface" />
                    <p className="text-[14px] font-medium text-ink">{actionLabel(entry.action)}</p>
                    {entry.reason && <p className="mt-0.5 text-[13px] text-ink-2">« {entry.reason} »</p>}
                    <p className="mt-0.5 text-[12px] text-ink-3">
                      {dateFr(entry.createdAt)}
                      {entry.adminName && ` · ${entry.adminName}`}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Closure tenant={tenant} onChanged={refresh} />
        </div>
      </div>
    </div>
  );
}

function HeadFigure({ label, value, detail, alert }: { label: string; value: string; detail?: string; alert?: boolean }) {
  return (
    <div className="border-line px-6 py-4 not-first:border-l max-sm:nth-3:border-l-0 max-sm:nth-[n+3]:border-t lg:px-8">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="tabular mt-0.5 text-[18px] font-semibold tracking-[-0.02em] text-ink">{value}</dd>
      {detail && <dd className={alert ? 'text-[12px] font-medium text-late' : 'text-[12px] text-ink-3'}>{detail}</dd>}
    </div>
  );
}

function Subscription({ tenant, onChanged }: { tenant: PlatformTenantDetail; onChanged: (detail: PlatformTenantDetail) => void }) {
  const [plan, setPlan] = useState<PlanKey>(tenant.plan);
  const plans = usePlatformPlans().data?.plans ?? [];
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const suspended = tenant.manuallySuspended || tenant.accountState === 'suspended';
  const run = useMutation({
    mutationFn: (action: () => Promise<PlatformTenantDetail>) => action(),
    onSuccess: (detail) => {
      onChanged(detail);
      setReason('');
      toast.success('Compte mis à jour');
    },
    onError: (error) => toast.error('Action impossible', errorMessage(error)),
  });
  return (
    <Card title="Abonnement" aside={tenant.manuallySuspended ? <span className="font-medium text-late">Suspendu par l’éditeur</span> : undefined}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-end gap-2">
          <Select label="Formule" name="plan" value={plan} onChange={(event) => setPlan(event.target.value as PlanKey)}>
            {plans.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name}
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={plan === tenant.plan} loading={run.isPending} onClick={() => run.mutate(() => platformApi.changePlan(tenant.id, plan))}>
            Changer
          </Button>
        </div>
        <div className="flex items-end gap-2">
          <Input label="Prolonger de (jours)" name="days" type="number" min={1} max={90} value={days} onChange={(event) => setDays(event.target.value)} />
          <Button
            variant="secondary"
            loading={run.isPending}
            onClick={() => {
              const value = Number(days);
              if (!Number.isInteger(value) || value < 1 || value > 90) return toast.error('De 1 à 90 jours');
              run.mutate(() => platformApi.extend(tenant.id, value));
            }}
          >
            Prolonger
          </Button>
        </div>
      </div>
      <div className="mt-4 flex items-end gap-2">
        <Input label="Motif (obligatoire pour suspendre ou réactiver)" name="reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} />
        <Button
          variant={suspended ? 'primary' : 'danger'}
          loading={run.isPending}
          onClick={() => {
            if (reason.trim().length < 3) return toast.error('Indiquez un motif');
            run.mutate(() => (suspended ? platformApi.reactivate(tenant.id, reason.trim()) : platformApi.suspend(tenant.id, reason.trim())));
          }}
        >
          {suspended ? 'Réactiver' : 'Suspendre'}
        </Button>
      </div>
    </Card>
  );
}

/** Spec 041, P3 : fermer un compte à la demande du client (nom recopié, motif, délai avant effacement), ou le rétablir. */
function Closure({ tenant, onChanged }: { tenant: PlatformTenantDetail; onChanged: (detail: PlatformTenantDetail) => void }) {
  const [confirmName, setConfirmName] = useState('');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('7');
  const run = useMutation({
    mutationFn: (action: () => Promise<PlatformTenantDetail>) => action(),
    onSuccess: (detail) => {
      onChanged(detail);
      setConfirmName('');
      setReason('');
      toast.success('Compte mis à jour');
    },
    onError: (error) => toast.error('Action impossible', errorMessage(error)),
  });
  if (tenant.erasedAt) {
    return <Card className="p-5 lg:p-6 text-[14px] text-ink-2">Compte effacé le {dateFr(tenant.erasedAt)}.</Card>;
  }
  if (tenant.closedAt) {
    return (
      <Card className="p-5 lg:p-6 ring-late/30">
        <h2 className="text-[15px] font-semibold text-late">Compte fermé</h2>
        <p className="mt-1 text-[13px] text-ink-2">Effacement prévu le {tenant.deleteAfter ? dateFr(tenant.deleteAfter) : '—'}.</p>
        <div className="mt-3 flex items-end gap-2">
          <Input label="Motif" name="restoreReason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} />
          <Button loading={run.isPending} onClick={() => (reason.trim().length < 3 ? toast.error('Indiquez un motif') : run.mutate(() => platformApi.restore(tenant.id, reason.trim())))}>
            Rétablir
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <Card className="p-5 lg:p-6 bg-late-soft/30 ring-late/25">
      <h2 className="text-[15px] font-semibold text-late">Fermer le compte</h2>
      <p className="mt-1 text-[13px] text-ink-2">À la demande du client. Le compte est fermé aussitôt, puis effacé à la fin du délai ; on peut le rétablir d’ici là.</p>
      <div className="mt-3 flex flex-col gap-3">
        <Input label={`Recopiez le nom : ${tenant.name}`} name="confirmName" value={confirmName} onChange={(event) => setConfirmName(event.target.value)} />
        <Input label="Motif" name="closeReason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} />
        <Input label="Effacement dans (jours)" name="days" type="number" min={1} max={90} value={days} onChange={(event) => setDays(event.target.value)} />
        <Button
          variant="danger"
          loading={run.isPending}
          disabled={confirmName.trim().toLowerCase() !== tenant.name.trim().toLowerCase()}
          onClick={() => {
            const value = Number(days);
            if (reason.trim().length < 3) return toast.error('Indiquez un motif');
            if (!Number.isInteger(value) || value < 1 || value > 90) return toast.error('De 1 à 90 jours');
            run.mutate(() => platformApi.close(tenant.id, { confirmName: confirmName.trim(), reason: reason.trim(), days: value }));
          }}
        >
          Fermer le compte
        </Button>
      </div>
    </Card>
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
          <li key={owner.id} className="flex items-center justify-between gap-3 text-[14px]">
            <span className="min-w-0">
              <span className="block font-medium text-ink">
                {owner.firstName} {owner.lastName}
              </span>
              <span className="block truncate text-ink-2">{owner.email}</span>
              {owner.phone && (
                <a href={`tel:${owner.phone}`} className="block text-ink-2 underline-offset-4 hover:underline">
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
        <div className="mt-4 rounded-xl bg-wait p-3 text-[13px] text-wait-ink">
          <p className="font-semibold">Lien pour {link.email}, valable jusqu’au {new Date(link.expiresAt).toLocaleString('fr-FR')} :</p>
          <p className="mt-1 break-all font-mono text-[12px]">{link.url}</p>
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

function Payments({ tenant, onChanged }: { tenant: PlatformTenantDetail; onChanged: () => void }) {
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
  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => platformApi.cancelPayment(id, reason),
    onSuccess: () => {
      toast.success('Paiement annulé');
      onChanged();
    },
    onError: (failure) => toast.error('Annulation impossible', errorMessage(failure)),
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
          <p className="tabular rounded-xl bg-done-soft px-3 py-2.5 text-[14px] text-done sm:col-span-2">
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

      <h3 className="mt-7 text-[13px] font-medium text-ink-3">Historique des paiements</h3>
      <ul className="mt-2 flex flex-col divide-y divide-line">
        {tenant.payments.length === 0 && <li className="py-2 text-[14px] text-ink-3">Aucun paiement.</li>}
        {tenant.payments.map((payment) => (
          <li key={payment.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-[14px] ${payment.cancelledAt ? 'opacity-60' : ''}`}>
            <button type="button" onClick={() => setShown(payment)} className="tabular w-24 text-left font-medium text-ink underline-offset-4 hover:underline">
              N° {payment.number}
            </button>
            <span className="min-w-0 flex-1">
              <span className={`tabular block font-semibold text-ink ${payment.cancelledAt ? 'line-through' : ''}`}>{formatMoney(payment.amountMinor, 'XOF')}</span>
              <span className="block text-[13px] text-ink-3">
                {METHOD_LABELS[payment.method]} · {payment.months} mois · {payment.planName} · {dateFr(payment.createdAt)}
              </span>
            </span>
            {payment.cancelledAt ? (
              <Badge tone="late">Annulé</Badge>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                loading={cancel.isPending}
                onClick={() => {
                  const reason = window.prompt(`Motif de l’annulation du reçu ${payment.number} ?`)?.trim();
                  if (reason && reason.length >= 3) cancel.mutate({ id: payment.id, reason });
                }}
              >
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
  );
}
