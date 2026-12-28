'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronLeft, ChevronRight, Gift, Palette, Plus, ShieldCheck, Siren, Store, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { useRequestTypes } from '@/components/pages/requests/use-requests';
import { Badge, Button, Card, Checkbox, ConfirmDialog, Dialog, DialogActions, DialogCancel, EmptyState, ErrorState, FormError, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { brandOf } from '@/constants/branding';
import { ICON_LABELS, REQUEST_ICONS, requestIcon } from '@/constants/requests';
import { escalationRuleSchema, fieldErrors, requestTypeSchema, type EscalationRule, type RequestType } from '@/contracts';
import { useFeature, useFeaturePlan } from '@/hooks/use-account';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { cn } from '@/lib/utils';
import { escalationApi, establishmentApi, loyaltyApi, requestTypesApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { useMembership } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';
import { formatDuration } from '@/utils/time';
import { InformationSettings } from './information-settings';
import { ServiceModeSettings, serviceModeTitle } from './service-mode';
import { SessionSecuritySettings } from './session-security';
import { UnsavedContext } from './unsaved';

const BrandingSettings = dynamic(() => import('./branding-settings').then((module) => module.BrandingSettings), { loading: () => <Spinner /> });
const LoyaltySettings = dynamic(() => import('./loyalty-settings').then((module) => module.LoyaltySettings), { loading: () => <Spinner /> });

type SectionId = 'informations' | 'service' | 'apparence' | 'fidelite' | 'limites' | 'types' | 'escalade';
type SectionPermission = 'establishment.update' | 'request_types.manage' | 'escalation.manage';

const SECTIONS: { id: SectionId; label: string; icon: LucideIcon; permission: SectionPermission }[] = [
  { id: 'informations', label: 'Informations', icon: Store, permission: 'establishment.update' },
  { id: 'service', label: 'Service', icon: UtensilsCrossed, permission: 'establishment.update' },
  { id: 'apparence', label: 'Apparence', icon: Palette, permission: 'establishment.update' },
  { id: 'fidelite', label: 'Fidélité', icon: Gift, permission: 'establishment.update' },
  { id: 'limites', label: 'Limites et sécurité', icon: ShieldCheck, permission: 'establishment.update' },
  { id: 'types', label: 'Types de demande', icon: Bell, permission: 'request_types.manage' },
  { id: 'escalade', label: 'Escalade', icon: Siren, permission: 'escalation.manage' },
];
const SETTINGS_PATH = '/app/parametres';

export function SettingsPage() {
  const router = useRouter();
  const requested = useSearchParams().get('section');
  const permissions = useMembership()?.permissions ?? [];
  const sections = SECTIONS.filter((section) => permissions.includes(section.permission));
  const opened = sections.find((section) => section.id === requested);
  const shown = opened ?? sections[0];
  const [unsaved, setUnsaved] = useState(false);
  const [leavingTo, setLeavingTo] = useState<string | null>(null);

  const guardLeaving = (event: MouseEvent<HTMLElement>) => {
    const href = (event.target as HTMLElement).closest('a')?.getAttribute('href');
    if (!unsaved || !href || href.endsWith(`=${shown.id}`)) return;
    event.preventDefault();
    setLeavingTo(href);
  };

  return (
    <>
      <PageHeader compact title="Paramètres" description="Réglages de l’établissement et du service." className={cn(opened && 'max-lg:sr-only')} />
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <nav aria-label="Sections" onClickCapture={guardLeaving} className={cn(opened && 'max-lg:hidden')}>
          <Card>
            <ul className="divide-y divide-line">
              {sections.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <Link
                    href={`${SETTINGS_PATH}?section=${id}`}
                    aria-current={shown.id === id ? 'page' : undefined}
                    className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-sunken/60 lg:aria-[current]:bg-sunken"
                  >
                    <Icon className="size-5 shrink-0 text-ink-2" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{label}</span>
                      <SectionValue id={id} />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-ink-3 lg:hidden" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </nav>
        <section key={shown.id} aria-labelledby="section-title" className={cn(!opened && 'max-lg:hidden')}>
          <Link href={SETTINGS_PATH} onClick={guardLeaving} className="-ml-1 mb-1 inline-flex h-11 items-center gap-1 text-sm font-medium text-ink-2 hover:text-ink lg:hidden">
            <ChevronLeft className="size-4" aria-hidden />
            Paramètres
          </Link>
          <h2 id="section-title" className="mb-4 text-2xl font-bold tracking-tight text-ink lg:text-xl">
            {shown.label}
          </h2>
          <UnsavedContext.Provider value={setUnsaved}>
            <SectionContent id={shown.id} />
          </UnsavedContext.Provider>
        </section>
      </div>
      {leavingTo && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setLeavingTo(null)}
          title="Quitter sans enregistrer ?"
          description="Les changements de cette section seront perdus."
          confirmLabel="Quitter"
          onConfirm={() => {
            setLeavingTo(null);
            router.push(leavingTo);
          }}
        />
      )}
    </>
  );
}

function useEstablishmentSettings() {
  const establishmentId = useEstablishmentId();
  return useQuery({ queryKey: estKey(establishmentId, 'establishment'), queryFn: () => establishmentApi.get(establishmentId) });
}

function useEscalationRules() {
  const establishmentId = useEstablishmentId();
  return useQuery({ queryKey: estKey(establishmentId, 'escalation-rules'), queryFn: () => escalationApi.list(establishmentId) });
}

function SectionValue({ id }: { id: SectionId }) {
  if (id === 'types') return <RequestTypesValue />;
  if (id === 'escalade') return <EscalationValue />;
  if (id === 'fidelite') return <LoyaltyValue />;
  return <EstablishmentValue id={id} />;
}

function Value({ children }: { children?: ReactNode }) {
  return <span className="flex min-h-5 items-center gap-1.5 text-sm text-ink-2">{children}</span>;
}

function EstablishmentValue({ id }: { id: 'informations' | 'service' | 'apparence' | 'limites' }) {
  const { data } = useEstablishmentSettings();
  if (!data) return <Value />;
  if (id === 'informations') return <Value>{data.name}</Value>;
  if (id === 'service') return <Value>{serviceModeTitle(data.serviceMode)}</Value>;
  if (id === 'limites') return <Value>{data.zoneLatitude == null ? 'Position non enregistrée' : 'Position enregistrée'}</Value>;
  const brand = brandOf(data.brandColor);
  return (
    <Value>
      <span className="size-3 rounded-full" style={{ background: brand.brand }} aria-hidden />
      {brand.label}
    </Value>
  );
}

function LoyaltyValue() {
  const establishmentId = useEstablishmentId();
  const allowed = useFeature('loyalty');
  const plan = useFeaturePlan('loyalty');
  const { data } = useQuery({ queryKey: estKey(establishmentId, 'loyalty'), queryFn: () => loyaltyApi.get(establishmentId), enabled: allowed });
  if (!allowed) return <Value>Avec la formule {plan}</Value>;
  return <Value>{data === undefined ? null : data?.isActive ? 'Activée' : 'Désactivée'}</Value>;
}

function RequestTypesValue() {
  const { data } = useRequestTypes();
  const active = data?.filter((type) => type.isActive).length;
  return <Value>{active !== undefined && `${active} actif${active > 1 ? 's' : ''}`}</Value>;
}

function EscalationValue() {
  const { data } = useEscalationRules();
  return <Value>{data && (data.length === 0 ? 'Aucune règle' : `${data.length} règle${data.length > 1 ? 's' : ''}`)}</Value>;
}

function SectionContent({ id }: { id: SectionId }) {
  if (id === 'types') return <RequestTypesSettings />;
  if (id === 'escalade') return <EscalationSettings />;
  if (id === 'fidelite') return <LoyaltySettings />;
  return <EstablishmentSection id={id} />;
}

function EstablishmentSection({ id }: { id: 'informations' | 'service' | 'apparence' | 'limites' }) {
  const { data, isPending, isLoadingError, error, refetch } = useEstablishmentSettings();
  if (isPending) return <Spinner />;
  if (isLoadingError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  if (id === 'informations') return <InformationSettings data={data} />;
  if (id === 'service') return <ServiceModeSettings data={data} />;
  if (id === 'apparence') return <BrandingSettings data={data} />;
  return <SessionSecuritySettings data={data} />;
}

function RequestTypesSettings() {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const { data, isPending, isLoadingError, error, refetch } = useRequestTypes();
  const [editing, setEditing] = useState<RequestType | 'new' | null>(null);
  const [removing, setRemoving] = useState<RequestType | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: estKey(establishmentId, 'request-types') });
  const remove = useMutation({
    mutationFn: (id: string) => requestTypesApi.archive(establishmentId, id),
    onSuccess: () => {
      toast.success('Type supprimé');
      void invalidate();
      setRemoving(null);
    },
    onError: (e) => toast.error('Suppression impossible', errorMessage(e)),
  });
  if (isPending) return <Spinner />;
  if (isLoadingError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;

  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-2">Ce que vos clients peuvent demander depuis leur table.</p>
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden />
          Ajouter
        </Button>
      </div>
      {data.length === 0 ? (
        <EmptyState title="Aucun type de demande" description="Sans type actif, vos clients ne peuvent rien demander." />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {data.map((type) => {
              const Icon = requestIcon(type.icon);
              return (
                <li key={type.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sunken text-ink">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                        {type.label}
                        {type.kind === 'order' && <Badge tone="neutral">Commandes de la carte</Badge>}
                        {type.kind === 'bill' && <Badge tone="neutral">Glissée par le client, réglée par le serveur</Badge>}
                        {/* Spec 029, R1 : les deux ronds du bouton « Serveur » ; les autres services ne sont plus proposés au téléphone. */}
                        {type.kind === 'call' && <Badge tone="neutral">Rond téléphone du client</Badge>}
                        {type.kind === 'message' && <Badge tone="neutral">Rond message du client</Badge>}
                        {type.kind === 'service' && type.icon !== 'droplet' && <Badge tone="muted">Non proposée au client</Badge>}
                        {type.priority === 'high' && <Badge tone="brand">Prioritaire</Badge>}
                        {!type.isActive && <Badge tone="muted">Masqué</Badge>}
                      </p>
                      <p className="text-sm text-ink-2">Prise en charge visée en {formatDuration(type.slaSeconds)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setEditing(type)}>
                      Modifier
                    </Button>
                    {/* « Commande » et « L'addition » (spec 028, R1) ne se suppriment pas : on les masque pour les suspendre. */}
                    {type.kind === 'service' && (
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(type)}>
                        Supprimer
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {editing && <RequestTypeDialog type={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => void invalidate()} />}
      {removing && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoving(null)}
          title={`Supprimer « ${removing.label} » ?`}
          description="Les clients ne pourront plus faire cette demande. L’historique est conservé."
          confirmLabel="Supprimer"
          danger
          loading={remove.isPending}
          onConfirm={() => remove.mutate(removing.id)}
        />
      )}
    </div>
  );
}

function RequestTypeDialog({ type, onClose, onSaved }: { type?: RequestType; onClose: () => void; onSaved: () => void }) {
  const establishmentId = useEstablishmentId();
  const [icon, setIcon] = useState(type?.icon ?? 'bell');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: Omit<RequestType, 'id' | 'position' | 'kind'>) =>
      type ? requestTypesApi.update(establishmentId, type.id, body) : requestTypesApi.create(establishmentId, body),
    onSuccess: () => {
      toast.success(type ? 'Type modifié' : 'Type ajouté');
      onSaved();
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = requestTypeSchema.safeParse({
      label: form.get('label'),
      icon,
      priority: form.get('priority'),
      slaMinutes: form.get('slaMinutes'),
      allowNote: form.get('allowNote') === 'on',
      isActive: form.get('isActive') === 'on',
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const { slaMinutes, ...rest } = parsed.data;
    save.mutate({ ...rest, slaSeconds: Math.round(slaMinutes * 60) });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={type ? 'Modifier le type de demande' : 'Nouveau type de demande'}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input label="Libellé" name="label" defaultValue={type?.label} placeholder="Ex. : Une carafe d’eau" error={errors.label} autoFocus />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">Icône</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {Object.entries(REQUEST_ICONS).map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={icon === key}
                aria-label={ICON_LABELS[key] ?? key}
                title={ICON_LABELS[key] ?? key}
                onClick={() => setIcon(key)}
                className={cn('grid aspect-square place-items-center rounded-lg ring-1 ring-inset', icon === key ? 'bg-ink text-white ring-ink' : 'bg-surface text-ink-2 ring-line hover:bg-sunken')}
              >
                <Icon className="size-4" aria-hidden />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Délai cible (minutes)" name="slaMinutes" type="number" step="0.5" min={0.5} max={60} defaultValue={type ? type.slaSeconds / 60 : 3} error={errors.slaMinutes} />
          <Select label="Priorité" name="priority" defaultValue={type?.priority ?? 'normal'}>
            <option value="normal">Normale</option>
            <option value="high">Prioritaire</option>
          </Select>
        </div>
        <p className="-mt-2 text-sm text-ink-3">Passé le délai cible sans prise en charge, la demande est signalée « en retard ».</p>
        <Checkbox label="Le client peut ajouter une précision" name="allowNote" defaultChecked={type?.allowNote ?? true} />
        <Checkbox
          label={type?.kind === 'order' ? 'Commande en ligne ouverte' : 'Proposé aux clients'}
          hint={
            type?.kind === 'order'
              ? 'Décochez pour suspendre les commandes : la carte reste consultable, sans panier.'
              : 'Décochez pour masquer ce type sans le supprimer.'
          }
          name="isActive"
          defaultChecked={type?.isActive ?? true}
        />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <DialogCancel />
          <Button type="submit" loading={save.isPending}>
            {type ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const TRIGGER_LABELS: Record<EscalationRule['trigger'], string> = {
  not_accepted: 'n’est pas prise en charge',
  not_resolved: 'n’est pas résolue',
};

function EscalationSettings() {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const key = estKey(establishmentId, 'escalation-rules');
  const { data, isPending, isLoadingError, error, refetch } = useEscalationRules();
  const types = useRequestTypes();
  const [editing, setEditing] = useState<EscalationRule | 'new' | null>(null);
  const [removing, setRemoving] = useState<EscalationRule | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: key });
  const remove = useMutation({
    mutationFn: (id: string) => escalationApi.archive(establishmentId, id),
    onSuccess: () => {
      toast.success('Règle supprimée');
      void invalidate();
      setRemoving(null);
    },
    onError: (e) => toast.error('Suppression impossible', errorMessage(e)),
  });
  if (isPending) return <Spinner />;
  if (isLoadingError) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  const typeName = (id: string | null) => (id ? (types.data?.find((t) => t.id === id)?.label ?? 'un type supprimé') : null);

  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-2">Une escalade alerte les responsables sans changer le statut de la demande.</p>
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden />
          Ajouter
        </Button>
      </div>
      {data.length === 0 ? (
        <EmptyState title="Aucune règle d’escalade" description="Sans règle, aucune alerte n’est envoyée quand une demande traîne." />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {data.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    {rule.name}
                    {!rule.isActive && <Badge tone="muted">Désactivée</Badge>}
                  </p>
                  <p className="text-sm text-ink-2">
                    Si {typeName(rule.requestTypeId) ? `« ${typeName(rule.requestTypeId)} »` : 'une demande'} {TRIGGER_LABELS[rule.trigger]} après{' '}
                    {formatDuration(rule.afterSeconds)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setEditing(rule)}>
                    Modifier
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setRemoving(rule)}>
                    Supprimer
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <RuleDialog rule={editing === 'new' ? undefined : editing} types={types.data ?? []} onClose={() => setEditing(null)} onSaved={() => void invalidate()} />}
      {removing && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoving(null)}
          title={`Supprimer la règle « ${removing.name} » ?`}
          description="Les demandes déjà escaladées le restent."
          confirmLabel="Supprimer"
          danger
          loading={remove.isPending}
          onConfirm={() => remove.mutate(removing.id)}
        />
      )}
    </div>
  );
}

function RuleDialog({ rule, types, onClose, onSaved }: { rule?: EscalationRule; types: RequestType[]; onClose: () => void; onSaved: () => void }) {
  const establishmentId = useEstablishmentId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: Omit<EscalationRule, 'id'>) => (rule ? escalationApi.update(establishmentId, rule.id, body) : escalationApi.create(establishmentId, body)),
    onSuccess: () => {
      toast.success(rule ? 'Règle modifiée' : 'Règle ajoutée');
      onSaved();
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = escalationRuleSchema.safeParse({
      name: form.get('name'),
      trigger: form.get('trigger'),
      afterMinutes: form.get('afterMinutes'),
      requestTypeId: form.get('requestTypeId') || null,
      isActive: form.get('isActive') === 'on',
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const { afterMinutes, ...rest } = parsed.data;
    save.mutate({ ...rest, afterSeconds: Math.round(afterMinutes * 60) });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={rule ? 'Modifier la règle' : 'Nouvelle règle d’escalade'}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input label="Nom" name="name" defaultValue={rule?.name} placeholder="Ex. : Addition non prise en charge" error={errors.name} autoFocus />
        <Select label="Alerter quand une demande" name="trigger" defaultValue={rule?.trigger ?? 'not_accepted'}>
          <option value="not_accepted">n’est pas prise en charge</option>
          <option value="not_resolved">n’est pas résolue</option>
        </Select>
        <Input label="Après (minutes)" name="afterMinutes" type="number" step="0.5" min={0.5} max={120} defaultValue={rule ? rule.afterSeconds / 60 : 5} error={errors.afterMinutes} />
        <Select label="Type de demande concerné" name="requestTypeId" defaultValue={rule?.requestTypeId ?? ''}>
          <option value="">Tous les types</option>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </Select>
        <Checkbox label="Règle active" name="isActive" defaultChecked={rule?.isActive ?? true} />
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <DialogCancel />
          <Button type="submit" loading={save.isPending}>
            {rule ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
