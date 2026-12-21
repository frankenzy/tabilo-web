'use client';

import { useQuery } from '@tanstack/react-query';
import { brandOf } from '@/constants/branding';
import type { Establishment } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { establishmentApi, menuImageUrl } from '@/services/api';
import { initials, type QrCardContent, type QrDesign, type QrStyle } from '@/utils/qr';

/** Spec 058, R3 : au-delà, le numéro ne tient pas au centre sans casser la lecture. */
const TABLE_IN_CENTER_MAX = 4;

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

type QrSettings = Pick<Establishment, 'brandColor' | 'qrStyle' | 'qrCenter'> & { name: string };

/** Spec 058, R3 : numéro trop long → logo ; sans logo, ou s'il ne se charge pas → initiales. */
export function qrDesignOf(settings: QrSettings, logoDataUrl: string | undefined, tableLabel: string): QrDesign {
  const brand = brandOf(settings.brandColor);
  const center = settings.qrCenter ?? 'table';
  const tableFits = tableLabel.length <= TABLE_IN_CENTER_MAX;
  return {
    style: (settings.qrStyle ?? 'dots') as QrStyle,
    color: brand.brand,
    colorDeep: brand.strong,
    center:
      center === 'table' && tableFits
        ? { text: tableLabel }
        : center !== 'letters' && logoDataUrl
          ? { logoDataUrl }
          : { text: initials(settings.name) },
  };
}

export function qrCardOf(settings: QrSettings, logoDataUrl: string | undefined, tableLabel: string): QrCardContent {
  return { name: settings.name, tableLabel, background: brandOf(settings.brandColor).soft, logoDataUrl };
}

/** Réglages enregistrés de l'établissement, prêts à dessiner le QR et la carte de chaque table. */
export function useQrDesign() {
  const establishmentId = useEstablishmentId();
  const establishment = useQuery({ queryKey: estKey(establishmentId, 'establishment'), queryFn: () => establishmentApi.get(establishmentId) });
  const data = establishment.data;
  const logo = useLogoDataUrl(data?.logoImageId ?? null);
  if (!data || (data.logoImageId && logo.isPending)) return undefined;
  return {
    designFor: (tableLabel: string) => qrDesignOf(data, logo.data, tableLabel),
    cardFor: (tableLabel: string) => qrCardOf(data, logo.data, tableLabel),
  };
}
