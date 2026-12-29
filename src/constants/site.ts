import type { Metadata } from 'next';

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const definitiveOrigin = process.env.NEXT_PUBLIC_SITE_URL;

export const SITE_ORIGIN = definitiveOrigin || (vercelHost ? `https://${vercelHost}` : 'http://localhost:3004');

/** Spec 066, R13 : aucune page n'est indexée tant que le nom de domaine définitif n'est pas fixé. */
export const PUBLIC_PAGE_ROBOTS: Metadata['robots'] = { index: Boolean(definitiveOrigin), follow: Boolean(definitiveOrigin) };

const SHARED_TITLE = 'TABILO : vos clients commandent depuis leur table';
const SHARED_DESCRIPTION = 'Un QR sur chaque table, sans application à installer. Vous suivez le service et la caisse en direct. Essai gratuit : 3 jours, 10 commandes.';

/** Spec 066, R12 : l'accueil et l'inscription (liens de parrainage) partagent le même aperçu. */
export const SHARED_PREVIEW = {
  description: SHARED_DESCRIPTION,
  robots: PUBLIC_PAGE_ROBOTS,
  openGraph: {
    type: 'website',
    locale: 'fr_FR',
    siteName: 'TABILO',
    title: SHARED_TITLE,
    description: SHARED_DESCRIPTION,
    images: [{ url: '/images/partage.jpg', width: 1200, height: 630, alt: 'Un chevalet QR et la carte du restaurant sur un téléphone' }],
  },
  twitter: { card: 'summary_large_image' },
} satisfies Metadata;
