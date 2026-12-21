'use client';

import { useQuery } from '@tanstack/react-query';
import { brandOf } from '@/constants/branding';
import type { Establishment } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { establishmentApi, menuImageUrl } from '@/services/api';
import { initials, type QrDesign, type QrStyle } from '@/utils/qr';

async function imageDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Logo indisponible (${response.status})`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Le logo est intégré au SVG en URL data : une image externe ne se charge pas dans un SVG affiché par <img> ni à l'export PNG. */
export function useLogoDataUrl(logoImageId: string | null) {
  return useQuery({
    queryKey: ['logo-data-url', logoImageId],
    queryFn: () => imageDataUrl(menuImageUrl(logoImageId as string)),
    enabled: Boolean(logoImageId),
    staleTime: Infinity,
  });
}

/** Spec 058, R3 : sans logo, ou s'il ne se charge pas, le centre porte les initiales. */
export function qrDesignOf(settings: { name: string; brandColor?: string; qrStyle?: string; qrCenter?: string }, logoDataUrl: string | undefined): QrDesign {
  return {
    style: (settings.qrStyle ?? 'dots') as QrStyle,
    color: brandOf(settings.brandColor).brand,
    center: settings.qrCenter !== 'letters' && logoDataUrl ? { logoDataUrl } : { letters: initials(settings.name) },
  };
}

export function useQrDesign(): QrDesign | undefined {
  const establishmentId = useEstablishmentId();
  const establishment = useQuery({ queryKey: estKey(establishmentId, 'establishment'), queryFn: () => establishmentApi.get(establishmentId) });
  const data: Establishment | undefined = establishment.data;
  const logoImageId = data?.qrCenter === 'letters' ? null : (data?.logoImageId ?? null);
  const logo = useLogoDataUrl(logoImageId);
  if (!data || (logoImageId && logo.isPending)) return undefined;
  return qrDesignOf(data, logo.data);
}
