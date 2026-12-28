import type { MenuCategory, ServiceMode, ServiceRequest } from '@/contracts';
import type { RequestAction } from '@/services/api';
import type { Viewer } from '@/components/pages/requests/capabilities';
import type { SlideTone } from '@/components/ui/slide-to-confirm';

/** Couleur de la barre à glisser : violet « prête », sombre « régler », vert « servir » (specs 025 et 026). */
export function slideTone(action: RequestAction): SlideTone {
  if (action === 'ready') return 'ready';
  if (action === 'settle' || action === 'settle-bill') return 'ink';
  return 'done';
}

/**
 * Spec 007 : étapes d'une commande en cours. « Prêtes » n'existe qu'avec une cuisine séparée.
 * Spec 026, R2 : une commande servie et non réglée reste « À régler ».
 */
export type OrderColumn = 'collect' | 'todo' | 'preparing' | 'ready' | 'unpaid';

export const COLUMN_LABELS: Record<OrderColumn, string> = {
  // Spec 030, R7 : « Caisse d'abord », commandes à encaisser avant la préparation.
  collect: 'À encaisser',
  todo: 'À préparer',
  preparing: 'En préparation',
  ready: 'Prêtes',
  unpaid: 'À régler',
};

export function columnsFor(separateKitchen: boolean, mode: ServiceMode = 'serve_then_pay'): OrderColumn[] {
  const columns: OrderColumn[] = separateKitchen ? ['todo', 'preparing', 'ready', 'unpaid'] : ['todo', 'preparing', 'unpaid'];
  return mode === 'pay_first' ? ['collect', ...columns] : columns;
}

/** Spec 026, R1 : commande servie et pas encore réglée. */
export function isUnpaid(request: Pick<ServiceRequest, 'status' | 'type' | 'paidAt'>): boolean {
  return request.status === 'resolved' && request.type?.kind === 'order' && !request.paidAt;
}

/** Spec 007, R2 : seulement les commandes passées depuis la carte, pas les appels. */
export function isOrder(request: Pick<ServiceRequest, 'type'>): boolean {
  return request.type.kind === 'order';
}

export function columnOf(request: Pick<ServiceRequest, 'status'> & Partial<Pick<ServiceRequest, 'paidAt'>>): OrderColumn | null {
  switch (request.status) {
    case 'awaiting_payment':
      return 'collect';
    case 'pending':
    case 'assigned':
    case 'accepted':
      return 'todo';
    case 'in_progress':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'resolved':
      return request.paidAt ? null : 'unpaid';
    default:
      return null;
  }
}

/** Spec 060, R1 : eau, addition et demandes de service ; appels et messages ont leur propre affichage (spec 029). */
export function serviceDemands(requests: ServiceRequest[]): ServiceRequest[] {
  return requests
    .filter((request) => request.type.kind === 'service' || request.type.kind === 'bill')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Spec 062, R12 : commandes et demandes que personne n'a prises ; appels et messages s'affichent déjà sur toutes les pages. */
export function countToTake(requests: Pick<ServiceRequest, 'type' | 'assignee'>[]): number {
  return requests.filter((request) => !request.assignee && ['order', 'service', 'bill'].includes(request.type.kind)).length;
}

/** Commandes actives rangées par étape, la plus récente en premier (spec 048, R3) : sert aux compteurs du filtre « État ». */
export function groupOrders(requests: ServiceRequest[], separateKitchen: boolean): Record<OrderColumn, ServiceRequest[]> {
  const groups: Record<OrderColumn, ServiceRequest[]> = { collect: [], todo: [], preparing: [], ready: [], unpaid: [] };
  // Spec 030 : une commande en cours peut être à la fois active et à régler ; elle n'apparaît qu'une fois.
  const seen = new Set<string>();
  requests
    .filter((request) => isOrder(request) && !seen.has(request.id) && seen.add(request.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .forEach((request) => {
      const column = columnOf(request);
      // Réglage désactivé après coup : une commande déjà prête reste visible, avec « Servie ».
      if (column === 'ready' && !separateKitchen) groups.preparing.push(request);
      else if (column) groups[column].push(request);
    });
  return groups;
}

/** Spec 062, R4 : noir pour prendre et régler ; violet « prête », vert « servie ». */
export type StepTone = 'violet' | 'green' | 'ink';

export interface OrderStep {
  action: RequestAction;
  label: 'Accepter' | 'Préparation' | 'Glisser : prête' | 'Glisser pour servir' | 'Glisser pour régler' | 'Glisser · Encaissé';
  tone: StepTone;
  /** Spec 025, R3 à R5 : « prête » et « servie » se glissent ; un toucher ne suffit pas. */
  gesture: 'tap' | 'slide';
}

const ACCEPT: OrderStep = { action: 'prepare', label: 'Accepter', tone: 'ink', gesture: 'tap' };
const SERVE: OrderStep = { action: 'resolve', label: 'Glisser pour servir', tone: 'green', gesture: 'slide' };

/**
 * Étape suivante d'une commande, la même sur l'écran « Commandes » et sur les cartes de « Service » (spec 025).
 * « Accepter » accepte et démarre en un geste (R1) ; une commande déjà acceptée se démarre par « Préparation » (R2).
 */
export function nextStep(request: ServiceRequest, separateKitchen: boolean, viewer: Viewer): OrderStep | null {
  if (!viewer.can('requests.handle')) return null;
  const mine = request.assignee?.id === viewer.id;
  const supervise = viewer.can('requests.assign');
  switch (request.status) {
    case 'awaiting_payment':
      // Spec 030, R7 : encaisser lance la préparation.
      return { action: 'settle', label: 'Glisser · Encaissé', tone: 'ink', gesture: 'slide' };
    case 'pending':
      return ACCEPT;
    case 'assigned':
      // Déjà prise par un autre : le serveur répondrait « Déjà prise par … ».
      return mine ? ACCEPT : null;
    case 'accepted':
      return mine || supervise ? { action: 'start', label: 'Préparation', tone: 'ink', gesture: 'tap' } : null;
    case 'in_progress':
      // Spec 030 : partie en préparation sans personne affectée (encaissée, ou lancée tout de suite), elle est à toute l'équipe.
      if (!mine && !supervise && request.assignee) return null;
      return separateKitchen ? { action: 'ready', label: 'Glisser : prête', tone: 'violet', gesture: 'slide' } : SERVE;
    case 'ready':
      // Le serveur qui sert n'est pas forcément celui qui a préparé.
      return SERVE;
    case 'resolved':
      // Spec 026, R2 : n'importe quel membre qui traite les demandes encaisse.
      return isUnpaid(request) ? { action: 'settle', label: 'Glisser pour régler', tone: 'ink', gesture: 'slide' } : null;
    default:
      return null;
  }
}

export interface DishImage {
  imageId: string | null;
  icon: string;
}

export function dishImages(menu: MenuCategory[] | undefined): Map<string, DishImage> {
  const map = new Map<string, DishImage>();
  (menu ?? []).forEach((category) =>
    category.items.forEach((item) => map.set(item.id, { imageId: item.imageId ?? category.imageId, icon: category.icon })),
  );
  return map;
}

/** Minuit, heure de l'appareil : début de l'onglet « Servies » (R10). */
export function startOfToday(now: number): string {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.toISOString();
}

/** Spec 062, R4 : mêmes couleurs que la vue « Tables » ; le rouge est réservé au retard. */
export const COLUMN_STYLE: Record<OrderColumn, string> = {
  collect: 'bg-pay-soft text-pay',
  todo: 'bg-wait text-wait-ink',
  preparing: 'bg-progress-soft text-progress',
  ready: 'bg-ready-soft text-ready',
  unpaid: 'bg-pay-soft text-pay',
};
export const STATUS_PILL: Record<OrderColumn, string> = { collect: 'À encaisser', todo: 'À préparer', preparing: 'En préparation', ready: 'Prête', unpaid: 'Servie · À régler' };

/** Spec 007, R11 : recherche et filtres de l'écran « Commandes ». */
export type WhoFilter = 'all' | 'mine' | 'nobody';

export interface OrderFilters {
  query: string;
  /** Filtre « État » (R11), pour les commandes en cours seulement. */
  status: OrderColumn | 'all';
  areaId: string | 'all';
  who: WhoFilter;
}

export const NO_FILTERS: OrderFilters = { query: '', status: 'all', areaId: 'all', who: 'all' };

export function countFilters(filters: OrderFilters): number {
  return [filters.query.trim() !== '', filters.status !== 'all', filters.areaId !== 'all', filters.who !== 'all'].filter(Boolean).length;
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export function hasFilters(filters: OrderFilters): boolean {
  return countFilters(filters) > 0;
}

export function filterOrders<T extends Pick<ServiceRequest, 'type' | 'table' | 'area' | 'items' | 'note' | 'assignee'>>(
  requests: T[],
  filters: OrderFilters,
  viewerId: string,
): T[] {
  const needle = fold(filters.query);
  return requests.filter((request) => {
    if (filters.areaId !== 'all' && request.area.id !== filters.areaId) return false;
    if (filters.who === 'mine' && request.assignee?.id !== viewerId) return false;
    if (filters.who === 'nobody' && request.assignee) return false;
    if (!needle) return true;
    const content = isOrder(request) ? request.items.map((line) => line.name) : [request.type.label];
    const haystack = fold([request.table.label, ...content, request.note ?? ''].join(' '));
    return haystack.includes(needle);
  });
}

/**
 * Spec 007, R3 (révisée par la spec 048, R3) : une seule grille, toutes étapes mêlées, la plus récente en premier.
 * Le filtre « État » garde seulement l'étape choisie.
 */
export function liveGrid(groups: Record<OrderColumn, ServiceRequest[]>, status: OrderColumn | 'all'): ServiceRequest[] {
  if (status !== 'all') return groups[status];
  return [...groups.collect, ...groups.todo, ...groups.preparing, ...groups.ready, ...groups.unpaid].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
