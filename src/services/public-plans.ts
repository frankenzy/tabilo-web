import type { PublicPlan } from '@/components/pages/marketing/marketing-logic';

const API_ORIGIN = process.env.API_PROXY_TARGET || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3090';
const isBuilding = process.env.NEXT_PHASE === 'phase-production-build';

/**
 * Spec 066, R6 : en service, une panne remonte jusqu'à Next, qui garde la dernière page réussie.
 * Pendant le build il n'y a pas encore de page à garder : la section propose alors WhatsApp.
 */
export async function fetchPublicPlans(): Promise<PublicPlan[]> {
  try {
    const response = await fetch(`${API_ORIGIN.replace(/\/$/, '')}/api/v1/plans`, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`Formules indisponibles (${response.status})`);
    return (await response.json()) as PublicPlan[];
  } catch (error) {
    if (isBuilding) return [];
    throw error;
  }
}
