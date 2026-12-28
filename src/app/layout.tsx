import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE_ORIGIN } from '@/constants/site';
import { geistMono, geistSans } from './fonts';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'TABILO', template: '%s · TABILO' },
  description: 'Gestion et supervision des demandes de service en salle.',
  applicationName: 'TABILO',
  appleWebApp: { capable: true, title: 'TABILO', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#f7f5f1',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Des extensions (correcteurs, traducteurs) ajoutent leurs attributs sur <html> et <body> avant React.
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
