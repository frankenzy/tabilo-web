'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Share2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, Dialog, DialogActions, DialogCancel, EmptyState, ErrorState, FormError, Input, Select, Spinner } from '@/components/ui';
import { fieldErrors, influencerSchema, type Influencer, type ReferralCode } from '@/contracts';
import { referralsApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatPhone } from '@/utils/phone';
import { percent } from '@/utils/referral';
import { ACCOUNT_LABELS, money } from './finance-logic';
import { NewCodeDialog, ShareDialog } from './referral-code-dialog';
import { INFLUENCER_STATUS_LABELS, MOBILE_MONEY, REFERRALS_KEY } from './referral-logic';
import { ReasonDialog, useReferralMutation } from './referral-ui';
import { Avatar } from '@/components/ui/avatar';
import { TOUCH_LINK } from './platform-ui';

type Opened = { kind: 'edit' | 'code' | 'status'; influencer: Influencer } | { kind: 'share'; influencer: Influencer; code: ReferralCode } | { kind: 'create' };

export function InfluencersTab() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const query = useQuery({ queryKey: [...REFERRALS_KEY, 'influencers'], queryFn: referralsApi.influencers });
  const settings = useQuery({ queryKey: [...REFERRALS_KEY, 'settings'], queryFn: referralsApi.settings });
  if (query.isPending || settings.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  if (settings.isLoadingError) return <ErrorState message={errorMessage(settings.error)} onRetry={() => void settings.refetch()} />;
  const creation = { settings: settings.data, takenCodes: new Set(query.data.flatMap((influencer) => influencer.codes.map((code) => code.code))) };
  const close = () => setOpened(null);
  const add = (
    <Button size="sm" onClick={() => setOpened({ kind: 'create' })}>
      <Plus className="size-4" aria-hidden />
      Nouvel influenceur
    </Button>
  );
  return (
    <>
      {query.data.length === 0 ? (
        <Card className="p-5 lg:p-6">
          <EmptyState title="Aucun influenceur" description="Créez-en un : son code et son lien sont prêts à envoyer aussitôt." action={add} />
        </Card>
      ) : (
        <>
          <div>{add}</div>
          <ul className="flex flex-col gap-4">
            {query.data.map((influencer) => (
              <li key={influencer.id}>
                <InfluencerCard influencer={influencer} onOpen={(kind) => setOpened({ kind, influencer })} onShare={(code) => setOpened({ kind: 'share', influencer, code })} />
              </li>
            ))}
          </ul>
        </>
      )}
      {opened?.kind === 'create' && <NewCodeDialog {...creation} onClose={close} />}
      {opened?.kind === 'edit' && <EditInfluencerDialog influencer={opened.influencer} onClose={close} />}
      {opened?.kind === 'code' && <NewCodeDialog influencer={opened.influencer} {...creation} onClose={close} />}
      {opened?.kind === 'share' && <ShareDialog shared={opened} settings={creation.settings} onClose={close} />}
      {opened?.kind === 'status' && <StatusDialog influencer={opened.influencer} onClose={close} />}
    </>
  );
}

interface InfluencerCardProps {
  influencer: Influencer;
  onOpen: (kind: 'edit' | 'code' | 'status') => void;
  onShare: (code: ReferralCode) => void;
}

function InfluencerCard({ influencer, onOpen, onShare }: InfluencerCardProps) {
  const figures: [string, string][] = [
    ['Inscrits', String(influencer.signedUp)],
    ['Payants', String(influencer.paying)],
    ['En attente', money(influencer.pendingMinor)],
    ['Validé', money(influencer.approvedMinor)],
    ['Versé', money(influencer.paidMinor)],
  ];
  return (
    <Card className="p-5 lg:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar tinted name={influencer.displayName} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-base font-semibold text-ink">
            {influencer.displayName}
            {influencer.status !== 'active' && <Badge tone="late">{INFLUENCER_STATUS_LABELS[influencer.status]}</Badge>}
          </p>
          <p className="text-sm text-ink-3">
            <a href={`tel:${influencer.phone}`} className={TOUCH_LINK}>{formatPhone(influencer.phone)}</a>
            {influencer.socials && ` · ${influencer.socials}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => onOpen('edit')}>Modifier</Button>
          <Button size="sm" variant="ghost" onClick={() => onOpen('status')}>{influencer.status === 'active' ? 'Suspendre' : 'Réactiver'}</Button>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-paper p-4 sm:grid-cols-5">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-ink-3">{label}</dt>
            <dd className="tabular text-base font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 divide-y divide-line/60">
        {influencer.codes.map((code) => <CodeRow key={code.id} code={code} influencerActive={influencer.status === 'active'} onShare={() => onShare(code)} />)}
      </ul>
      <div className="mt-3">
        <Button size="sm" variant="secondary" onClick={() => onOpen('code')}>
          <Plus className="size-4" aria-hidden />
          Nouveau code
        </Button>
      </div>
    </Card>
  );
}

function CodeRow({ code, influencerActive, onShare }: { code: ReferralCode; influencerActive: boolean; onShare: () => void }) {
  const toggle = useReferralMutation((isActive: boolean) => referralsApi.setCodeActive(code.id, isActive), code.isActive ? 'Code coupé' : 'Code réactivé');
  const expired = code.expiresAt !== null && new Date(code.expiresAt) <= new Date();
  const usable = code.isActive && !expired;
  const terms = [
    code.label,
    code.customRateBps !== null && percent(code.customRateBps),
    code.customDurationMonths !== null && `${code.customDurationMonths} mois`,
    code.expiresAt && `${expired ? 'expiré' : 'expire'} le ${new Date(code.expiresAt).toLocaleDateString('fr-FR', { timeZone: 'UTC' })}`,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm">
      <span className={usable ? 'font-semibold text-ink' : 'font-semibold text-ink-3 line-through'}>{code.code}</span>
      <span className="min-w-0 flex-1 text-sm text-ink-3">{terms.join(' · ')}</span>
      {usable && influencerActive && (
        <Button size="sm" variant="ghost" onClick={onShare}>
          <Share2 className="size-4" aria-hidden />
          Partager
        </Button>
      )}
      <Button size="sm" variant="ghost" loading={toggle.isPending} onClick={() => toggle.mutate(!code.isActive, { onError: (error) => toast.error('Action impossible', errorMessage(error)) })}>
        {code.isActive ? 'Couper' : 'Réactiver'}
      </Button>
    </li>
  );
}

function EditInfluencerDialog({ influencer, onClose }: { influencer: Influencer; onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation(
    (values: ReturnType<typeof influencerSchema.parse>) => referralsApi.updateInfluencer(influencer.id, values),
    'Fiche enregistrée',
    onClose,
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = influencerSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={influencer.displayName}
      description="Changer l’opérateur ou le numéro de versement bloque les versements pendant 7 jours."
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nom réel" name="fullName" autoFocus defaultValue={influencer.fullName} error={errors.fullName} />
          <Input label="Nom public" name="displayName" defaultValue={influencer.displayName} error={errors.displayName} />
          <Input label="Téléphone" name="phone" type="tel" defaultValue={influencer.phone} error={errors.phone} />
          <Input label="E-mail (facultatif)" name="email" type="email" defaultValue={influencer.email ?? ''} error={errors.email} />
        </div>
        <Input label="Réseaux (facultatif)" name="socials" placeholder="TikTok @awa, 40 000 abonnés" defaultValue={influencer.socials ?? ''} error={errors.socials} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Versement par" name="payoutOperator" defaultValue={influencer.payoutOperator} error={errors.payoutOperator}>
            {MOBILE_MONEY.map((operator) => <option key={operator} value={operator}>{ACCOUNT_LABELS[operator]}</option>)}
          </Select>
          <Input label="Numéro du compte" name="payoutPhone" type="tel" defaultValue={influencer.payoutPhone} error={errors.payoutPhone} />
        </div>
        <Input label="Nom sur le compte" name="payoutName" defaultValue={influencer.payoutName} error={errors.payoutName} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <DialogCancel />
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function StatusDialog({ influencer, onClose }: { influencer: Influencer; onClose: () => void }) {
  const suspending = influencer.status === 'active';
  return (
    <ReasonDialog
      title={`${suspending ? 'Suspendre' : 'Réactiver'} ${influencer.displayName}`}
      description={suspending ? 'Ses codes n’acceptent plus d’inscription et aucun versement ne part.' : 'Ses codes et ses versements reprennent.'}
      confirmLabel={suspending ? 'Suspendre' : 'Réactiver'}
      success={suspending ? 'Influenceur suspendu' : 'Influenceur réactivé'}
      danger={suspending}
      onConfirm={(reason) => referralsApi.setInfluencerStatus(influencer.id, suspending ? 'suspended' : 'active', reason)}
      onClose={onClose}
    />
  );
}
