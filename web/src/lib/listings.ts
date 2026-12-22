/**
 * Listings, pictures, wants, places and notifications from the browser. Public reads go without a token unless
 * the person is signed in (then blocks and favourites count); writes use authRequest.
 */
import { ApiError, request } from './api';
import { authRequest, useSession } from './session';
import type {
  Card, CategoryRoot, Image, Listing, Notification, NotificationPrefs, Page, Place, Region, Want, Way, Condition,
} from './types';

/** A read that sends the token when there is a session (so the API can leave blocked people out). */
const read = async <T>(path: string, options: Parameters<typeof request>[1] = {}) => {
  try {
    return await authRequest<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return request<T>(path, options);
    throw error;
  }
};
const page = async <T>(path: string, options?: Parameters<typeof request>[1]): Promise<Page<T>> => {
  const answer = await read<T[]>(path, options);
  return { data: answer.data, next: answer.next ?? null };
};

let categoriesOnce: Promise<CategoryRoot[]> | null = null;
export const getCategories = () => {
  categoriesOnce ??= request<CategoryRoot[]>('/categories').then((a) => a.data).catch((e) => { categoriesOnce = null; throw e; });
  return categoriesOnce;
};

export const getRegions = async (parent?: string) => (await request<Region[]>(`/regions${parent ? `?parent=${parent}` : ''}`)).data;
export const searchRegions = async (q: string) => (await request<Region[]>(`/regions/search?q=${encodeURIComponent(q)}`)).data;

export type ListFilters = {
  q?: string;
  category?: string;
  region?: string;
  way?: string[];
  priceMin?: number;
  priceMax?: number;
  condition?: string[];
  sort?: 'new' | 'price_asc' | 'price_desc' | 'near';
  radiusKm?: number;
  dropped?: boolean;
  limit?: number;
};

/** GET /listings (no point) */
export const listListings = (f: ListFilters, cursor?: string | null) => {
  const qs = new URLSearchParams();
  if (f.q) qs.set('q', f.q);
  if (f.category) qs.set('category', f.category);
  if (f.region) qs.set('region', f.region);
  if (f.way?.length) qs.set('way', f.way.join(','));
  if (f.priceMin) qs.set('price_min', String(f.priceMin));
  if (f.priceMax) qs.set('price_max', String(f.priceMax));
  if (f.condition?.length) qs.set('condition', f.condition.join(','));
  if (f.sort && f.sort !== 'near') qs.set('sort', f.sort);
  if (f.dropped) qs.set('dropped', '1');
  if (f.limit) qs.set('limit', String(f.limit));
  if (cursor) qs.set('cursor', cursor);
  return page<Card>(`/listings?${qs}`);
};

/** POST /listings/nearby: the point stays in the body (rounded to ~100 m before it leaves the browser). */
export const nearbyListings = (f: ListFilters, from: { lat: number; lng: number } | { placeId: string }, cursor?: string | null) => {
  const body: Record<string, unknown> = { ...from, sort: f.sort || 'near' };
  if ('lat' in from) { body.lat = Math.round(from.lat * 1000) / 1000; body.lng = Math.round(from.lng * 1000) / 1000; }
  for (const k of ['q', 'category', 'region', 'priceMin', 'priceMax', 'radiusKm'] as const) if (f[k]) body[k] = f[k];
  if (f.way?.length) body.way = f.way;
  if (f.condition?.length) body.condition = f.condition;
  if (cursor) body.cursor = cursor;
  return page<Card>('/listings/nearby', { method: 'POST', body });
};

/** `counted`: the server already counted this view. */
export const getListing = async (id: string, counted = false) => (await read<Listing>(`/listings/${id}${counted ? '?view=0' : ''}`)).data;

export type ListingInput = {
  title: string;
  body?: string;
  categoryId: number;
  condition?: Condition | null;
  attrs?: Record<string, string | number>;
  way: Way;
  acceptsOffers?: boolean;
  price?: number | null;
  place?: { lat: number; lng: number } | { placeId: string } | { regionId: number };
  imageIds: string[];
  publish?: boolean;
};

export const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export const createListing = async (input: ListingInput, key = newKey()) => (await authRequest<Listing>('/listings', {
  method: 'POST', body: input, headers: { 'Idempotency-Key': key },
})).data;

export const updateListing = async (id: string, input: Partial<ListingInput>) => (await authRequest<Listing>(`/listings/${id}`, { method: 'PATCH', body: input })).data;

export const listingStep = async (id: string, step: 'publish' | 'hide' | 'bump' | 'close') => (await authRequest<Listing>(`/listings/${id}/${step}`, { method: 'POST', body: {} })).data;

export const deleteListing = async (id: string) => (await authRequest<{ deleted: boolean }>(`/listings/${id}`, { method: 'DELETE' })).data;

export const setFavorite = async (id: string, on: boolean) => (await authRequest(`/listings/${id}/favorite`, { method: on ? 'PUT' : 'DELETE' })).data;

export const myListings = (status: 'active' | 'draft' | 'hidden' | 'done', cursor?: string | null) => page<Card>(`/me/listings?status=${status}${cursor ? `&cursor=${cursor}` : ''}`);
export const myFavorites = (cursor?: string | null) => page<Card>(`/me/favorites${cursor ? `?cursor=${cursor}` : ''}`);

/** POST /images (multipart, one file). */
export const uploadImage = async (file: File): Promise<Image> => {
  const form = new FormData();
  form.append('file', file);
  return (await authRequest<Image>('/images', { method: 'POST', body: form })).data;
};

export const deleteImage = async (id: string) => authRequest(`/images/${id}`, { method: 'DELETE' });

// places
export const getPlaces = async () => (await authRequest<Place[]>('/me/places')).data;
export const addPlace = async (input: { label: string; lat: number; lng: number; radiusKm?: number; notify?: boolean; isDefault?: boolean }) => (await authRequest<Place>('/me/places', { method: 'POST', body: input })).data;
export const updatePlace = async (id: string, input: Partial<{ label: string; lat: number; lng: number; radiusKm: number; notify: boolean; isDefault: true }>) => (await authRequest<Place>(`/me/places/${id}`, { method: 'PATCH', body: input })).data;
export const removePlace = async (id: string) => authRequest(`/me/places/${id}`, { method: 'DELETE' });
export const locatePoint = async (p: { lat: number; lng: number }) => (await request<Region>('/regions/locate', { method: 'POST', body: p })).data;

// wants
export type WantInput = {
  text: string; categoryId?: number | null; maxPrice?: number | null; bySwap: boolean; byBuy: boolean; byFree: boolean;
  placeId?: string | null; radiusKm?: number; regionId?: number | null;
};
export const getWants = async () => (await authRequest<Want[]>('/wants')).data;
export const addWant = async (input: WantInput) => (await authRequest<Want>('/wants', { method: 'POST', body: input })).data;
export const updateWant = async (id: string, input: Partial<WantInput> & { status?: Want['status'] }) => (await authRequest<Want>(`/wants/${id}`, { method: 'PATCH', body: input })).data;
export const removeWant = async (id: string) => authRequest(`/wants/${id}`, { method: 'DELETE' });
export const wantMatches = async (id: string) => (await authRequest<Card[]>(`/wants/${id}/matches`)).data;
export const dismissMatch = async (id: string) => authRequest(`/matches/${id}/dismiss`, { method: 'POST', body: {} });

// notifications
export const getNotifications = (cursor?: string | null) => page<Notification>(`/notifications${cursor ? `?cursor=${cursor}` : ''}`);
export const unreadCount = async () => (await authRequest<{ unread: number }>('/notifications/unread')).data.unread;
export const markRead = async (ids?: string[]) => authRequest('/notifications/read', { method: 'POST', body: ids ? { ids } : {} });
export const getPrefs = async () => (await authRequest<NotificationPrefs>('/me/notification-prefs')).data;
export const putPrefs = async (input: Partial<Omit<NotificationPrefs, 'types'>>) => (await authRequest<NotificationPrefs>('/me/notification-prefs', { method: 'PUT', body: input })).data;

export { useSession };
