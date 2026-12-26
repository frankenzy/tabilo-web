'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Copy, Download, MessageCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Dialog, DialogActions, FormError, Input, Select, Spinner } from '@/components/ui';
import { fieldErrors, newInfluencerSchema, referralCodeSchema, type Influencer, type ReferralCode, type ReferralSettings } from '@/contracts';
import { referralsApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { downloadPng, svgDataUrl } from '@/utils/qr';
import { normalizeCode } from '@/utils/referral';
import { ACCOUNT_LABELS } from './finance-logic';
import { whatsappUrl } from './platform-dashboard-logic';
import { MOBILE_MONEY, referralLink, shareMessage, suggestCode } from './referral-logic';
import { useReferralMutation } from './referral-ui';

export interface ShareableCode {
  influencer: Influencer;
  code: ReferralCode;
}

interface NewCodeFormProps {
  takenCodes: Set<string>;
  settings: ReferralSettings;
  onCreated: (created: ShareableCode | null) => void;
  onCancel: () => void;
}

interface NewCodeDialogProps {
  influencer?: Influencer;
  takenCodes: Set<string>;
  settings: ReferralSettings;
  onClose: () => void;
}

export function NewCodeDialog({ influencer, takenCodes, settings, onClose }: NewCodeDialogProps) {
  const [created, setCreated] = useState<ShareableCode | null>(null);
  const form = { takenCodes, settings, onCancel: onClose, onCreated: (code: ShareableCode | null) => (code ? setCreated(code) : onClose()) };
  const formTitle = influencer ? `Nouveau code pour ${influencer.displayName}` : 'Nouvel influenceur';
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={created ? shareTitle(created) : formTitle}>
      {created && <SharePanel shared={created} settings={settings} />}
      {!created && influencer && <NewCodeForm influencer={influencer} {...form} />}
      {!created && !influencer && <NewInfluencerForm {...form} />}
    </Dialog>
  );
}

export function ShareDialog({ shared, settings, onClose }: { shared: ShareableCode; settings: ReferralSettings; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={shareTitle(shared)}>
      <SharePanel shared={shared} settings={settings} />
    </Dialog>
  );
}

const shareTitle = ({ influencer, code }: ShareableCode) => `${code.code}, à partager avec ${influencer.displayName}`;

function findCreated(influencers: Influencer[], wanted: string): ShareableCode | null {
  for (const influencer of influencers) {
    const code = influencer.codes.find((candidate) => candidate.code === wanted);
    if (code) return { influencer, code };
  }
  return null;
}

function NewInfluencerForm({ takenCodes, settings, onCreated, onCancel }: NewCodeFormProps) {
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation(referralsApi.createInfluencer, null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = newInfluencerSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const { code } = parsed.data.firstCode;
    if (takenCodes.has(code)) return;
    save.mutate(parsed.data, { onSuccess: (influencers) => onCreated(findCreated(influencers, code)) });
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Nom public" name="displayName" maxLength={60} autoFocus value={displayName} onChange={(event) => setDisplayName(event.target.value)} error={errors.displayName} />
        <Input label="Nom réel" name="fullName" maxLength={80} error={errors.fullName} />
        <Input label="Téléphone" name="phone" type="tel" error={errors.phone} />
        <Select label="Versement par" name="payoutOperator" defaultValue="wave" error={errors.payoutOperator}>
          {MOBILE_MONEY.map((operator) => <option key={operator} value={operator}>{ACCOUNT_LABELS[operator]}</option>)}
        </Select>
      </div>
      <CodeInput name={displayName} takenCodes={takenCodes} settings={settings} error={errors.code} />
      <Fold title="Compte Mobile Money différent" hasError={Boolean(errors.payoutPhone ?? errors.payoutName)}>
        <Input label="Numéro du compte" name="payoutPhone" type="tel" error={errors.payoutPhone} />
        <Input label="Nom sur le compte" name="payoutName" maxLength={80} error={errors.payoutName} />
      </Fold>
      <Fold title="Plus d’options" hasError={Boolean(errors.email ?? errors.socials ?? termsError(errors))}>
        <Input label="E-mail" name="email" type="email" error={errors.email} />
        <Input label="Réseaux" name="socials" placeholder="TikTok @awa, 40 000 abonnés" error={errors.socials} />
        <CodeTerms settings={settings} errors={errors} />
      </Fold>
      <FormFooter error={save.error} pending={save.isPending} onCancel={onCancel} />
    </form>
  );
}

function NewCodeForm({ influencer, takenCodes, settings, onCreated, onCancel }: NewCodeFormProps & { influencer: Influencer }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation((values: ReturnType<typeof referralCodeSchema.parse>) => referralsApi.createCode(influencer.id, values), null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = referralCodeSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const { code } = parsed.data;
    if (takenCodes.has(code)) return;
    save.mutate(parsed.data, { onSuccess: (influencers) => onCreated(findCreated(influencers, code)) });
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <CodeInput name={influencer.displayName} takenCodes={takenCodes} settings={settings} error={errors.code} autoFocus />
      <Fold title="Plus d’options" hasError={Boolean(errors.label ?? termsError(errors))}>
        <Input label="Usage" name="label" placeholder="TikTok" maxLength={40} error={errors.label} />
        <CodeTerms settings={settings} errors={errors} />
      </Fold>
      <FormFooter error={save.error} pending={save.isPending} onCancel={onCancel} />
    </form>
  );
}

function CodeInput({ name, takenCodes, settings, error, autoFocus }: { name: string; takenCodes: Set<string>; settings: ReferralSettings; error?: string; autoFocus?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  const code = typed ?? suggestCode(name, settings.discountRateBps, takenCodes);
  return (
    <Input
      label="Code"
      name="code"
      maxLength={12}
      autoCapitalize="characters"
      autoComplete="off"
      autoFocus={autoFocus}
      value={code}
      onChange={(event) => setTyped(event.target.value.toUpperCase())}
      error={takenCodes.has(normalizeCode(code)) ? 'Ce code est déjà pris.' : error}
    />
  );
}

const termsError = (errors: Record<string, string>) => errors.customRateBps ?? errors.customDurationMonths ?? errors.expiresAt;

function CodeTerms({ settings, errors }: { settings: ReferralSettings; errors: Record<string, string> }) {
  return (
    <>
      <Input label="Commission négociée (%)" name="customRateBps" inputMode="decimal" placeholder={String(settings.rateBps / 100).replace('.', ',')} error={errors.customRateBps} />
      <Input label="Durée négociée (mois)" name="customDurationMonths" inputMode="numeric" placeholder={String(settings.durationMonths)} error={errors.customDurationMonths} />
      <Input label="Dernier jour du code" name="expiresAt" type="date" error={errors.expiresAt} />
    </>
  );
}

function Fold({ title, hasError, children }: { title: string; hasError: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details open={opened || hasError} onToggle={(event) => setOpened(event.currentTarget.open)} className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
        {title}
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>
    </details>
  );
}

function FormFooter({ error, pending, onCancel }: { error: unknown; pending: boolean; onCancel: () => void }) {
  return (
    <>
      <FormError message={error ? errorMessage(error) : null} />
      <DialogActions>
        <Button variant="secondary" onClick={onCancel}>Annuler</Button>
        <Button type="submit" loading={pending}>Créer et partager</Button>
      </DialogActions>
    </>
  );
}

function SharePanel({ shared: { influencer, code }, settings }: { shared: ShareableCode; settings: ReferralSettings }) {
  const link = referralLink(window.location.origin, code.code);
  const qr = useQuery({ queryKey: ['referral-qr', link], queryFn: () => QRCode.toString(link, { type: 'svg', width: 1000, margin: 4 }), staleTime: Infinity });
  const whatsapp = whatsappUrl(influencer.phone, shareMessage(influencer.displayName, code, link, settings));
  const copy = () => navigator.clipboard.writeText(link).then(() => toast.success('Lien copié'), () => toast.error('Copie impossible'));
  const download = (svg: string) => downloadPng(svg, `tabilo-${code.code}`).catch(() => toast.error('QR code impossible à créer'));
  return (
    <div className="flex flex-col items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr.data ? <img src={svgDataUrl(qr.data)} alt={`QR code de ${link}`} className="size-44" /> : <Spinner />}
      <p className="text-center text-[14px] break-all text-ink-2">{link}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          <Copy className="size-4" aria-hidden />
          Copier le lien
        </Button>
        <Button variant="secondary" size="sm" disabled={!qr.data} onClick={() => qr.data && void download(qr.data)}>
          <Download className="size-4" aria-hidden />
          Télécharger le QR code
        </Button>
      </div>
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex h-12 w-full items-center justify-center gap-2 rounded-(--radius-button) bg-ink text-[15px] font-medium text-white hover:bg-black">
          <MessageCircle className="size-5" aria-hidden />
          Envoyer sur WhatsApp
        </a>
      )}
    </div>
  );
}
