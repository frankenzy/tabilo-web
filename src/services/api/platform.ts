import type {
  FinanceCategory, FinanceEntries, FinanceEntry, FinanceEntryKind, FinanceOverview, FinancePayment, FinanceReceivables, FinanceRecurring, FinanceTransfer,
  FinanceTreasury, PaymentMethod, PlanKey, PlanPreview, PlanValues, PlatformDashboard, PlatformPlans, PlatformTenantDetail, PlatformTenantRow, Receipt, Influencer, PayoutList,
  PlatformEventPasses, ReferralRow, ReferralSettings,
} from '@/contracts';
import { httpPlatform } from '@/services/http';

/** Spec 036 et 037 : appels de la console de la plateforme. */
const data = <T>(promise: Promise<{ data: T }>): Promise<T> => promise.then((response) => response.data);

export interface PlatformAdmin {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
}

export const platformApi = {
  login: (email: string, password: string) => data(httpPlatform.post<{ admin: PlatformAdmin }>('/platform/auth/login', { email, password })),
  logout: () => httpPlatform.post('/platform/auth/logout'),
  me: () => data(httpPlatform.get<PlatformAdmin>('/platform/me')),
  dashboard: () => data(httpPlatform.get<PlatformDashboard>('/platform/dashboard')),
  plans: () => data(httpPlatform.get<PlatformPlans>('/platform/plans')),
  previewPlan: (key: PlanKey, values: PlanValues) => data(httpPlatform.post<PlanPreview>(`/platform/plans/${key}/preview`, values)),
  updatePlan: (key: PlanKey, body: PlanValues & { reason: string; version: number }) => data(httpPlatform.put<PlatformPlans>(`/platform/plans/${key}`, body)),
  createPlan: (body: PlanValues & { reason: string }) => data(httpPlatform.post<PlatformPlans>('/platform/plans', body)),
  deletePlan: (key: PlanKey, reason: string) => data(httpPlatform.delete<PlatformPlans>(`/platform/plans/${key}`, { data: { reason } })),
  makeTrialPlan: (key: PlanKey, reason: string) => data(httpPlatform.post<PlatformPlans>(`/platform/plans/${key}/trial`, { reason })),
  tenants: (query: { state?: string; q?: string }) => data(httpPlatform.get<PlatformTenantRow[]>('/platform/tenants', { params: query })),
  tenant: (id: string) => data(httpPlatform.get<PlatformTenantDetail>(`/platform/tenants/${id}`)),
  changePlan: (id: string, plan: PlanKey) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/plan`, { plan })),
  extend: (id: string, days: number, reason?: string) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/extend`, { days, reason })),
  suspend: (id: string, reason: string) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/suspend`, { reason })),
  reactivate: (id: string, reason: string) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/reactivate`, { reason })),
  resetLink: (id: string, userId: string) =>
    data(httpPlatform.post<{ url: string; expiresAt: string; email: string }>(`/platform/tenants/${id}/owners/${userId}/reset-link`)),
  recordPayment: (id: string, body: { listAmountMinor: number; method: PaymentMethod; reference?: string; months: number; plan: PlanKey }) =>
    data(httpPlatform.post<Receipt>(`/platform/tenants/${id}/payments`, body)),
  /** Spec 041, R4 et R5 : fermer un compte (effacé à la fin du délai), le rétablir. */
  close: (id: string, body: { confirmName: string; reason: string; days: number }) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/close`, body)),
  restore: (id: string, reason: string) => data(httpPlatform.post<PlatformTenantDetail>(`/platform/tenants/${id}/restore`, { reason })),
  cancelPayment: (paymentId: string, reason: string) => data(httpPlatform.post<Receipt>(`/platform/payments/${paymentId}/cancel`, { reason })),
};

const EVENT_PASSES = '/platform/event-passes';

/** Spec 069 : pass d'événement. */
export const eventPassesApi = {
  list: () => data(httpPlatform.get<PlatformEventPasses>(EVENT_PASSES)),
  confirm: (id: string, body: { startsAt: string; method: PaymentMethod; reference?: string }) => data(httpPlatform.post<PlatformEventPasses>(`${EVENT_PASSES}/${id}/confirm`, body)),
  reschedule: (id: string, body: { startsAt: string; reason: string }) => data(httpPlatform.post<PlatformEventPasses>(`${EVENT_PASSES}/${id}/reschedule`, body)),
  cancel: (id: string, reason: string) => data(httpPlatform.post<PlatformEventPasses>(`${EVENT_PASSES}/${id}/cancel`, { reason })),
  updateOffer: (key: string, body: { name: string; priceMinor: number; maxTables: number; maxStaff: number; durationHours: number; reason: string; version: number }) =>
    data(httpPlatform.put<PlatformEventPasses>(`${EVENT_PASSES}/offers/${key}`, body)),
  updateSettings: (body: { maxPasses: number; windowDays: number; reason: string }) => data(httpPlatform.put<PlatformEventPasses>(`${EVENT_PASSES}/settings`, body)),
};

export interface FinanceEntryInput {
  amountMinor: number;
  date: string;
  category: FinanceCategory;
  account: PaymentMethod;
  label: string;
  supplier?: string;
  note?: string;
}

export interface FinanceEntriesQuery {
  period: string;
  kind?: FinanceEntryKind;
  account?: PaymentMethod;
  category?: FinanceCategory;
}

const FINANCE = '/platform/finance';

/** Spec 057 : finance de la plateforme. */
export const financeApi = {
  overview: (period: string) => data(httpPlatform.get<FinanceOverview>(`${FINANCE}/overview`, { params: { period } })),
  entries: (query: FinanceEntriesQuery) => data(httpPlatform.get<FinanceEntries>(`${FINANCE}/entries`, { params: query })),
  createEntry: (body: FinanceEntryInput & { kind: FinanceEntryKind; recurringId?: string; recurringMonth?: string }) =>
    data(httpPlatform.post<FinanceEntry>(`${FINANCE}/entries`, body)),
  updateEntry: (id: string, body: FinanceEntryInput & { reason: string; version: number }) => data(httpPlatform.put<FinanceEntry>(`${FINANCE}/entries/${id}`, body)),
  cancelEntry: (id: string, reason: string) => data(httpPlatform.post<FinanceEntry>(`${FINANCE}/entries/${id}/cancel`, { reason })),
  /** Octets bruts : le type du fichier voyage dans l'en-tête Content-Type. */
  setAttachment: (id: string, file: Blob) => data(httpPlatform.put(`${FINANCE}/entries/${id}/attachment`, file, { headers: { 'Content-Type': file.type } })),
  attachment: (id: string) => data(httpPlatform.get<Blob>(`${FINANCE}/entries/${id}/attachment`, { responseType: 'blob' })),
  payments: (query: { period: string; account?: PaymentMethod }) =>
    data(httpPlatform.get<{ items: FinancePayment[]; totalMinor: number }>(`${FINANCE}/payments`, { params: query })),
  treasury: (period: string) => data(httpPlatform.get<FinanceTreasury>(`${FINANCE}/treasury`, { params: { period } })),
  setOpeningBalance: (account: PaymentMethod, body: { amountMinor: number; date: string; reason: string }) =>
    data(httpPlatform.put(`${FINANCE}/opening-balances/${account}`, body)),
  createTransfer: (body: { fromAccount: PaymentMethod; toAccount: PaymentMethod; amountMinor: number; feeMinor: number; date: string; note?: string }) =>
    data(httpPlatform.post<FinanceTransfer>(`${FINANCE}/transfers`, body)),
  cancelTransfer: (id: string, reason: string) => data(httpPlatform.post<FinanceTransfer>(`${FINANCE}/transfers/${id}/cancel`, { reason })),
  recurring: () => data(httpPlatform.get<FinanceRecurring[]>(`${FINANCE}/recurring`)),
  createRecurring: (body: { label: string; category: FinanceCategory; account: PaymentMethod; amountMinor: number; supplier?: string; dayOfMonth: number }) =>
    data(httpPlatform.post<FinanceRecurring[]>(`${FINANCE}/recurring`, body)),
  skipRecurring: (id: string, month: string) => data(httpPlatform.post(`${FINANCE}/recurring/${id}/skip`, { month })),
  stopRecurring: (id: string, reason: string) => data(httpPlatform.post<FinanceRecurring[]>(`${FINANCE}/recurring/${id}/stop`, { reason })),
  receivables: () => data(httpPlatform.get<FinanceReceivables>(`${FINANCE}/receivables`)),
  export: (period: string) => data(httpPlatform.get<Blob>(`${FINANCE}/export.xlsx`, { params: { period }, responseType: 'blob' })),
};

export interface InfluencerInput {
  fullName: string;
  displayName: string;
  phone: string;
  email?: string;
  socials?: string;
  payoutOperator: PaymentMethod;
  payoutPhone: string;
  payoutName: string;
}

export interface ReferralCodeInput {
  code: string;
  label?: string;
  customRateBps?: number;
  customDurationMonths?: number;
  expiresAt?: string;
}

const REFERRALS = '/platform/referrals';

/** Spec 059 : parrainage. */
export const referralsApi = {
  influencers: () => data(httpPlatform.get<Influencer[]>(`${REFERRALS}/influencers`)),
  createInfluencer: (body: InfluencerInput & { firstCode: ReferralCodeInput }) => data(httpPlatform.post<Influencer[]>(`${REFERRALS}/influencers`, body)),
  updateInfluencer: (id: string, body: InfluencerInput) => data(httpPlatform.put<Influencer[]>(`${REFERRALS}/influencers/${id}`, body)),
  setInfluencerStatus: (id: string, status: 'active' | 'suspended', reason: string) =>
    data(httpPlatform.post<Influencer[]>(`${REFERRALS}/influencers/${id}/status`, { status, reason })),
  createCode: (influencerId: string, body: ReferralCodeInput) => data(httpPlatform.post<Influencer[]>(`${REFERRALS}/influencers/${influencerId}/codes`, body)),
  setCodeActive: (id: string, isActive: boolean) => data(httpPlatform.post<Influencer[]>(`${REFERRALS}/codes/${id}/active`, { isActive })),
  links: () => data(httpPlatform.get<ReferralRow[]>(`${REFERRALS}/links`)),
  attach: (body: { tenantId: string; code: string; reason: string }) => data(httpPlatform.post<ReferralRow[]>(`${REFERRALS}/links`, body)),
  review: (id: string, accept: boolean, reason: string) => data(httpPlatform.post<ReferralRow[]>(`${REFERRALS}/links/${id}/review`, { accept, reason })),
  payouts: (period: string) => data(httpPlatform.get<PayoutList>(`${REFERRALS}/payouts`, { params: { period } })),
  preparePayouts: (period: string) => data(httpPlatform.post<PayoutList>(`${REFERRALS}/payouts/prepare`, { period })),
  approvePayout: (id: string, password: string) => data(httpPlatform.post<PayoutList>(`${REFERRALS}/payouts/${id}/approve`, { password })),
  payPayout: (id: string, password: string, transactionRef: string) => data(httpPlatform.post<PayoutList>(`${REFERRALS}/payouts/${id}/pay`, { password, transactionRef })),
  failPayout: (id: string, reason: string) => data(httpPlatform.post<PayoutList>(`${REFERRALS}/payouts/${id}/fail`, { reason })),
  settings: () => data(httpPlatform.get<ReferralSettings>(`${REFERRALS}/settings`)),
  updateSettings: (body: ReferralSettings) => data(httpPlatform.put<ReferralSettings>(`${REFERRALS}/settings`, body)),
};
