import type {
  AppNotification, Area, AuditEntry, LoyaltyPrize, LoyaltyProgram, LoyaltyRedemption, EscalationRule, Establishment, LiveOverview, Me, MenuCategory, MenuItem, Page, QrCode, SalesOverview, SalesPeriod, TableOccupation, TablesOverview, Timeline, TimelineQuery,
  OptionSale, OrderReceipt, Receipt, ReceiptLink, ReferralCodeCheck, Report, RequestType, SalesSummary, Role, ServiceRequest, ServiceRequestDetail, StaffMember, EventPassOverview, EventPassState, SubscriptionOverview, Table, UnpaidAlert, UnpaidAlertResolution, WrittenOff,
} from '@/contracts';
import { API_BASE, http, httpAuth, httpGuest } from '@/services/http';
import { setAccessToken } from '@/services/auth/auth-token';

/** Un fichier, une fonction par opération : les composants n'appellent jamais axios. */

type Tokens = { accessToken: string; expiresIn: number };
const est = (id: string) => `/establishments/${id}`;
const data = <T>(promise: Promise<{ data: T }>): Promise<T> => promise.then((response) => response.data);

export const authApi = {
  async login(body: { email: string; password: string }): Promise<void> {
    setAccessToken((await data(httpAuth.post<Tokens>('/auth/login', body))).accessToken);
  },
  async register(body: Record<string, string | boolean>): Promise<void> {
    setAccessToken((await data(httpAuth.post<Tokens>('/auth/register', body))).accessToken);
  },
  async logout(): Promise<void> {
    try {
      await httpAuth.post('/auth/logout');
    } finally {
      setAccessToken(null);
    }
  },
  me: () => data(http.get<Me>('/auth/me')),
  updateProfile: (body: { phone: string }) => data(http.patch<Me>('/auth/me', body)),
  async changePassword(body: { currentPassword: string; newPassword: string }): Promise<void> {
    const response = await http.post<Tokens>('/auth/change-password', body, { withCredentials: true });
    setAccessToken(response.data.accessToken);
  },
  /** Spec 036, R5 : nouveau mot de passe avec le lien donné par TABILO. */
  resetPassword: (body: { token: string; password: string }) => httpAuth.post('/auth/reset-password', body),
  checkReferralCode: (code: string) => data(httpGuest.get<ReferralCodeCheck>(`/referral-codes/${encodeURIComponent(code)}`)),
};

export interface RequestFilters {
  scope?: 'active' | 'closed' | 'unpaid' | 'all';
  status?: string;
  areaId?: string;
  requestTypeId?: string;
  assigneeId?: string;
  late?: boolean;
  escalated?: boolean;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

const clean = (params: object) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== '' && value !== false));

export const requestsApi = {
  list: (e: string, filters: RequestFilters = {}) =>
    data(http.get<Page<ServiceRequest>>(`${est(e)}/requests`, { params: clean(filters) })),
  get: (e: string, id: string) => data(http.get<ServiceRequestDetail>(`${est(e)}/requests/${id}`)),
  /** Spec 026, R4 : régler toutes les commandes servies non réglées de l'occupation d'une table. */
  settleTable: (e: string, tableId: string) =>
    data(http.post<SettleResult>(`${est(e)}/requests/settle-table`, { tableId })),
  /** Spec 027, R3 : régler un client (sa session). */
  settleSession: (e: string, sessionId: string) =>
    data(http.post<SettleResult>(`${est(e)}/requests/settle-session`, { sessionId })),
  /** Spec 049 : « settle » et « settle-bill » renvoient en plus les reçus créés. */
  act: (e: string, id: string, action: RequestAction, body: object = {}) =>
    data(http.post<ServiceRequest & { receipts?: OrderReceipt[] }>(`${est(e)}/requests/${id}/${action}`, body)),
  /** Spec 033 : offrir une ligne, ou retirer le cadeau. */
  offerLine: (e: string, id: string, itemId: string, offered: boolean) =>
    data(
      offered
        ? http.post<ServiceRequest>(`${est(e)}/requests/${id}/items/${itemId}/offer`, {})
        : http.delete<ServiceRequest>(`${est(e)}/requests/${id}/items/${itemId}/offer`),
    ),
};

/** Spec 049, R1 : un règlement renvoie les reçus qu'il a créés. */
export interface SettleResult {
  settled: number;
  amountMinor: number;
  receipts: OrderReceipt[];
}

/** Spec 049, R11 : retrouver un reçu, rouvrir un lien de 60 minutes. */
export const receiptsApi = {
  byNumber: (e: string, number: string) => data(http.get<OrderReceipt>(`${est(e)}/receipts`, { params: { number } })),
  byRequest: (e: string, requestId: string) => data(http.get<OrderReceipt>(`${est(e)}/receipts/by-request/${requestId}`)),
  link: (e: string, id: string) => data(http.post<ReceiptLink>(`${est(e)}/receipts/${id}/link`, {})),
};

export type RequestAction =
  | 'accept' | 'start' | 'resolve' | 'release' | 'transfer' | 'assign' | 'cancel' | 'acknowledge-escalation'
  // Spec 007 : préparer (accepter + démarrer) et signaler prête.
  | 'prepare' | 'ready'
  // Spec 026 : régler une commande servie.
  | 'settle'
  // Spec 028 : régler le client d'une demande d'addition.
  | 'settle-bill';

export const floorApi = {
  overview: (e: string) => data(http.get<Area[]>(`${est(e)}/floor`)),
  tablesOverview: (e: string) => data(http.get<TablesOverview>(`${est(e)}/tables/overview`)),
  occupation: (e: string, tableId: string) => data(http.get<TableOccupation>(`${est(e)}/tables/${tableId}/occupation`)),
  createArea: (e: string, body: { name: string }) => data(http.post(`${est(e)}/areas`, body)),
  updateArea: (e: string, id: string, body: { name?: string }) => data(http.patch(`${est(e)}/areas/${id}`, body)),
  archiveArea: (e: string, id: string) => data(http.delete(`${est(e)}/areas/${id}`)),
  createTable: (e: string, body: { areaId: string; label: string; seats: number }) =>
    data(http.post<Table>(`${est(e)}/tables`, body)),
  updateTable: (e: string, id: string, body: { areaId?: string; label?: string; seats?: number }) =>
    data(http.patch<Table>(`${est(e)}/tables/${id}`, body)),
  archiveTable: (e: string, id: string) => data(http.delete(`${est(e)}/tables/${id}`)),
  qrCodes: (e: string) => data(http.get<QrCode[]>(`${est(e)}/qr-codes`)),
  /** Spec 042, R5 : marquer imprimés les QR des tables. */
  markQrPrinted: (e: string, tableIds: string[]) => data(http.post<{ printed: number }>(`${est(e)}/qr-codes/printed`, { tableIds })),
  regenerateQr: (e: string, tableId: string) => data(http.post<QrCode>(`${est(e)}/tables/${tableId}/qr/regenerate`)),
  closeSessions: (e: string, tableId: string) =>
    data(http.post<{ closed: number }>(`${est(e)}/tables/${tableId}/sessions/close`)),
};

export const requestTypesApi = {
  list: (e: string) => data(http.get<RequestType[]>(`${est(e)}/request-types`)),
  create: (e: string, body: Omit<RequestType, 'id' | 'position' | 'kind'>) => data(http.post<RequestType>(`${est(e)}/request-types`, body)),
  update: (e: string, id: string, body: Partial<Omit<RequestType, 'id' | 'kind'>>) =>
    data(http.patch<RequestType>(`${est(e)}/request-types/${id}`, body)),
  archive: (e: string, id: string) => data(http.delete(`${est(e)}/request-types/${id}`)),
};

export const staffApi = {
  list: (e: string) => data(http.get<StaffMember[]>(`${est(e)}/staff`)),
  create: (e: string, body: { email: string; firstName: string; lastName: string; roleId: string; password: string }) =>
    data(http.post<StaffMember>(`${est(e)}/staff`, body)),
  update: (
    e: string,
    userId: string,
    body: { firstName?: string; lastName?: string; roleId?: string; status?: 'active' | 'disabled'; password?: string },
  ) => data(http.patch<StaffMember>(`${est(e)}/staff/${userId}`, body)),
  /** Spec 010 : permissions effectives voulues, toutes incluses dans le rôle. */
  setPermissions: (e: string, userId: string, permissions: string[]) =>
    data(http.put<StaffMember>(`${est(e)}/staff/${userId}/permissions`, { permissions })),
  roles: (e: string) => data(http.get<Role[]>(`${est(e)}/roles`)),
  permissions: (e: string) => data(http.get<{ key: string; description: string }[]>(`${est(e)}/roles/permissions`)),
  createRole: (e: string, body: { name: string; permissions: string[] }) => data(http.post<Role>(`${est(e)}/roles`, body)),
  updateRole: (e: string, id: string, body: { name?: string; permissions?: string[] }) =>
    data(http.patch<Role>(`${est(e)}/roles/${id}`, body)),
  deleteRole: (e: string, id: string) => data(http.delete(`${est(e)}/roles/${id}`)),
};

export const escalationApi = {
  list: (e: string) => data(http.get<EscalationRule[]>(`${est(e)}/escalation-rules`)),
  create: (e: string, body: Omit<EscalationRule, 'id'>) => data(http.post<EscalationRule>(`${est(e)}/escalation-rules`, body)),
  update: (e: string, id: string, body: Partial<Omit<EscalationRule, 'id'>>) =>
    data(http.patch<EscalationRule>(`${est(e)}/escalation-rules/${id}`, body)),
  archive: (e: string, id: string) => data(http.delete(`${est(e)}/escalation-rules/${id}`)),
};

export const establishmentApi = {
  get: (e: string) => data(http.get<Establishment>(est(e))),
  update: (e: string, body: Partial<Omit<Establishment, 'id'>>) => data(http.patch<Establishment>(est(e), body)),
  /** Spec 031 : logo de l'établissement. */
  setLogo: (e: string, body: { mime: string; data: string }) => data(http.put<Establishment>(`${est(e)}/logo`, body)),
  removeLogo: (e: string) => data(http.delete<Establishment>(`${est(e)}/logo`)),
};

export interface MenuItemInput {
  categoryId: string;
  name: string;
  description: string | null;
  priceMinor: number;
  isAvailable: boolean;
  /** Spec 032 : rubriques d'une formule. */
  groups?: { name: string; choiceIds: string[] }[];
  /** Spec 033 : prix promotionnel, null pour retirer la promotion. */
  promoPriceMinor?: number | null;
  /** Spec 039. */
  promoSlots?: { days: number[]; start: string; end: string }[] | null;
  promoName?: string | null;
  availabilitySlots?: { days: number[]; start: string; end: string }[] | null;
  /** Spec 038 : remplace les groupes d'options. */
  optionGroups?: { name: string; multiple: boolean; required: boolean; options: { id?: string; name: string; priceMinor: number; isAvailable: boolean }[] }[];
}

export const menuApi = {
  overview: (e: string) => data(http.get<MenuCategory[]>(`${est(e)}/menu`)),
  createCategory: (e: string, body: { name: string; icon: string }) => data(http.post<MenuCategory>(`${est(e)}/menu/categories`, body)),
  updateCategory: (e: string, id: string, body: { name?: string; icon?: string }) =>
    data(http.patch<MenuCategory>(`${est(e)}/menu/categories/${id}`, body)),
  setCategoryImage: (e: string, id: string, body: { mime: string; data: string }) =>
    data(http.put<MenuCategory>(`${est(e)}/menu/categories/${id}/image`, body)),
  removeCategoryImage: (e: string, id: string) => data(http.delete<MenuCategory>(`${est(e)}/menu/categories/${id}/image`)),
  archiveCategory: (e: string, id: string) => data(http.delete(`${est(e)}/menu/categories/${id}`)),
  reorderCategories: (e: string, ids: string[]) => data(http.put<MenuCategory[]>(`${est(e)}/menu/categories/order`, { ids })),
  reorderItems: (e: string, categoryId: string, ids: string[]) =>
    data(http.put<MenuCategory>(`${est(e)}/menu/categories/${categoryId}/items/order`, { ids })),
  createItem: (e: string, body: MenuItemInput) => data(http.post<MenuItem>(`${est(e)}/menu/items`, body)),
  updateItem: (e: string, id: string, body: Partial<MenuItemInput>) => data(http.patch<MenuItem>(`${est(e)}/menu/items/${id}`, body)),
  archiveItem: (e: string, id: string) => data(http.delete(`${est(e)}/menu/items/${id}`)),
  setImage: (e: string, id: string, body: { mime: string; data: string }) =>
    data(http.put<MenuItem>(`${est(e)}/menu/items/${id}/image`, body)),
  removeImage: (e: string, id: string) => data(http.delete<MenuItem>(`${est(e)}/menu/items/${id}/image`)),
};

/** Photo d'un article : publique, servie par son identifiant immuable (cache long). */
/** Specs 034 et 037 : page « Abonnement » du propriétaire. */
export const subscriptionApi = {
  overview: (e: string) => data(http.get<SubscriptionOverview>(`${est(e)}/subscription`)),
  receipt: (e: string, id: string) => data(http.get<Receipt>(`${est(e)}/subscription/receipts/${id}`)),
};

/** Spec 069. */
export const eventPassApi = {
  status: (e: string) => data(http.get<EventPassState>(`${est(e)}/event-pass/status`)),
  overview: (e: string) => data(http.get<EventPassOverview>(`${est(e)}/event-pass`)),
  request: (e: string, body: { offerKey: string; desiredStartAt: string }) => data(http.post<EventPassOverview>(`${est(e)}/event-pass`, body)),
  select: (e: string, body: { tableIds: string[]; userIds: string[] }) => data(http.put<EventPassOverview>(`${est(e)}/event-pass/selection`, body)),
};

export const menuImageUrl = (imageId: string) => `${API_BASE}/guest/menu-images/${imageId}`;

export const analyticsApi = {
  live: (e: string) => data(http.get<LiveOverview>(`${est(e)}/analytics/live`)),
  sales: (e: string, period: SalesPeriod) => data(http.get<SalesOverview>(`${est(e)}/analytics/sales`, { params: { period } })),
  /** Spec 027, R13 : clients partis sans payer pendant la période en cours. */
  unpaid: (e: string, period: SalesPeriod) => data(http.get<WrittenOff[]>(`${est(e)}/analytics/unpaid`, { params: { period } })),
  timeline: (e: string, query: TimelineQuery) =>
    data(http.get<Timeline>(`${est(e)}/analytics/timeline`, { params: query })),
  report: (e: string, params: { from: string; to: string; areaId?: string; assigneeId?: string }) =>
    data(http.get<Report>(`${est(e)}/analytics/report`, { params: clean(params) })),
  /** Spec 040 : CSV des commandes de la période (dates AAAA-MM-JJ, fuseau de l'établissement). */
  exportCsv: (e: string, from: string, to: string) =>
    http.get<Blob>(`${est(e)}/analytics/export.csv`, { params: { from, to }, responseType: 'blob' }).then((response) => response.data),
  /** Spec 040 : récapitulatif de la période. */
  summary: (e: string, from: string, to: string) => data(http.get<SalesSummary>(`${est(e)}/analytics/summary`, { params: { from, to } })),
  /** Spec 038, R8 bis : ventes par option. */
  options: (e: string, from: string, to: string) => data(http.get<OptionSale[]>(`${est(e)}/analytics/options`, { params: { from, to } })),
};

/** Spec 043 : carte de fidélité de l'établissement et récompenses à valider. */
export const loyaltyApi = {
  get: (e: string) => data(http.get<LoyaltyProgram | null>(`${est(e)}/loyalty`)),
  save: (e: string, body: LoyaltyProgram) => data(http.put<LoyaltyProgram>(`${est(e)}/loyalty`, body)),
  pending: (e: string) => data(http.get<LoyaltyRedemption[]>(`${est(e)}/loyalty/redemptions`)),
  validate: (e: string, id: string) => data(http.post(`${est(e)}/loyalty/redemptions/${id}/validate`, {})),
  /** Spec 046, R10 : valider un cadeau demandé (plat offert ou lot remis). */
  validateGift: (e: string, id: string) => data(http.post(`${est(e)}/loyalty/gifts/${id}/validate`, {})),
  prizes: (e: string) => data(http.get<LoyaltyPrize[]>(`${est(e)}/loyalty/prizes`)),
  createPrize: (e: string, body: { kind: 'menu_item' | 'free'; menuItemId?: string; name?: string; weight: number; monthlyStock?: number | null }) =>
    data(http.post<LoyaltyPrize>(`${est(e)}/loyalty/prizes`, body)),
  updatePrize: (e: string, id: string, body: { name?: string; weight?: number; monthlyStock?: number | null }) =>
    data(http.patch<LoyaltyPrize>(`${est(e)}/loyalty/prizes/${id}`, body)),
  archivePrize: (e: string, id: string) => data(http.delete(`${est(e)}/loyalty/prizes/${id}`)),
  setPrizeImage: (e: string, id: string, body: { mime: string; data: string }) => data(http.put<LoyaltyPrize>(`${est(e)}/loyalty/prizes/${id}/image`, body)),
  removePrizeImage: (e: string, id: string) => data(http.delete<LoyaltyPrize>(`${est(e)}/loyalty/prizes/${id}/image`)),
};

/** Spec 041, R3 : toutes les données du compte en ZIP (propriétaire). */
export const privacyApi = {
  exportData: (e: string) => http.get<Blob>(`${est(e)}/subscription/export`, { responseType: 'blob' }).then((response) => response.data),
  acceptTerms: () => http.post('/auth/accept-terms', {}),
};

/** Spec 027, R9 : alertes de départ sans payer. */
export const unpaidAlertsApi = {
  list: (e: string) => data(http.get<UnpaidAlert[]>(`${est(e)}/unpaid-alerts`)),
  resolve: (e: string, alertId: string, resolution: UnpaidAlertResolution) =>
    data(http.post<{ resolution: UnpaidAlertResolution }>(`${est(e)}/unpaid-alerts/${alertId}/resolve`, { resolution })),
};

export const notificationsApi = {
  list: (e: string) =>
    data(http.get<Page<AppNotification> & { unread: number }>(`${est(e)}/notifications`, { params: { pageSize: 20 } })),
  readAll: (e: string) => data(http.post(`${est(e)}/notifications/read-all`)),
};

export const auditApi = {
  list: (e: string, params: { page: number; action?: string }) =>
    data(http.get<Page<AuditEntry>>(`${est(e)}/audit-logs`, { params: clean({ ...params, pageSize: 30 }) })),
};
