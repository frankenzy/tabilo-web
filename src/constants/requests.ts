import {
  Accessibility, Baby, Bell, Coffee, Droplet, Flame, IceCreamCone, LifeBuoy, MessageCircle, Receipt,
  ShoppingBag, Sparkles, Utensils, Wine, type LucideIcon,
} from 'lucide-react';
import type { RequestStatus } from '@/contracts';

/** Les clés sont celles acceptées par l'API. */
export const REQUEST_ICONS: Record<string, LucideIcon> = {
  bell: Bell,
  droplet: Droplet,
  receipt: Receipt,
  'life-buoy': LifeBuoy,
  'message-circle': MessageCircle,
  utensils: Utensils,
  coffee: Coffee,
  'ice-cream': IceCreamCone,
  wine: Wine,
  sparkles: Sparkles,
  baby: Baby,
  accessibility: Accessibility,
  flame: Flame,
  'shopping-bag': ShoppingBag,
};

export const ICON_LABELS: Record<string, string> = {
  bell: 'Cloche', droplet: 'Eau', receipt: 'Addition', 'life-buoy': 'Assistance', 'message-circle': 'Message',
  utensils: 'Couverts', coffee: 'Café', 'ice-cream': 'Glace', wine: 'Vin', sparkles: 'Nettoyage', baby: 'Enfant',
  accessibility: 'Accessibilité', flame: 'Urgent', 'shopping-bag': 'À emporter',
};

export function requestIcon(key: string): LucideIcon {
  return REQUEST_ICONS[key] ?? Bell;
}

export const STATUS_LABELS: Record<RequestStatus, string> = {
  awaiting_payment: 'À encaisser',
  pending: 'En attente',
  assigned: 'Affectée',
  accepted: 'Acceptée',
  in_progress: 'En cours',
  ready: 'Prête',
  resolved: 'Résolue',
  cancelled: 'Annulée',
};

export const STATUS_TONE: Record<RequestStatus, 'neutral' | 'wait' | 'progress' | 'done' | 'muted'> = {
  awaiting_payment: 'wait',
  pending: 'wait',
  assigned: 'wait',
  accepted: 'progress',
  in_progress: 'progress',
  ready: 'done',
  resolved: 'done',
  cancelled: 'muted',
};

export const EVENT_LABELS: Record<string, string> = {
  'request.created': 'Demande créée',
  'request.assigned': 'Affectée',
  'request.accepted': 'Acceptée',
  'request.started': 'Traitement commencé',
  'request.ready': 'Commande prête',
  'request.resolved': 'Résolue',
  'request.cancelled': 'Annulée',
  'request.transferred': 'Transférée',
  'request.released': 'Remise en attente',
  'request.escalated': 'Escaladée',
  'request.escalation_acknowledged': 'Escalade acquittée',
  // Spec 026 : commande servie réglée.
  'request.paid': 'Réglée',
};

export const AUDIT_LABELS: Record<string, string> = {
  'tenant.registered': 'Compte créé',
  'auth.login': 'Connexion',
  'auth.password_changed': 'Mot de passe modifié',
  'security.login_failed': 'Échec de connexion',
  'security.login_locked': 'Connexion sur compte verrouillé',
  'security.account_locked': 'Compte verrouillé',
  'security.refresh_token_reuse': 'Session compromise révoquée',
  'security.permission_denied': 'Accès refusé',
  'establishment.created': 'Établissement créé',
  'establishment.updated': 'Établissement modifié',
  'area.created': 'Zone créée',
  'area.updated': 'Zone modifiée',
  'area.archived': 'Zone archivée',
  'table.created': 'Table créée',
  'table.updated': 'Table modifiée',
  'table.archived': 'Table archivée',
  'qr.regenerated': 'QR code régénéré',
  'sessions.closed': 'Sessions de table fermées',
  'request_type.created': 'Type de demande créé',
  'request_type.updated': 'Type de demande modifié',
  'request_type.archived': 'Type de demande archivé',
  'staff.created': 'Membre ajouté',
  'staff.updated': 'Membre modifié',
  'role.created': 'Rôle créé',
  'role.updated': 'Rôle modifié',
  'role.deleted': 'Rôle supprimé',
  'escalation_rule.created': "Règle d'escalade créée",
  'escalation_rule.updated': "Règle d'escalade modifiée",
  'escalation_rule.archived': "Règle d'escalade archivée",
  'auth.password_reset': 'Mot de passe réinitialisé',
  'event_pass.requested': 'Pass d’événement demandé',
  'event_pass.selection_changed': 'Tables et équipe de l’événement choisies',
  'legal.terms_accepted': 'Conditions d’utilisation acceptées',
  'subscription.state_changed': 'État de l’abonnement modifié',
  'privacy.exported': 'Données exportées',
  'analytics.exported': 'Ventes exportées',
  'menu_category.created': 'Rubrique créée',
  'menu_category.updated': 'Rubrique modifiée',
  'menu_category.archived': 'Rubrique supprimée',
  'menu_category.reordered': 'Rubriques réorganisées',
  'menu_category.image_updated': 'Photo de rubrique modifiée',
  'menu_category.image_removed': 'Photo de rubrique retirée',
  'menu_item.created': 'Article créé',
  'menu_item.updated': 'Article modifié',
  'menu_item.archived': 'Article retiré de la carte',
  'menu_item.reordered': 'Articles réorganisés',
  'menu_item.image_updated': 'Photo d’article modifiée',
  'menu_item.image_removed': 'Photo d’article retirée',
  'menu_bundle.created': 'Formule créée',
  'order_line.offered': 'Article offert',
  'order_line.unoffered': 'Article offert annulé',
  'receipt.created': 'Reçu créé',
  'unpaid_alert.resolved': 'Alerte de départ traitée',
  'session.left': 'Client parti',
  'qr.printed': 'QR codes imprimés',
  'staff.permissions_updated': 'Permissions d’un membre modifiées',
  'loyalty.program_saved': 'Carte de fidélité modifiée',
  'loyalty.prize_created': 'Cadeau ajouté',
  'loyalty.prize_updated': 'Cadeau modifié',
  'loyalty.prize_archived': 'Cadeau retiré',
  'loyalty.gift_unlocked': 'Cadeau gagné par un client',
  'loyalty.gift_revealed': 'Cadeau déballé par un client',
  'loyalty.gift_requested': 'Cadeau demandé par un client',
  'loyalty.gift_validated': 'Cadeau remis',
  'loyalty.gift_unavailable': 'Aucun cadeau disponible',
  'loyalty.reward_requested': 'Récompense demandée par un client',
  'loyalty.reward_validated': 'Récompense remise',
};

/** Spec 064, R29 : jamais de code à l'écran. */
export function auditLabel(action: string): string {
  return AUDIT_LABELS[action] ?? 'Autre action';
}
