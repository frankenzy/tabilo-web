import {
  Armchair, BarChart3, BookOpen, CalendarClock, CookingPot, CreditCard, History, LayoutDashboard, ScrollText, Settings, Users, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  anyOf: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/app/dashboard', label: 'Tableau de bord', short: 'Accueil', icon: LayoutDashboard, anyOf: ['analytics.read'] },
  { href: '/app/tables', label: 'Tables', icon: Armchair, anyOf: ['analytics.read'] },
  { href: '/app/commandes', label: 'Commandes', icon: CookingPot, anyOf: ['requests.handle'] },
  { href: '/app/carte', label: 'Menus', icon: BookOpen, anyOf: ['requests.read'] },
  { href: '/app/equipe', label: 'Employés', icon: Users, anyOf: ['staff.manage'] },
  { href: '/app/statistiques', label: 'Rapport', icon: BarChart3, anyOf: ['analytics.read'] },
  { href: '/app/parametres', label: 'Paramètres', icon: Settings, anyOf: ['establishment.update', 'request_types.manage', 'escalation.manage'] },
  { href: '/app/demandes', label: 'Historique', icon: History, anyOf: ['requests.read'] },
  { href: '/app/journal', label: 'Journal', icon: ScrollText, anyOf: ['audit.read'] },
  { href: '/app/evenement', label: 'Événement', icon: CalendarClock, anyOf: ['establishment.update'] },
  // Spec 034, R8 : réservé au propriétaire (seul à détenir « roles.manage »).
  { href: '/app/abonnement', label: 'Abonnement', icon: CreditCard, anyOf: ['roles.manage'] },
];

export function visibleNav(permissions: string[]): NavItem[] {
  return NAV_ITEMS.filter((item) => item.anyOf.some((permission) => permissions.includes(permission)));
}
