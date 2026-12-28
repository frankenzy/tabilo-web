import type { PublicPlan } from '@/components/pages/marketing/marketing-logic';
import type { EventOffer } from '@/contracts';

const API_ORIGIN = process.env.API_PROXY_TARGET || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3090';
const isBuilding = process.env.NEXT_PHASE === 'phase-production-build';

async function fetchPublic<T>(path: string): Promise<T> {
  const response = await fetch(`${API_ORIGIN.replace(/\/$/, '')}/api/v1/${path}`, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`${path} indisponible (${response.status})`);
  return (await response.json()) as T;
}

/** Spec 069, R17 : une API plus ancienne ne connaît pas les pass ; la page s'en passe. */
export const fetchEventOffers = (): Promise<EventOffer[]> => fetchPublic<EventOffer[]>('event-offers').catch(() => []);

/**
 * Spec 066, R6 : en service, une panne remonte jusqu'à Next, qui garde la dernière page réussie.
 * Pendant le build il n'y a pas encore de page à garder : la section propose alors WhatsApp.
 */
export async function fetchPublicPlans(): Promise<PublicPlan[]> {
  try {
    return await fetchPublic<PublicPlan[]>('plans');
  } catch (error) {
    if (isBuilding) return [];
    throw error;
  }
}
