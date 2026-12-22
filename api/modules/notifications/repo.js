/** Notifications and their settings · SQL. */
const DEFAULT_PREFS = {
  push: true, email: true, muted_types: [], quiet_from: '22:00:00', quiet_to: '08:00:00', daily_limit: 10,
};

const prefsOf = async (db, userId) => (await db.query(
  'SELECT push, email, muted_types, quiet_from, quiet_to, daily_limit FROM notification_prefs WHERE user_id = $1', [userId],
)).rows[0] || { ...DEFAULT_PREFS };

const savePrefs = (db, userId, p) => db.query(
  `INSERT INTO notification_prefs (user_id, push, email, muted_types, quiet_from, quiet_to, daily_limit)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   ON CONFLICT (user_id) DO UPDATE SET push = $2, email = $3, muted_types = $4, quiet_from = $5, quiet_to = $6, daily_limit = $7`,
  [userId, p.push, p.email, p.muted_types, p.quiet_from, p.quiet_to, p.daily_limit],
);

/** A new notification; null when the same dedupe key was already used for this person. */
const insert = async (db, { userId, type, data, dedupeKey }) => (await db.query(
  `INSERT INTO notifications (user_id, type, data, dedupe_key) VALUES ($1, $2, $3, $4)
   ON CONFLICT (user_id, dedupe_key) DO NOTHING RETURNING id, created_at`,
  [userId, type, JSON.stringify(data || {}), dedupeKey || null],
)).rows[0] || null;

/** Alerts (want / mutual) the person got since `since` (the start of their day). */
const alertsSince = async (db, userId, since, types) => Number((await db.query(
  'SELECT count(*) AS n FROM notifications WHERE user_id = $1 AND created_at >= $2 AND type = ANY($3::text[])',
  [userId, since, types],
)).rows[0].n);

const page = async (db, userId, beforeId, limit) => (await db.query(
  `SELECT id, type, data, read_at, created_at FROM notifications
   WHERE user_id = $1 AND ($2::bigint IS NULL OR id < $2::bigint)
   ORDER BY id DESC LIMIT $3`,
  [userId, beforeId, limit],
)).rows;

const unreadCount = async (db, userId) => Number((await db.query(
  'SELECT count(*) AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId],
)).rows[0].n);

const markRead = async (db, userId, ids) => (await db.query(
  `UPDATE notifications SET read_at = now()
   WHERE user_id = $1 AND read_at IS NULL AND ($2::bigint[] IS NULL OR id = ANY($2::bigint[]))`,
  [userId, ids],
)).rowCount;

const findForDelivery = async (db, id) => (await db.query(
  `SELECT n.id, n.user_id, n.type, n.data, u.email, u.status
   FROM notifications n JOIN users u ON u.id = n.user_id WHERE n.id = $1`,
  [id],
)).rows[0] || null;

/**
 * The evening digest (PLAN §4.6): for each person with a place that has «notify» on, the active listings
 * published in the last day within that place's radius (not their own, nobody blocked), and how many of their
 * matches still wait unannounced. One row per person (their default place first).
 */
const digestCandidates = async (db, since) => (await db.query(
  `SELECT DISTINCT ON (p.user_id) p.user_id, p.label, n.count,
          (SELECT count(*) FROM matches m WHERE m.user_id = p.user_id AND m.notified_at IS NULL AND m.dismissed_at IS NULL) AS wanted
   FROM user_places p
   JOIN users u ON u.id = p.user_id AND u.status = 'active'
   CROSS JOIN LATERAL (
     SELECT count(*) AS count FROM listings l
     WHERE l.status = 'active' AND l.published_at >= $1 AND l.user_id <> p.user_id
       AND ST_DWithin(l.point, p.point, p.radius_m)
       AND NOT EXISTS (SELECT 1 FROM blocks b
         WHERE (b.user_id = p.user_id AND b.blocked_id = l.user_id) OR (b.user_id = l.user_id AND b.blocked_id = p.user_id))
   ) n
   WHERE p.notify AND n.count > 0
   ORDER BY p.user_id, p.is_default DESC, n.count DESC`,
  [since],
)).rows;

const markMatchesAnnounced = (db, userId) => db.query(
  'UPDATE matches SET notified_at = now() WHERE user_id = $1 AND notified_at IS NULL', [userId],
);

module.exports = { digestCandidates, markMatchesAnnounced, DEFAULT_PREFS, prefsOf, savePrefs, insert, alertsSince, page, unreadCount, markRead, findForDelivery };
