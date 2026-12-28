export interface PublicPlan {
  name: string;
  monthlyPriceMinor: number;
  limits: { establishments: number | null; tablesPerEstablishment: number | null; staffPerEstablishment: number | null };
  features: string[];
}

function quantity(max: number | null, one: string, many: string, unlimited: string): string {
  if (max === null) return unlimited;
  return `${max} ${max === 1 ? one : many}`;
}

export function limitLines({ limits }: PublicPlan): string[] {
  const perEstablishment = limits.establishments === 1 ? '' : ' par établissement';
  return [
    quantity(limits.establishments, 'établissement', 'établissements', 'Établissements illimités'),
    quantity(limits.tablesPerEstablishment, 'table', 'tables', 'Tables illimitées') + (limits.tablesPerEstablishment === null ? '' : perEstablishment),
    quantity(limits.staffPerEstablishment, 'employé', 'employés', 'Employés illimités') + (limits.staffPerEstablishment === null ? '' : perEstablishment),
  ];
}

/** Les modules déjà compris dans la formule précédente ne sont pas répétés. */
export function featureLines(plan: PublicPlan, previous: PublicPlan | undefined): string[] {
  const includesPrevious = previous && previous.features.length > 0 && previous.features.every((feature) => plan.features.includes(feature));
  if (!includesPrevious) return plan.features;
  return [`Tous les modules de ${previous.name}`, ...plan.features.filter((feature) => !previous.features.includes(feature))];
}

export function moduleCount({ features }: PublicPlan): string {
  return features.length === 1 ? '1 module compris' : `${features.length} modules compris`;
}
