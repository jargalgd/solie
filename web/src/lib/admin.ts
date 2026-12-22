/**
 * The admin side from the browser (PLAN F-61). Every call needs a staff role and this session's second step;
 * the codes ADMIN_2FA_SETUP_REQUIRED / ADMIN_2FA_REQUIRED send the screen back to the code form.
 */
import { authRequest } from './session';
import type { Page, ReportReason, ReportTarget } from './types';

export type StepUp = { enabled: boolean; verified: boolean; until: string | null; role?: string };
export type Report = {
  id: string; targetType: ReportTarget; targetId: string; reason: ReportReason; body: string;
  status: 'open' | 'resolved' | 'rejected'; reporter: { id: string; displayName: string }; openOnTarget: number;
  resolution: string | null; createdAt: string; handledAt: string | null;
  target?: Record<string, unknown> | null;
};
export type StaffUser = {
  id: string; displayName: string; role: 'user' | 'moderator' | 'admin'; status: 'active' | 'blocked'; blockedReason: string | null;
  rating: { avg: number | null; count: number }; deals: number; listingsActive: number; reportsAgainst: number; twoFactor: boolean; createdAt: string;
};
export type StaffListing = {
  id: string; title: string; status: string; price: number | null; isFree: boolean; owner: { id: string; displayName: string };
  reports: number; createdAt: string;
};
export type AuditRow = {
  id: string; actor: { id: string; displayName: string } | null; action: string; targetType: string; targetId: string | null;
  detail: Record<string, unknown>; createdAt: string;
};
export type Word = { word: string; canonical?: string; action?: 'reject' | 'review' };
export type StaffCategory = { id: string; parentId: string | null; slug: string; name: string; sortOrder: number; isActive: boolean; listings: number };

const qs = (params: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const text = s.toString();
  return text ? `?${text}` : '';
};
const page = async <T>(path: string): Promise<Page<T>> => {
  const a = await authRequest<T[]>(path);
  return { data: a.data, next: a.next ?? null };
};
const post = async <T>(path: string, body: unknown = {}) => (await authRequest<T>(path, { method: 'POST', body })).data;

export const stepUpStatus = async () => (await authRequest<StepUp>('/admin/2fa')).data;
export const setupTotp = () => post<{ secret: string; uri: string }>('/admin/2fa/setup');
export const enableTotp = (code: string) => post<StepUp>('/admin/2fa/enable', { code });
export const verifyTotp = (code: string) => post<StepUp>('/admin/2fa/verify', { code });

export const adminStats = async () => (await authRequest<Record<string, number>>('/admin/stats')).data;
export type Metrics = {
  days: number; listingsActive: number; listingsNew: number; peopleNew: number; matches: number;
  offers: number; deals: number; dealRate: number | null;
  byKind: Record<'swap' | 'price' | 'free', { offers: number; deals: number; rate: number | null }>;
  alerts: number; alertOpenRate: number | null; reports: number; reportRate: number | null;
};
export const adminMetrics = async (days: number) => (await authRequest<Metrics>(`/admin/metrics?days=${days}`)).data;
export const adminReports = (status: string, cursor?: string | null) => page<Report>(`/admin/reports${qs({ status, cursor })}`);
export const adminReport = async (id: string) => (await authRequest<Report>(`/admin/reports/${id}`)).data;
export const handleReport = (id: string, body: { decision: 'resolve' | 'reject'; action?: string; note?: string }) => post<{ status: string; closed: number }>(`/admin/reports/${id}`, body);

export const adminListings = (q: Record<string, string>, cursor?: string | null) => page<StaffListing>(`/admin/listings${qs({ ...q, cursor })}`);
export const removeListing = (id: string, reason: string) => post(`/admin/listings/${id}/remove`, { reason });
export const restoreListing = (id: string) => post(`/admin/listings/${id}/restore`);

export const adminUsers = (q: Record<string, string>, cursor?: string | null) => page<StaffUser>(`/admin/users${qs({ ...q, cursor })}`);
export const blockAccount = (id: string, reason: string) => post(`/admin/users/${id}/block`, { reason });
export const unblockAccount = (id: string) => post(`/admin/users/${id}/unblock`);
export const setRole = async (id: string, role: string) => (await authRequest(`/admin/users/${id}/role`, { method: 'PUT', body: { role } })).data;

export const synonyms = async () => (await authRequest<Word[]>('/admin/synonyms')).data;
export const putSynonym = async (word: string, canonical: string) => (await authRequest('/admin/synonyms', { method: 'PUT', body: { word, canonical } })).data;
export const deleteSynonym = async (word: string) => (await authRequest(`/admin/synonyms/${encodeURIComponent(word)}`, { method: 'DELETE' })).data;
export const bannedWords = async () => (await authRequest<Word[]>('/admin/banned-words')).data;
export const putBanned = async (word: string, action: string) => (await authRequest('/admin/banned-words', { method: 'PUT', body: { word, action } })).data;
export const deleteBanned = async (word: string) => (await authRequest(`/admin/banned-words/${encodeURIComponent(word)}`, { method: 'DELETE' })).data;

export const adminCategories = async () => (await authRequest<StaffCategory[]>('/admin/categories')).data;
export const patchCategory = async (id: string, patch: Partial<Pick<StaffCategory, 'name' | 'isActive' | 'sortOrder'>>) => (
  await authRequest<StaffCategory>(`/admin/categories/${id}`, { method: 'PATCH', body: patch })
).data;

export const auditLog = (q: Record<string, string>, cursor?: string | null) => page<AuditRow>(`/admin/audit${qs({ ...q, cursor })}`);
