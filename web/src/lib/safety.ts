/**
 * Blocks, reports and reviews from the browser (PLAN F-44, F-60). Every call is signed in except reading reviews.
 */
import { request } from './api';
import { authRequest } from './session';
import type { Page, PublicUser, ReportReason, ReportTarget, Review } from './types';

export const blockUser = async (userId: string) => (await authRequest<{ blocked: boolean; offersEnded: number }>(`/blocks/${userId}`, { method: 'PUT', body: {} })).data;
export const unblockUser = async (userId: string) => (await authRequest<{ blocked: boolean }>(`/blocks/${userId}`, { method: 'DELETE' })).data;

export type Blocked = { user: PublicUser; blockedAt: string };
export const listBlocked = async (cursor?: string | null): Promise<Page<Blocked>> => {
  const answer = await authRequest<Blocked[]>(`/blocks${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
  return { data: answer.data, next: answer.next ?? null };
};

export const sendReport = async (input: { targetType: ReportTarget; targetId: string; reason: ReportReason; body?: string }) => (
  await authRequest<{ id: string; created: boolean }>('/reports', { method: 'POST', body: input })
).data;

export const sendReview = async (offerId: string, rating: number, body: string) => (
  await authRequest<{ id: string; rating: number }>(`/offers/${offerId}/review`, { method: 'POST', body: { rating, body: body || undefined } })
).data;

export const userReviews = async (userId: string, cursor?: string | null): Promise<Page<Review>> => {
  const answer = await request<Review[]>(`/users/${userId}/reviews${cursor ? `?cursor=${cursor}` : ''}`);
  return { data: answer.data, next: answer.next ?? null };
};

/** The profile as the signed-in reader sees it (isBlocked; 404 when they blocked the reader). */
export const getUserAs = async (userId: string) => (await authRequest<PublicUser>(`/users/${userId}`)).data;
