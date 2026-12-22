/**
 * The one way the web talks to the API: same-origin /api/v1 (Next proxies it in development, nginx in production).
 * Answers are { data, next }; errors { error: { code, message, fields } } become an ApiError the screens read.
 */
export const API_BASE = '/api/v1';

export type ApiErrorBody = { code?: string; message?: string; fields?: Record<string, string>; details?: Record<string, unknown> };

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;
  details: Record<string, unknown>;

  constructor(status: number, body: ApiErrorBody = {}) {
    super(body.message || (status === 0 ? 'Сүлжээ тасарлаа. Дахин оролдоно уу' : 'Алдаа гарлаа. Дахин оролдоно уу'));
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code || (status === 0 ? 'NETWORK' : 'ERROR');
    this.fields = body.fields || {};
    this.details = body.details || {};
  }
}

export type ApiAnswer<T> = { data: T; next?: string | null };

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

/** Calls the API; resolves with the whole answer ({ data, next }) or throws ApiError (status 0: no network). */
export const request = async <T>(path: string, options: RequestOptions = {}): Promise<ApiAnswer<T>> => {
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers || {}) };
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError(0);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload?.error);
  return payload as ApiAnswer<T>;
};
