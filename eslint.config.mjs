import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // Spec 061, R13 : chaque lot de refonte ajoute ses écrans à `files`.
    files: ['src/components/ui/**/*.tsx', 'src/components/pages/{analytics,audit,dashboard,guest,history,marketing,menu,orders,platform,requests,settings,tables,team}/**/*.tsx'],
    // Le récapitulatif s'imprime : ses tailles suivent le papier. Les feux d'artifice sont dessinés sur un canvas, qui ne lit pas les variables CSS.
    ignores: ['src/components/pages/guest/fireworks.tsx', 'src/components/pages/analytics/summary-view.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value=%]', 'TemplateElement[value.raw=%]'].map((node) => ({
          selector: node.replace('%', String.raw`/text-\[\d|shadow-\[|#[0-9a-f]{3,8}\b/i`),
          message: 'Utiliser les jetons de globals.css plutôt qu’une taille, une ombre ou une couleur en dur.',
        })),
      ],
    },
  },
];

export default config;
