'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { accountBanner, whatsappLink } from '@/components/pages/subscription/subscription-logic';
import { useAccount } from '@/hooks/use-account';
import { authApi } from '@/services/api';
import { cn } from '@/lib/utils';
import { useMembership } from '@/stores/auth.store';
import { EventBanner } from './event-banner';

/** Pages encore ouvertes quand le compte est suspendu (spec 035, R6 ; spec 070, R4). */
const OPEN_WHEN_SUSPENDED = ['/app/abonnement', '/app/evenement', '/app/compte'];

/**
 * Spec 035, R5 et R6 : bandeau d'échéance en tête de l'espace pro, et, compte suspendu,
 * retour à la page « Abonnement ».
 */
export function AccountBanner() {
  const account = useAccount();
  const owner = useMembership()?.role.key === 'owner';
  const pathname = usePathname();
  const router = useRouter();
  // Le profil n'est lu qu'à l'ouverture : pendant l'essai, le compte des commandes doit suivre le service.
  const { data: live } = useQuery({ queryKey: ['me', 'trial'], queryFn: authApi.me, enabled: Boolean(account?.trialOrders), refetchInterval: 60_000 });
  const suspended = account?.state === 'suspended' && !account.eventMode;

  useEffect(() => {
    if (suspended && !OPEN_WHEN_SUSPENDED.some((path) => pathname.startsWith(path))) router.replace('/app/abonnement');
  }, [suspended, pathname, router]);

  if (account?.eventMode) return <EventBanner />;
  const banner = accountBanner(live?.account ?? account, owner, Date.now());
  if (!banner || !account) return null;
  const Icon = banner.tone === 'danger' ? AlertTriangle : Clock;
  return (
    <div
      role="status"
      className={cn(
        'no-print mx-3 mt-3 flex items-center gap-x-2 gap-y-1 rounded-2xl px-3 py-2 text-xs sm:px-4 sm:text-sm lg:mx-8',
        owner && 'flex-wrap',
        banner.tone === 'danger' ? 'bg-late text-white' : 'bg-wait text-wait-ink',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="font-semibold">{banner.title}</span>
      {owner && (
        <>
          <a href={whatsappLink(account.contact)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            WhatsApp {account.contact}
          </a>
          {!pathname.startsWith('/app/abonnement') && (
            <Link href="/app/abonnement" className="underline underline-offset-4">
              Voir mon abonnement
            </Link>
          )}
        </>
      )}
    </div>
  );
}
