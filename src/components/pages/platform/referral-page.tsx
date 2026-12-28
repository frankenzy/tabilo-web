'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, Dialog, DialogActions, DialogCancel, EmptyState, ErrorState, FormError, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { attachReferralSchema, fieldErrors, referralSettingsSchema, type ReferralRow, type ReferralSettings } from '@/contracts';
import { useUrlParam } from '@/hooks/use-url-param';
import { cn } from '@/lib/utils';
import { platformApi, referralsApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { percent } from '@/utils/referral';
import { money } from './finance-logic';
import { PLATFORM_ME } from './platform-shell';
import { SectionTabs, TOUCH_LINK } from './platform-ui';
import { InfluencersTab } from './referral-influencers';
import { REFERRAL_STATUS_LABELS, REFERRAL_STATUS_TONES, REFERRALS_KEY, SOURCE_LABELS } from './referral-logic';
import { PayoutsTab } from './referral-payouts';
import { ReasonDialog, useReferralMutation } from './referral-ui';
import { dateFr } from './platform-dashboard-logic';

const TABS = ['influenceurs', 'restaurants', 'versements', 'reglages'] as const;
type Tab = (typeof TABS)[number];

const LINKS_KEY = [...REFERRALS_KEY, 'links'];

export function ReferralPage() {
  const [tab, setTab] = useUrlParam<Tab>('onglet', 'influenceurs', TABS);
  const links = useQuery({ queryKey: LINKS_KEY, queryFn: referralsApi.links });
  const toReview = links.data?.filter((row) => row.status === 'under_review').length;
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'influenceurs', label: 'Influenceurs' },
    { value: 'restaurants', label: 'Restaurants parrainés', count: toReview || undefined },
    { value: 'versements', label: 'Versements' },
    { value: 'reglages', label: 'Réglages' },
  ];
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader compact className="mb-0 max-sm:mb-0" title="Parrainage" description="Qui amène des restaurants, et ce qui lui est dû." />
      <SectionTabs label="Parrainage" value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'influenceurs' && <InfluencersTab />}
      {tab === 'restaurants' && <LinksTab />}
      {tab === 'versements' && <PayoutsTab />}
      {tab === 'reglages' && <SettingsTab />}
    </div>
  );
}

function LinksTab() {
  const [attaching, setAttaching] = useState(false);
  const [reviewing, setReviewing] = useState<{ row: ReferralRow; accept: boolean } | null>(null);
  const query = useQuery({ queryKey: LINKS_KEY, queryFn: referralsApi.links });
  if (query.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const rows = [...query.data].sort((a, b) => Number(b.status === 'under_review') - Number(a.status === 'under_review'));
  return (
    <Card className="p-5 lg:p-6">
      <div className="mb-2">
        <Button size="sm" variant="secondary" onClick={() => setAttaching(true)}>Rattacher un restaurant</Button>
      </div>
      {rows.length === 0 && <EmptyState title="Aucun restaurant parrainé" description="Ils apparaissent ici dès qu’un restaurant s’inscrit avec un code." />}
      <ul className="divide-y divide-line/60">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5">
            <div className="min-w-0 flex-1 basis-60">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Link href={`/plateforme/comptes/${row.tenantId}`} className={cn(TOUCH_LINK, 'truncate')}>{row.tenantName}</Link>
                <Badge tone={REFERRAL_STATUS_TONES[row.status]}>{REFERRAL_STATUS_LABELS[row.status]}</Badge>
              </p>
              <p className="text-sm text-ink-3">
                {row.influencerName} ({row.code}), {SOURCE_LABELS[row.source]} · {dateFr(row.createdAt)}
              </p>
              {row.reviewReason && <p className="text-sm text-late">{row.reviewReason}</p>}
            </div>
            <div className="tabular text-right">
              <p className="text-sm font-semibold text-ink">{money(row.earnedMinor)}</p>
              <p className="text-xs text-ink-3">{percent(row.rateBps)}{row.endsAt && ` jusqu’au ${dateFr(row.endsAt)}`}</p>
            </div>
            {row.status === 'under_review' && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setReviewing({ row, accept: true })}>Accepter</Button>
                <Button size="sm" variant="ghost" onClick={() => setReviewing({ row, accept: false })}>Refuser</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {attaching && <AttachDialog onClose={() => setAttaching(false)} />}
      {reviewing && (
        <ReasonDialog
          title={`${reviewing.accept ? 'Accepter' : 'Refuser'} le parrainage de ${reviewing.row.tenantName}`}
          description={reviewing.accept ? 'La réduction s’applique au prochain paiement et les commissions deviennent versables.' : 'Ses commissions non versées sont annulées et il n’en créera plus.'}
          confirmLabel={reviewing.accept ? 'Accepter' : 'Refuser'}
          success={reviewing.accept ? 'Parrainage accepté' : 'Parrainage refusé'}
          danger={!reviewing.accept}
          onConfirm={(reason) => referralsApi.review(reviewing.row.id, reviewing.accept, reason)}
          onClose={() => setReviewing(null)}
        />
      )}
    </Card>
  );
}

function AttachDialog({ onClose }: { onClose: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const tenants = useQuery({ queryKey: ['platform', 'tenants', 'attach'], queryFn: () => platformApi.tenants({}) });
  const save = useReferralMutation((values: ReturnType<typeof attachReferralSchema.parse>) => referralsApi.attach(values), 'Restaurant rattaché', onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = attachReferralSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Rattacher un restaurant" description="Pour un code oublié à l’inscription. Un restaurant qui a déjà payé n’a pas la réduction.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Select label="Restaurant" name="tenantId" defaultValue="" error={errors.tenantId}>
          <option value="" disabled>{tenants.isPending ? 'Chargement…' : 'Choisir'}</option>
          {tenants.data?.filter((tenant) => !tenant.closedAt && !tenant.erasedAt).map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}
        </Select>
        <Input label="Code" name="code" maxLength={12} autoCapitalize="characters" className="uppercase" error={errors.code} />
        <Input label="Motif" name="reason" maxLength={200} error={errors.reason} />
        <FormError message={save.isError ? errorMessage(save.error) : tenants.isError ? errorMessage(tenants.error) : null} />
        <DialogActions>
          <DialogCancel />
          <Button type="submit" loading={save.isPending}>Rattacher</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function SettingsTab() {
  const isOwner = useQuery({ queryKey: PLATFORM_ME, queryFn: platformApi.me }).data?.isOwner ?? false;
  const query = useQuery({ queryKey: [...REFERRALS_KEY, 'settings'], queryFn: referralsApi.settings });
  if (query.isPending) return <Spinner />;
  if (query.isLoadingError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  return <SettingsForm settings={query.data} readOnly={!isOwner} />;
}

function SettingsForm({ settings, readOnly }: { settings: ReferralSettings; readOnly: boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useReferralMutation(referralsApi.updateSettings, 'Réglages enregistrés');
  const inPercent = (bps: number) => String(bps / 100).replace('.', ',');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = referralSettingsSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data);
  }
  return (
    <Card className="p-5 lg:p-6">
      <p className="mb-4 text-sm text-ink-3">{readOnly ? 'Seul le compte propriétaire de TABILO les modifie.' : 'Un changement ne touche que les inscriptions suivantes.'}</p>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <Input label="Commission de l’influenceur (%)" name="rateBps" inputMode="decimal" defaultValue={inPercent(settings.rateBps)} error={errors.rateBps} />
          <Input label="Durée (mois)" name="durationMonths" inputMode="numeric" defaultValue={settings.durationMonths} error={errors.durationMonths} />
          <Input label="Réduction du restaurant (%)" name="discountRateBps" inputMode="decimal" defaultValue={inPercent(settings.discountRateBps)} error={errors.discountRateBps} />
          <Input label="Retenue pour l’impôt (%)" name="withholdingRateBps" inputMode="decimal" defaultValue={inPercent(settings.withholdingRateBps)} error={errors.withholdingRateBps} />
          <Input label="Mémoire du lien (jours)" name="linkMemoryDays" inputMode="numeric" defaultValue={settings.linkMemoryDays} error={errors.linkMemoryDays} />
          <Input label="Délai avant validation (jours)" name="holdDays" inputMode="numeric" defaultValue={settings.holdDays} error={errors.holdDays} />
          <Input label="Versement minimum, avant retenue (F CFA)" name="minPayoutMinor" inputMode="numeric" defaultValue={settings.minPayoutMinor} error={errors.minPayoutMinor} />
        </fieldset>
        <div className="mt-4 flex flex-col gap-3">
          <FormError message={save.isError ? errorMessage(save.error) : null} />
          {!readOnly && <Button type="submit" loading={save.isPending} className="self-start">Enregistrer</Button>}
        </div>
      </form>
    </Card>
  );
}
