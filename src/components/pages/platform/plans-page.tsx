'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Minus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Card, Checkbox, Dialog, DialogActions, ErrorState, FormError, Input, PageHeader, Spinner, Textarea } from '@/components/ui';
import type { PlanFeature, PlanPreview, PlatformPlan, PlatformPlans } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage, toHttpError } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { formOf, planErrorMessage, previewLines, valuesOf, type PlanForm } from './platform-plans-logic';
import { dateFr } from './tenants-page';

export const PLATFORM_PLANS = ['platform', 'plans'] as const;

/** Spec 051 : le catalogue, lu par la page « Forfaits » et le formulaire de paiement d'une fiche compte. */
export function usePlatformPlans() {
  return useQuery({ queryKey: PLATFORM_PLANS, queryFn: platformApi.plans });
}

const money = (minor: number) => formatMoney(minor, 'XOF');
const limitText = (value: number | null) => (value === null ? 'Illimité' : String(value));

/** Spec 051, P1 : les trois formules côte à côte. */
export function PlansPage() {
  const query = usePlatformPlans();
  const [editing, setEditing] = useState<PlatformPlan | null>(null);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const labels = Object.fromEntries(query.data.features.map((feature) => [feature.key, feature.label])) as Record<PlanFeature, string>;

  return (
    <>
      <PageHeader title="Forfaits" description="Prix, limites et modules de chaque formule. Un changement s’applique à tous les comptes de la formule." />
      <div className="grid gap-4 lg:grid-cols-3">
        {query.data.plans.map((plan) => (
          <PlanCard key={plan.key} plan={plan} catalog={query.data} onEdit={() => setEditing(plan)} />
        ))}
      </div>
      {editing && <EditPlanDialog plan={editing} catalog={query.data} labels={labels} onClose={() => setEditing(null)} />}
    </>
  );
}

function PlanCard({ plan, catalog, onEdit }: { plan: PlatformPlan; catalog: PlatformPlans; onEdit: () => void }) {
  return (
    <Card className="flex flex-col p-5">
      <h2 className="text-[17px] font-semibold text-ink">{plan.name}</h2>
      <p className="mt-1">
        <span className="tabular text-2xl font-semibold tracking-tight text-ink">{money(plan.monthlyPriceMinor)}</span>
        <span className="text-[13px] text-ink-3"> / mois</span>
      </p>
      <p className="mt-1 text-[13px] text-ink-2">
        {plan.accounts} compte{plan.accounts > 1 ? 's' : ''} · {money(plan.mrrMinor)} de revenu mensuel récurrent
      </p>

      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-3 text-[14px]">
        <dt className="text-ink-2">Établissements</dt>
        <dd className="tabular text-right text-ink">{limitText(plan.limits.establishments)}</dd>
        <dt className="text-ink-2">Tables par établissement</dt>
        <dd className="tabular text-right text-ink">{limitText(plan.limits.tablesPerEstablishment)}</dd>
        <dt className="text-ink-2">Équipe par établissement</dt>
        <dd className="tabular text-right text-ink">{limitText(plan.limits.staffPerEstablishment)}</dd>
      </dl>

      <ul className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3 text-[14px]">
        {catalog.features.map((feature) => {
          const included = plan.features.includes(feature.key);
          return (
            <li key={feature.key} className={`flex items-start gap-2 ${included ? 'text-ink' : 'text-ink-3'}`}>
              {included ? <Check className="mt-0.5 size-4 shrink-0 text-done" aria-label="Compris" /> : <Minus className="mt-0.5 size-4 shrink-0" aria-label="Non compris" />}
              {feature.label}
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <p className="text-[12px] text-ink-3">{plan.updatedAt ? `Modifiée le ${dateFr(plan.updatedAt)}${plan.updatedBy ? ` par ${plan.updatedBy}` : ''}` : 'Valeurs d’origine'}</p>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          Modifier
        </Button>
      </div>
    </Card>
  );
}

/** P2 à P4 : saisir, voir l'effet (R8), donner un motif (R3), enregistrer. */
function EditPlanDialog({ plan, catalog, labels, onClose }: { plan: PlatformPlan; catalog: PlatformPlans; labels: Record<PlanFeature, string>; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PlanForm>(() => formOf(plan));
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<PlanForm>) => setForm((current) => ({ ...current, ...patch }));
  const toggle = (feature: PlanFeature) =>
    set({ features: form.features.includes(feature) ? form.features.filter((key) => key !== feature) : [...form.features, feature] });

  const check = useMutation({
    mutationFn: () => platformApi.previewPlan(plan.key, valuesOf(form)),
    onSuccess: (result) => {
      setError(null);
      setPreview(result);
    },
    onError: (failure) => setError(planErrorMessage(failure)),
  });
  const save = useMutation({
    mutationFn: () => platformApi.updatePlan(plan.key, { ...valuesOf(form), reason: reason.trim(), version: plan.version }),
    onSuccess: (result) => {
      queryClient.setQueryData(PLATFORM_PLANS, result);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] });
      toast.success(`Formule ${result.plans.find((row) => row.key === plan.key)?.name ?? plan.name} enregistrée`);
      onClose();
    },
    onError: (failure) => {
      setError(planErrorMessage(failure));
      if (toHttpError(failure).status === 409) void queryClient.invalidateQueries({ queryKey: PLATFORM_PLANS });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) save.mutate();
    else check.mutate();
  }

  const name = valuesOf(form).name || plan.name;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Modifier ${plan.name}`} description={preview ? 'Vérifiez l’effet du changement, puis donnez un motif.' : undefined}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {preview ? (
          <>
            <ul className="flex flex-col gap-2">
              {previewLines(preview, name, labels).map((line) => (
                <li key={line.text} className={`flex gap-2 rounded-lg px-3 py-2 text-[14px] ${line.warning ? 'bg-wait text-wait-ink' : 'bg-sunken text-ink'}`}>
                  {line.warning && <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
                  {line.text}
                </li>
              ))}
            </ul>
            <Textarea label="Motif" name="reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Offre de lancement Yopougon" autoFocus />
          </>
        ) : (
          <>
            <Input label="Nom" name="name" value={form.name} onChange={(event) => set({ name: event.target.value })} maxLength={30} />
            <Input label="Prix mensuel (F CFA)" name="price" inputMode="numeric" value={form.price} onChange={(event) => set({ price: event.target.value })} />
            <fieldset className="grid grid-cols-3 gap-3">
              <legend className="mb-1.5 text-[13px] text-ink-2">Limites, vide pour illimité</legend>
              <Input label="Établissements" name="establishments" inputMode="numeric" placeholder="Illimité" value={form.establishments} onChange={(event) => set({ establishments: event.target.value })} />
              <Input label="Tables" name="tables" inputMode="numeric" placeholder="Illimité" value={form.tables} onChange={(event) => set({ tables: event.target.value })} />
              <Input label="Équipe" name="staff" inputMode="numeric" placeholder="Illimité" value={form.staff} onChange={(event) => set({ staff: event.target.value })} />
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-[13px] text-ink-2">Modules compris</legend>
              {catalog.features.map((feature) => (
                <Checkbox key={feature.key} label={feature.label} checked={form.features.includes(feature.key)} onChange={() => toggle(feature.key)} />
              ))}
            </fieldset>
          </>
        )}
        <FormError message={error} />
        <DialogActions>
          {preview ? (
            <Button type="button" variant="ghost" onClick={() => setPreview(null)}>
              Retour
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={onClose}>
              Annuler
            </Button>
          )}
          <Button type="submit" loading={check.isPending || save.isPending}>
            {preview ? 'Enregistrer' : 'Voir l’effet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
