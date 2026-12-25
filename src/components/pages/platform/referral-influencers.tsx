'use client';

import { useQuery } from '@tanstack/react-query';
import { Copy, Plus, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Dialog, DialogActions, EmptyState, ErrorState, FormError, Input, Select, Spinner } from '@/components/ui';
import { fieldErrors, influencerSchema, referralCodeSchema, type Influencer, type ReferralCode } from '@/contracts';
import { referralsApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatPhone } from '@/utils/phone';
import { downloadPng } from '@/utils/qr';
import { percent } from '@/utils/referral';
import { ACCOUNT_LABELS, money } from './finance-logic';
import { Monogram, Panel } from './platform-ui';
import { INFLUENCER_STATUS_LABELS, MOBILE_MONEY, referralLink, REFERRALS_KEY } from './referral-logic';
import { ReasonDialog, useReferralMutation } from './referral-ui';

type Opened = { kind: 'edit' | 'code' | 'status'; influencer: Influencer } | { kind: 'create' };

export function InfluencersTab() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const query = useQuery({ queryKey: [...REFERRALS_KEY, 'influencers'], queryFn: referralsApi.influencers });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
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
        <Panel>
          <EmptyState title="Aucun influenceur" description="Créez une fiche, puis un code à partager." action={add} />
        </Panel>
      ) : (
        <>
          <div>{add}</div>
          <ul className="flex flex-col gap-4">
            {query.data.map((influencer) => (
              <li key={influencer.id}>
                <InfluencerCard influencer={influencer} onOpen={(kind) => setOpened({ kind, influencer })} />
              </li>
            ))}
          </ul>
        </>
      )}
      {opened?.kind === 'create' && <InfluencerDialog onClose={close} />}
      {opened?.kind === 'edit' && <InfluencerDialog influencer={opened.influencer} onClose={close} />}
      {opened?.kind === 'code' && <CodeDialog influencer={opened.influencer} onClose={close} />}
      {opened?.kind === 'status' && <StatusDialog influencer={opened.influencer} onClose={close} />}
    </>
  );
}

function InfluencerCard({ influencer, onOpen }: { influencer: Influencer; onOpen: (kind: 'edit' | 'code' | 'status') => void }) {
  const figures: [string, string][] = [
    ['Inscrits', String(influencer.signedUp)],
    ['Payants', String(influencer.paying)],
    ['En attente', money(influencer.pendingMinor)],
    ['Validé', money(influencer.approvedMinor)],
    ['Versé', money(influencer.paidMinor)],
  ];
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3">
        <Monogram name={influencer.displayName} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {influencer.displayName}
            {influencer.status !== 'active' && <Badge tone="late">{INFLUENCER_STATUS_LABELS[influencer.status]}</Badge>}
          </p>
          <p className="text-[13px] text-ink-3">
            <a href={`tel:${influencer.phone}`} className="underline-offset-4 hover:underline">{formatPhone(influencer.phone)}</a>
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
            <dt className="text-[12px] text-ink-3">{label}</dt>
            <dd className="tabular text-[15px] font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 divide-y divide-line/60">
        {influencer.codes.map((code) => <CodeRow key={code.id} code={code} />)}
      </ul>
      <div className="mt-3">
        <Button size="sm" variant="secondary" onClick={() => onOpen('code')}>
          <Plus className="size-4" aria-hidden />
          Nouveau code
        </Button>
      </div>
    </Panel>
  );
}

function CodeRow({ code }: { code: ReferralCode }) {
  const toggle = useReferralMutation((isActive: boolean) => referralsApi.setCodeActive(code.id, isActive), code.isActive ? 'Code coupé' : 'Code réactivé');
  const expired = code.expiresAt !== null && new Date(code.expiresAt) <= new Date();
  const usable = code.isActive && !expired;
  const terms = [
    code.label,
    code.customRateBps !== null && percent(code.customRateBps),
    code.customDurationMonths !== null && `${code.customDurationMonths} mois`,
    code.expiresAt && `${expired ? 'expiré' : 'expire'} le ${new Date(code.expiresAt).toLocaleDateString('fr-FR', { timeZone: 'UTC' })}`,
  ].filter(Boolean);
  const link = () => referralLink(window.location.origin, code.code);
  const copy = () => navigator.clipboard.writeText(link()).then(() => toast.success('Lien copié'), () => toast.error('Copie impossible'));
  const download = async () => {
    const svg = await QRCode.toString(link(), { type: 'svg', width: 1000, margin: 4 });
    await downloadPng(svg, `tabilo-${code.code}`);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-[14px]">
      <span className={usable ? 'font-semibold text-ink' : 'font-semibold text-ink-3 line-through'}>{code.code}</span>
      <span className="min-w-0 flex-1 text-[13px] text-ink-3">{terms.join(' · ')}</span>
      {usable && (
        <>
          <Button size="sm" variant="ghost" onClick={() => void copy()}>
            <Copy className="size-4" aria-hidden />
            Copier le lien
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void download().catch(() => toast.error('QR code impossible à créer'))}>
            <QrCode className="size-4" aria-hidden />
            QR code
          </Button>
        </>
      )}
      <Button size="sm" variant="ghost" loading={toggle.isPending} onClick={() => toggle.mutate(!code.isActive, { onError: (error) => toast.error('Action impossible', errorMessage(error)) })}>
        {code.isActive ? 'Couper' : 'Réactiver'}
      </Button>
    </li>
  );
}

function InfluencerDialog({ influencer, onClose }: { influencer?: Influencer; onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation(
    (values: ReturnType<typeof influencerSchema.parse>) => (influencer ? referralsApi.updateInfluencer(influencer.id, values) : referralsApi.createInfluencer(values)),
    influencer ? 'Fiche enregistrée' : 'Influenceur créé',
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
      title={influencer ? influencer.displayName : 'Nouvel influenceur'}
      description={influencer ? 'Changer l’opérateur ou le numéro de versement bloque les versements pendant 7 jours.' : undefined}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nom réel" name="fullName" autoFocus defaultValue={influencer?.fullName} error={errors.fullName} />
          <Input label="Nom public" name="displayName" defaultValue={influencer?.displayName} error={errors.displayName} />
          <Input label="Téléphone" name="phone" type="tel" defaultValue={influencer?.phone} error={errors.phone} />
          <Input label="E-mail (facultatif)" name="email" type="email" defaultValue={influencer?.email ?? ''} error={errors.email} />
        </div>
        <Input label="Réseaux (facultatif)" name="socials" placeholder="TikTok @awa, 40 000 abonnés" defaultValue={influencer?.socials ?? ''} error={errors.socials} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Versement par" name="payoutOperator" defaultValue={influencer?.payoutOperator ?? 'wave'} error={errors.payoutOperator}>
            {MOBILE_MONEY.map((operator) => <option key={operator} value={operator}>{ACCOUNT_LABELS[operator]}</option>)}
          </Select>
          <Input label="Numéro du compte" name="payoutPhone" type="tel" defaultValue={influencer?.payoutPhone} error={errors.payoutPhone} />
        </div>
        <Input label="Nom sur le compte" name="payoutName" defaultValue={influencer?.payoutName} error={errors.payoutName} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function CodeDialog({ influencer, onClose }: { influencer: Influencer; onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation((values: ReturnType<typeof referralCodeSchema.parse>) => referralsApi.createCode(influencer.id, values), 'Code créé', onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = referralCodeSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Nouveau code pour ${influencer.displayName}`} description="Un code ne se supprime pas et n’est jamais donné à quelqu’un d’autre.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Code" name="code" placeholder="AWA20" maxLength={12} autoCapitalize="characters" className="uppercase" autoFocus error={errors.code} />
          <Input label="Usage (facultatif)" name="label" placeholder="TikTok" error={errors.label} />
          <Input label="Taux négocié, en % (facultatif)" name="customRateBps" inputMode="decimal" error={errors.customRateBps} />
          <Input label="Durée négociée, en mois (facultatif)" name="customDurationMonths" inputMode="numeric" error={errors.customDurationMonths} />
        </div>
        <Input label="Dernier jour (facultatif)" name="expiresAt" type="date" error={errors.expiresAt} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>Créer le code</Button>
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
