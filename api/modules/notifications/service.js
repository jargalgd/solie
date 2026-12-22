/**
 * Notifications (PLAN §4.6): the in-site inbox now, e-mail beside it, push in phase 4.
 *   - a type the person switched off is not made at all;
 *   - alerts (a want matched, a mutual match) count to a daily limit (10); past it they wait for the evening digest;
 *     offers, messages and deal reminders do not count;
 *   - the inbox row is made at once; e-mail (and later push) is a `notify` job, held until the quiet hours end.
 */
const { getPool } = require('../../config/db');
const { enqueue } = require('../../core/jobs');
const { now, UTC_OFFSET_MIN } = require('../../core/clock');
const repo = require('./repo');
const { render } = require('./render');

const ALERT_TYPES = ['match_want', 'match_mutual'];
/** What a person may switch off, with the words for the settings screen. */
const TYPES = {
  match_want: 'Хэрэгтэй зүйл гарсан',
  match_mutual: 'Харилцан таарсан',
  nearby_digest: 'Ойролцоох шинэ зар (өдөрт нэг)',
  offer: 'Санал, хариу',
  message: 'Мессеж',
  deal: 'Солилцооны сануулга',
  review: 'Үнэлгээ',
  report: 'Гомдлын хариу',
  moderation: 'Зарын шалгалт',
};

const minutesOf = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + (m || 0);
};

/** The end of the quiet hours when `at` is inside them, else null. Ulaanbaatar clock; the window may cross midnight. */
const quietUntil = (prefs, at = now()) => {
  const from = minutesOf(prefs.quiet_from);
  const to = minutesOf(prefs.quiet_to);
  if (from === to) return null;
  const local = new Date(at.getTime() + UTC_OFFSET_MIN * 60000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const inside = from < to ? minute >= from && minute < to : minute >= from || minute < to;
  if (!inside) return null;
  const end = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), Math.floor(to / 60), to % 60) - UTC_OFFSET_MIN * 60000);
  if (end <= at) end.setUTCDate(end.getUTCDate() + 1);
  return end;
};

/** The start of the person's (Ulaanbaatar) day. */
const dayStart = (at = now()) => {
  const local = new Date(at.getTime() + UTC_OFFSET_MIN * 60000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - UTC_OFFSET_MIN * 60000);
};

/**
 * Makes a notification inside the caller's transaction. Returns { id } or { skipped: 'muted' | 'limit' | 'duplicate' }.
 */
const notify = async (db, { userId, type, data, dedupeKey }) => {
  const prefs = await repo.prefsOf(db, userId);
  if (prefs.muted_types.includes(type)) return { skipped: 'muted' };
  if (ALERT_TYPES.includes(type) && await repo.alertsSince(db, userId, dayStart(), ALERT_TYPES) >= prefs.daily_limit) {
    return { skipped: 'limit' };
  }
  const row = await repo.insert(db, { userId, type, data, dedupeKey });
  if (!row) return { skipped: 'duplicate' };
  if (prefs.email) {
    await enqueue(db, { type: 'notify', payload: { notificationId: String(row.id) }, runAt: quietUntil(prefs), uniqueKey: `notify:${row.id}` });
  }
  return { id: String(row.id) };
};

const toItem = (row) => ({
  id: String(row.id), type: row.type, ...render(row), data: row.data, read: Boolean(row.read_at), createdAt: row.created_at,
});

const PAGE = 20;
const list = async (userId, cursor) => {
  const rows = await repo.page(getPool(), userId, cursor || null, PAGE + 1);
  const data = rows.slice(0, PAGE).map(toItem);
  return { data, next: rows.length > PAGE ? data[data.length - 1].id : null };
};

const unread = async (userId) => ({ unread: await repo.unreadCount(getPool(), userId) });

const markRead = async (userId, ids) => ({ marked: await repo.markRead(getPool(), userId, ids?.length ? ids : null) });

const toPrefs = (p) => ({
  email: p.email,
  push: p.push,
  muted: p.muted_types,
  quietFrom: String(p.quiet_from).slice(0, 5),
  quietTo: String(p.quiet_to).slice(0, 5),
  dailyLimit: p.daily_limit,
  types: Object.entries(TYPES).map(([type, label]) => ({ type, label })),
});

const getPrefs = async (userId) => toPrefs(await repo.prefsOf(getPool(), userId));

const putPrefs = async (userId, input) => {
  const db = getPool();
  const current = await repo.prefsOf(db, userId);
  const next = {
    push: input.push ?? current.push,
    email: input.email ?? current.email,
    muted_types: input.muted ?? current.muted_types,
    quiet_from: input.quietFrom ?? current.quiet_from,
    quiet_to: input.quietTo ?? current.quiet_to,
    daily_limit: input.dailyLimit ?? current.daily_limit,
  };
  await repo.savePrefs(db, userId, next);
  return toPrefs(await repo.prefsOf(db, userId));
};

module.exports = { notify, list, unread, markRead, getPrefs, putPrefs, quietUntil, dayStart, TYPES, ALERT_TYPES };
