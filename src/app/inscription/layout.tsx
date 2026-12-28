import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SHARED_PREVIEW } from '@/constants/site';

export const metadata: Metadata = { ...SHARED_PREVIEW, title: 'Créer mon établissement' };

export default function SignupLayout({ children }: { children: ReactNode }) {
  return children;
}
