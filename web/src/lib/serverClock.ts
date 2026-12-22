/**
 * The server's clock on the page: the visitor's computer may be wrong or in another time zone, so "today" and
 * "2 hours ago" follow the API's clock (GET /api/v1/time) in Ulaanbaatar time (+08:00, no daylight saving).
 * Read once per page; the gap to the page's clock is kept. Adapted from Webmix src/lib/serverClock.ts.
 */
import { API_BASE } from './api';

export const UB_TIME_ZONE = 'Asia/Ulaanbaatar';
const UB_OFFSET_MS = 8 * 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;

let offsetMs = 0;
let version = 0;
let running: Promise<void> | null = null;
let failedAt = 0;
const listeners = new Set<() => void>();

const pad = (n: number) => String(n).padStart(2, '0');

/** The server said `serverMs` for a request sent at `sentAt`, answered at `gotAt`: the gap at the middle. */
export const noteServerTime = (serverMs: number, sentAt: number, gotAt = Date.now()) => {
  if (!Number.isFinite(serverMs)) return;
  const next = Math.round(serverMs - (sentAt + gotAt) / 2);
  if (version > 0 && Math.abs(next - offsetMs) < 1000) return;
  offsetMs = next;
  version += 1;
  listeners.forEach((listener) => listener());
};

export const syncServerClock = (): Promise<void> => {
  if (typeof window === 'undefined') return Promise.resolve();
  if (!running) {
    if (failedAt && Date.now() - failedAt < RETRY_MS) return Promise.resolve();
    const sentAt = Date.now();
    running = fetch(`${API_BASE}/time`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body: { data?: { epochMs?: number } }) => { failedAt = 0; noteServerTime(Number(body?.data?.epochMs), sentAt); })
      .catch(() => { failedAt = Date.now(); running = null; });
  }
  return running;
};

export const serverNowMs = () => {
  if (!running && version === 0) void syncServerClock();
  return Date.now() + offsetMs;
};

const msOf = (value: number | string | Date) => (value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value));

/** "YYYY-MM-DD" in Ulaanbaatar. */
export const ubDate = (value: number | string | Date = serverNowMs()) => {
  const ms = msOf(value);
  return Number.isFinite(ms) ? new Date(ms + UB_OFFSET_MS).toISOString().slice(0, 10) : '';
};

/** "YYYY.MM.DD HH:MM" in Ulaanbaatar. */
export const ubStamp = (value: number | string | Date = serverNowMs()) => {
  const ms = msOf(value);
  if (!Number.isFinite(ms)) return '';
  const u = new Date(ms + UB_OFFSET_MS);
  return `${u.getUTCFullYear()}.${pad(u.getUTCMonth() + 1)}.${pad(u.getUTCDate())} ${pad(u.getUTCHours())}:${pad(u.getUTCMinutes())}`;
};

export const onServerClock = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const serverClockVersion = () => version;

/** Tests only. */
export const resetServerClock = () => { offsetMs = 0; version = 0; running = null; failedAt = 0; };
