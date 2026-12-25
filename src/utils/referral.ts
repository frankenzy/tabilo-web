import { z } from 'zod';

const DAY_MS = 86_400_000;
const STORAGE_KEY = 'tabilo.referral';
export const DEFAULT_LINK_MEMORY_DAYS = 30;

const rememberedLinkSchema = z.object({ code: z.string(), savedAt: z.number(), expiresAt: z.number() });
export type RememberedLink = z.infer<typeof rememberedLinkSchema>;

export interface ReferralEntry {
  referralCode: string;
  referralSource: 'link' | 'typed_code';
}

/** Même arrondi que l'API : au franc inférieur. */
export const rateOf = (amountMinor: number, rateBps: number) => Math.floor((amountMinor * rateBps) / 10_000);

export const percent = (bps: number) => `${(bps / 100).toLocaleString('fr-FR')} %`;

export const normalizeCode = (value: string) => value.trim().toUpperCase();

/** Spec 059, R3 : le dernier lien cliqué, 30 jours au plus. Le stockage peut être refusé (navigation privée). */
export function rememberLink(code: string, now = Date.now()): void {
  store({ code: normalizeCode(code), savedAt: now, expiresAt: now + DEFAULT_LINK_MEMORY_DAYS * DAY_MS });
}

export function applyLinkMemory(link: RememberedLink, linkMemoryDays: number): void {
  store({ ...link, expiresAt: link.savedAt + linkMemoryDays * DAY_MS });
}

export function rememberedLink(now = Date.now()): RememberedLink | null {
  try {
    const parsed = rememberedLinkSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    return parsed.success && parsed.data.expiresAt > now ? parsed.data : null;
  } catch {
    return null;
  }
}

/** R3 : un code tapé passe avant un lien cliqué. */
export function referralEntry(typed: string, link: RememberedLink | null): ReferralEntry | null {
  const referralCode = normalizeCode(typed);
  if (!referralCode) return null;
  return { referralCode, referralSource: link?.code === referralCode ? 'link' : 'typed_code' };
}

export function forgetLink(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

function store(link: RememberedLink): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(link));
  } catch {
    return;
  }
}
