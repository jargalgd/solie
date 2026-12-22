/**
 * The signed-in person, in the browser. Adapted from Webmix src/lib/api/memberClient.ts (no webId, no Next proxy:
 * Express sets the refresh cookie itself).
 *
 * The ACCESS token (15 min) lives only in memory. The refresh token is an httpOnly cookie the page never sees.
 * A reload restores the session with one POST /auth/refresh — only when the local hint says a session may exist,
 * so a guest's page makes no call. The token is renewed a minute before it runs out. Refreshes are serialized
 * across tabs (Web Locks): the API closes a session when an old refresh token comes back (PLAN §6.1).
 */
import { useSyncExternalStore } from 'react';
import { API_BASE, ApiError, request, type RequestOptions } from './api';

export type Me = {
  id: string;
  phone: string | null;
  email: string | null;
  displayName: string;
  avatar: string | null;
  role: 'user' | 'moderator' | 'admin';
  region: { id: string; name: string } | null;
  rating: { average: number | null; count: number };
  dealsCount: number;
  createdAt: string;
};

type Session = { user: Me; accessToken: string; expiresAt: number };
type SignInAnswer = { user: Me; accessToken: string; expiresIn: number; isNew?: boolean };
export type Contact = { phone: string } | { email: string };
export type SessionState = { status: 'unknown' | 'guest' | 'signed-in'; user: Me | null };

const HINT_KEY = 'solie:signed-in';
const RENEW_BEFORE_MS = 60 * 1000;

let session: Session | null = null;
let status: SessionState['status'] = 'unknown';
let state: SessionState = { status, user: null };
let timer: ReturnType<typeof setTimeout> | null = null;
let restoring: Promise<Session | null> | null = null;
let epoch = 0;   // bumped on sign-out: an answer already on its way must not sign the person back in
const listeners = new Set<() => void>();

const emit = () => {
  state = { status, user: session?.user ?? null };
  listeners.forEach((listener) => listener());
};

const setHint = (on: boolean) => {
  try {
    if (on) localStorage.setItem(HINT_KEY, '1');
    else localStorage.removeItem(HINT_KEY);
  } catch { /* private mode */ }
};
const hasHint = () => {
  try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; }
};

const setSession = (next: Session | null) => {
  session = next;
  status = next ? 'signed-in' : 'guest';
  if (timer) clearTimeout(timer);
  timer = null;
  if (next && typeof window !== 'undefined') {
    const wait = Math.max(5000, next.expiresAt - Date.now() - RENEW_BEFORE_MS);
    timer = setTimeout(() => { void refreshSession(); }, wait);
  }
  setHint(Boolean(next));
  emit();
};

const sessionFrom = (data: SignInAnswer): Session => ({
  user: data.user, accessToken: data.accessToken, expiresAt: Date.now() + data.expiresIn * 1000,
});

/** One refresh at a time across the browser's tabs. */
const withRefreshLock = <T>(fn: () => Promise<T>): Promise<T> => {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? (locks.request('solie-refresh', fn) as Promise<T>) : fn();
};

export const refreshSession = async (): Promise<Session | null> => {
  const started = epoch;
  try {
    const answer = await withRefreshLock(() => request<SignInAnswer>('/auth/refresh', { method: 'POST', body: {} }));
    if (epoch !== started) return null;
    setSession(sessionFrom(answer.data));
    return session;
  } catch (error) {
    if (epoch !== started) return null;
    // signed out elsewhere, blocked, expired: a guest now; a network error keeps what we had
    if (error instanceof ApiError && error.status !== 0) setSession(null);
    else if (status === 'unknown') { status = 'guest'; emit(); }
    return session;
  }
};

/** Once per page load (shared while running). */
export const restoreSession = (): Promise<Session | null> => {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (status !== 'unknown') return Promise.resolve(session);
  if (!hasHint()) {
    setSession(null);
    return Promise.resolve(null);
  }
  restoring ??= refreshSession().finally(() => { restoring = null; });
  return restoring;
};

export const requestCode = async (contact: Contact) => (await request<{ sent: boolean; expiresIn: number }>('/auth/otp', { method: 'POST', body: contact })).data;

export const verifyCode = async (contact: Contact, code: string) => {
  const answer = await request<SignInAnswer>('/auth/verify', { method: 'POST', body: { ...contact, code, client: 'web' } });
  epoch += 1;
  setSession(sessionFrom(answer.data));
  return answer.data;
};

/**
 * A signed-in call: adds the access token, and when it has just run out renews it once and tries again.
 * Throws ApiError 401 when there is no session.
 */
export const authRequest = async <T>(path: string, options: RequestOptions = {}) => {
  if (!session) await restoreSession();
  if (!session) throw new ApiError(401, { code: 'UNAUTHORIZED', message: 'Нэвтэрнэ үү' });
  try {
    return await request<T>(path, { ...options, token: session.accessToken });
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'TOKEN_EXPIRED') throw error;
    const renewed = await refreshSession();
    if (!renewed) throw error;
    return request<T>(path, { ...options, token: renewed.accessToken });
  }
};

/** A private file (a chat picture) with the token: the browser cannot send it on its own for an <img>. */
export const authBlob = async (path: string): Promise<Blob> => {
  if (!session) await restoreSession();
  if (!session) throw new ApiError(401, { code: 'UNAUTHORIZED', message: 'Нэвтэрнэ үү' });
  const go = (token: string) => fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${token}` }, credentials: 'same-origin' });
  let res = await go(session.accessToken);
  if (res.status === 401) {
    const renewed = await refreshSession();
    if (renewed) res = await go(renewed.accessToken);
  }
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.error);
  return res.blob();
};

const endLocally = () => {
  epoch += 1;
  setSession(null);
};

export const logout = async () => {
  const token = session?.accessToken;
  endLocally();
  await request('/auth/logout', { method: 'POST', body: {}, token }).catch(() => {});
};

export const logoutAll = async () => {
  await authRequest('/auth/logout-all', { method: 'POST', body: {} });
  endLocally();
};

export const updateMe = async (changes: { displayName?: string; regionId?: number | null }) => {
  const answer = await authRequest<Me>('/me', { method: 'PATCH', body: changes });
  if (session) setSession({ ...session, user: answer.data });
  return answer.data;
};

export const deleteAccount = async () => {
  await authRequest('/me', { method: 'DELETE' });
  endLocally();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const SERVER_STATE: SessionState = { status: 'unknown', user: null };

/** React: { status, user }, re-rendered on sign-in, sign-out and renewal. */
export const useSession = (): SessionState => useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
