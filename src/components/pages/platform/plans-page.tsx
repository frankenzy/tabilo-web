'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Minus, Pencil } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Checkbox, Dialog, DialogActions, ErrorState, FormError, Input, Spinner, Textarea } from '@/components/ui';
import type { PlanFeature, PlanPreview, PlatformPlan, PlatformPlans } from '@/contracts';
import { platformApi } from '@/services/api/platform';
import { errorMessage, toHttpError } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { formatMoney } from '@/utils/money';
import { formOf, planErrorMessage, previewLines, valuesOf, type PlanForm } from './platform-plans-logic';
import { ConsoleHeader, PLAN_COLOR } from './platform-ui';
import { dateFr } from './tenants-page';

export const PLATFORM_PLANS = ['platform', 'plans'] as const;

/** Spec 051 : le catalogue, lu par la page « Forfaits » et le formulaire de paiement d'une fiche compte. */
export function usePlatformPlans() {
  return useQuery({ queryKey: PLATFORM_PLANS, queryFn: platformApi.plans });
}

const money = (minor: number) => formatMoney(minor, 'XOF');

/** Spec 051, P1 : les trois formules côte à côte. */
export function PlansPage() {
  const query = usePlatformPlans();
  const [editing, setEditing] = useState<PlatformPlan | null>(null);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  const labels = Object.fromEntries(query.data.features.map((feature) => [feature.key, feature.label])) as Record<PlanFeature, string>;

  const totalMrr = query.data.plans.reduce((sum, plan) => sum + plan.mrrMinor, 0);

  return (
    <div className="flex flex-col gap-6">
      <ConsoleHeader
        title="Forfaits"
        description="Prix, limites et modules de chaque formule. Un changement s’applique à tous les comptes de la formule."
        aside={
          <p className="text-right">
            <span className="tabular block text-[28px] leading-none font-semibold tracking-[-0.03em] text-ink">{money(totalMrr)}</span>
            <span className="text-[13px] text-ink-3">de revenu mensuel récurrent</span>
          </p>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        {query.data.plans.map((plan) => (
          <PlanCard key={plan.key} plan={plan} catalog={query.data} share={totalMrr > 0 ? plan.mrrMinor / totalMrr : 0} onEdit={() => setEditing(plan)} />
        ))}
      </div>
      {editing && <EditPlanDialog plan={editing} catalog={query.data} labels={labels} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PlanCard({ plan, catalog, share, onEdit }: { plan: PlatformPlan; catalog: PlatformPlans; share: number; onEdit: () => void }) {
  const color = PLAN_COLOR[plan.key];
  return (
    <section className="relative flex flex-col overflow-hidden rounded-[24px] bg-surface p-6 shadow-[0_1px_2px_rgb(27_25_23/0.04)] ring-1 ring-line">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-ink">
          <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />
          {plan.name}
        </h2>
        <span className="tabular rounded-full bg-sunken px-2.5 py-0.5 text-[12px] font-medium text-ink-2">
          {plan.accounts} compte{plan.accounts > 1 ? 's' : ''}
        </span>
      </header>
      <p className="mt-5">
        <span className="tabular text-[34px] leading-none font-semibold tracking-[-0.035em] text-ink">{money(plan.monthlyPriceMinor)}</span>
        <span className="text-[14px] text-ink-3"> / mois</span>
      </p>

      <div className="mt-5">
        <div className="flex justify-between text-[13px]">
          <span className="text-ink-2">Revenu mensuel récurrent</span>
          <span className="tabular font-medium text-ink">{money(plan.mrrMinor)}</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-sunken" role="img" aria-label={`${Math.round(share * 100)} % du revenu mensuel récurrent`}>
          <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: color }} />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-2">
        <Limit label="Étab." value={plan.limits.establishments} />
        <Limit label="Tables" value={plan.limits.tablesPerEstablishment} />
        <Limit label="Équipe" value={plan.limits.staffPerEstablishment} />
      </dl>
      <p className="mt-1.5 text-[12px] text-ink-3">Établissements, puis tables et équipe par établissement</p>

      <ul className="mt-6 mb-6 flex flex-col gap-2.5 text-[14px]">
        {catalog.features.map((feature) => {
          const included = plan.features.includes(feature.key);
          return (
            <li key={feature.key} className={`flex items-start gap-2.5 ${included ? 'text-ink' : 'text-ink-3 line-through decoration-ink-3/40'}`}>
              {included ? (
                <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-done-soft">
                  <Check className="size-3 text-done" strokeWidth={3} aria-label="Compris" />
                </span>
              ) : (
                <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-sunken">
                  <Minus className="size-3" strokeWidth={3} aria-label="Non compris" />
                </span>
              )}
              {feature.label}
            </li>
          );
        })}
      </ul>

      <footer className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[12px] text-ink-3">{plan.updatedAt ? `Modifiée le ${dateFr(plan.updatedAt)}${plan.updatedBy ? ` par ${plan.updatedBy}` : ''}` : 'Valeurs d’origine'}</p>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil className="size-3.5" aria-hidden />
          Modifier
        </Button>
      </footer>
    </section>
  );
}

function Limit({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2.5">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="tabular mt-0.5 text-[16px] font-semibold text-ink">{value === null ? '∞' : value}</dd>
    </div>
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
