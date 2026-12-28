import type { PlanFeature, PlanPreview, PlanValues, PlatformPlan, PlatformTenantDetail } from '@/contracts';
import { errorMessage, toHttpError } from '@/services/http';
import { formatMoney } from '@/utils/money';

/** Champs du formulaire, tels que saisis ; une limite vide est illimitée. */
export interface PlanForm {
  name: string;
  price: string;
  establishments: string;
  tables: string;
  staff: string;
  features: PlanFeature[];
}

export const formOf = (plan: PlatformPlan): PlanForm => ({
  name: plan.name,
  price: String(plan.monthlyPriceMinor),
  establishments: plan.limits.establishments === null ? '' : String(plan.limits.establishments),
  tables: plan.limits.tablesPerEstablishment === null ? '' : String(plan.limits.tablesPerEstablishment),
  staff: plan.limits.staffPerEstablishment === null ? '' : String(plan.limits.staffPerEstablishment),
  features: plan.features,
});

export const EMPTY_PLAN_FORM: PlanForm = { name: '', price: '', establishments: '', tables: '', staff: '', features: [] };

const ORIGINAL_COLORS: Record<string, string> = {
  essentiel: 'var(--color-ink-3)',
  pro: 'var(--color-brand)',
  premium: 'var(--color-ink)',
};
/** Spec 053, R9 : des teintes sans sens d'état dans la console ; six, car les forfaits d'origine inutilisés peuvent être supprimés. */
const EXTRA_COLORS = ['var(--color-ready)', 'var(--color-pay)', 'var(--color-message)', 'var(--color-call-ink)', 'var(--color-wait-ink)', 'var(--color-calm-ink)'];

/** La couleur de chaque forfait, donnée par son rang parmi les forfaits créés : la même sur toutes les pages qui listent le catalogue. */
export function planColors(keys: string[]): Map<string, string> {
  const extras = keys.filter((key) => !(key in ORIGINAL_COLORS));
  return new Map(keys.map((key) => [key, ORIGINAL_COLORS[key] ?? EXTRA_COLORS[extras.indexOf(key)]]));
}

const toInteger = (text: string) => Number(text.replace(/\s/g, ''));
const toLimit = (text: string) => (text.trim() === '' ? null : toInteger(text));

/** Les valeurs envoyées à l'API ; l'API reste seule juge de leur validité (spec 051, R2). */
export const valuesOf = (form: PlanForm): PlanValues => ({
  name: form.name.trim(),
  monthlyPriceMinor: toInteger(form.price),
  maxEstablishments: toLimit(form.establishments),
  maxTablesPerEstablishment: toLimit(form.tables),
  maxStaffPerEstablishment: toLimit(form.staff),
  features: form.features,
});

const LIMIT_WORDS: Record<PlanPreview['overLimit'][number]['kind'], string> = {
  establishments: 'établissements',
  tables: 'tables dans un établissement',
  staff: 'membres d’équipe dans un établissement',
};

const accountsWord = (count: number) => `${count} compte${count > 1 ? 's' : ''}`;
const money = (minor: number) => formatMoney(minor, 'XOF');

export interface PreviewLine {
  text: string;
  warning: boolean;
}

/** Spec 051, R8 : l'effet du changement, une ligne par conséquence. */
export function previewLines(preview: PlanPreview, planName: string, labels: Record<PlanFeature, string>): PreviewLine[] {
  const lines: PreviewLine[] = [];
  const { accounts } = preview;
  if (preview.price.before !== preview.price.after) {
    lines.push({
      text: `Prix : ${money(preview.price.before)} → ${money(preview.price.after)} par mois. Les reçus déjà émis ne changent pas ; le nouveau prix vaut pour le prochain paiement.`,
      warning: preview.price.after > preview.price.before && accounts > 0,
    });
  }
  for (const limit of preview.overLimit) {
    lines.push(
      limit.accounts === 0
        ? { text: `Aucun compte n’a plus de ${limit.max} ${LIMIT_WORDS[limit.kind]}.`, warning: false }
        : { text: `${accountsWord(limit.accounts)} ${limit.accounts > 1 ? 'ont' : 'a'} plus de ${limit.max} ${LIMIT_WORDS[limit.kind]} : rien n’est supprimé, mais ils ne pourront plus en créer.`, warning: true },
    );
  }
  for (const feature of preview.featuresAdded) lines.push({ text: `${accountsWord(accounts)} ${planName} gagne${accounts > 1 ? 'nt' : ''} : ${labels[feature]}.`, warning: false });
  for (const feature of preview.featuresRemoved) {
    lines.push({ text: `${accountsWord(accounts)} ${planName} perd${accounts > 1 ? 'ent' : ''} : ${labels[feature]}. Ce qui est déjà créé reste visible côté client.`, warning: accounts > 0 });
  }
  if (lines.length === 0) lines.push({ text: 'Aucun compte ne gagne ni ne perd de droits.', warning: false });
  return lines;
}

/** Spec 065, R15 : ce qu'un compte perd ou gagne en changeant de formule. */
export function planChangeLines(from: PlatformPlan, to: PlatformPlan, usage: PlatformTenantDetail['usage'], labels: Record<PlanFeature, string>): PreviewLine[] {
  const limits = [
    { word: LIMIT_WORDS.establishments, used: usage?.establishments ?? 0, max: to.limits.establishments },
    { word: LIMIT_WORDS.tables, used: usage?.maxTables ?? 0, max: to.limits.tablesPerEstablishment },
    { word: LIMIT_WORDS.staff, used: usage?.maxStaff ?? 0, max: to.limits.staffPerEstablishment },
  ];
  return [
    { text: `Prix : ${money(from.monthlyPriceMinor)} → ${money(to.monthlyPriceMinor)} par mois, au prochain paiement.`, warning: false },
    ...limits
      .filter(({ used, max }) => max !== null && used > max)
      .map(({ word, used, max }) => ({ text: `${used} ${word}, ${max} permis : rien n’est supprimé, mais il ne pourra plus en créer.`, warning: true })),
    ...from.features.filter((feature) => !to.features.includes(feature)).map((feature) => ({ text: `Il perd : ${labels[feature]}.`, warning: true })),
    ...to.features.filter((feature) => !from.features.includes(feature)).map((feature) => ({ text: `Il gagne : ${labels[feature]}.`, warning: false })),
  ];
}

/** CA-051-08 : une saisie refusée désigne le ou les champs en cause, pas seulement « Données invalides ». */
export function planErrorMessage(failure: unknown): string {
  const { code, details } = toHttpError(failure);
  if (code === 'VALIDATION_FAILED' && Array.isArray(details) && details.length > 0) return details.join(' ');
  return errorMessage(failure);
}
