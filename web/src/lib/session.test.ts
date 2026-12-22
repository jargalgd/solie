import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

const user = { id: '7', phone: null, email: 'a@b.mn', displayName: '', avatar: null, role: 'user', region: null, rating: { average: null, count: 0 }, dealsCount: 0, createdAt: '2026-12-22T00:00:00Z' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A fake API: answers by path; records calls. */
const fakeApi = (routes: Record<string, (call: Call) => Response>) => {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const call = { url, method: init.method || 'GET', headers: (init.headers || {}) as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const route = routes[`${call.method} ${url.replace('/api/v1', '')}`];
    return route ? route(call) : json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x' } });
  }));
  return calls;
};

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => { memory.set(k, v); },
  removeItem: (k: string) => { memory.delete(k); },
});
vi.stubGlobal('window', globalThis);

beforeEach(() => {
  memory.clear();
  vi.resetModules();
});

describe('session', () => {
  it('a guest without the hint makes no refresh call', async () => {
    const calls = fakeApi({});
    const s = await import('./session');
    await s.restoreSession();
    expect(calls).toHaveLength(0);
  });

  it('signs in as a web client and keeps the token in memory only', async () => {
    const calls = fakeApi({ 'POST /auth/verify': () => json(200, { data: { user, accessToken: 'A1', expiresIn: 900, isNew: true } }) });
    const s = await import('./session');
    const answer = await s.verifyCode({ email: 'a@b.mn' }, '123456');
    expect(answer.isNew).toBe(true);
    expect(calls[0].body).toEqual({ email: 'a@b.mn', code: '123456', client: 'web' });
    expect(memory.get('solie:signed-in')).toBe('1');
    expect([...memory.values()].join()).not.toContain('A1');
  });

  it('renews an expired access token once and retries', async () => {
    let meCalls = 0;
    const calls = fakeApi({
      'POST /auth/verify': () => json(200, { data: { user, accessToken: 'OLD', expiresIn: 900 } }),
      'POST /auth/refresh': () => json(200, { data: { user, accessToken: 'NEW', expiresIn: 900 } }),
      'PATCH /me': (call) => {
        meCalls += 1;
        return call.headers.Authorization === 'Bearer NEW'
          ? json(200, { data: { ...user, displayName: 'Бат' } })
          : json(401, { error: { code: 'TOKEN_EXPIRED', message: 'x' } });
      },
    });
    const s = await import('./session');
    await s.verifyCode({ email: 'a@b.mn' }, '123456');
    const me = await s.updateMe({ displayName: 'Бат' });
    expect(me.displayName).toBe('Бат');
    expect(meCalls).toBe(2);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/v1/auth/verify', 'PATCH /api/v1/me', 'POST /api/v1/auth/refresh', 'PATCH /api/v1/me']);
  });

  it('sign-out forgets the session even when the network fails', async () => {
    fakeApi({ 'POST /auth/verify': () => json(200, { data: { user, accessToken: 'A', expiresIn: 900 } }) });
    const s = await import('./session');
    await s.verifyCode({ email: 'a@b.mn' }, '123456');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await s.logout();
    expect(memory.get('solie:signed-in')).toBeUndefined();
    await expect(s.authRequest('/me')).rejects.toMatchObject({ status: 401 });
  });
});
