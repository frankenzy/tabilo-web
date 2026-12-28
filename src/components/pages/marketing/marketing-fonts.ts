import localFont from 'next/font/local';

/**
 * Hors de `app/fonts.ts` : une police déclarée là-bas serait préchargée sur toutes les pages.
 * Réduite aux lettres d'un titre français, sans chiffres ni B, F, G, H, J, K, W, X, Y, Z majuscules, pour rester sous les 300 Ko de la spec 066.
 */
export const geistSerif = localFont({ src: '../../../assets/fonts/geist-serif-latin.woff2', weight: '400', adjustFontFallback: 'Times New Roman' });
