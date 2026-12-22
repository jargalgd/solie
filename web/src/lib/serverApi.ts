/**
 * The API from the Next server (server components, metadata): straight to API_ORIGIN, no proxy. Only public reads;
 * nothing signed in happens on the Next server (the access token lives in the browser).
 */
import 'server-only';
import type { CategoryRoot, Listing } from './types';

const ORIGIN = process.env.API_ORIGIN || 'http://localhost:4100';

export const serverGet = async <T>(path: string): Promise<T | null> => {
  try {
    const res = await fetch(`${ORIGIN}/api/v1${path}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).data as T;
  } catch {
    return null;
  }
};

export const serverCategories = () => serverGet<CategoryRoot[]>('/categories');
export const serverListing = (id: string) => (/^\d{1,18}$/.test(id) ? serverGet<Listing>(`/listings/${id}`) : Promise.resolve(null));

/** «Түгээмэл хайлт»: the most searched words of two weeks (empty until enough people have searched). */
export const serverPopular = async () => (await serverGet<string[]>('/search/popular')) || [];
