/**
 * Blocks and reports · SQL only (PLAN §7.3). A block hides two people from each other everywhere: search,
 * matching, offers, chat (the checks live in those queries; this file keeps the rows).
 */

/** True when either of the two blocked the other. */
const blockedBetween = async (db, a, b) => (await db.query(
  `SELECT 1 FROM blocks WHERE (user_id = $1 AND blocked_id = $2) OR (user_id = $2 AND blocked_id = $1) LIMIT 1`,
  [a, b],
)).rowCount > 0;

/** True when `userId` blocked `otherId` (one way: that person may lift it). */
const hasBlocked = async (db, userId, otherId) => (await db.query(
  'SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2', [userId, otherId],
)).rowCount > 0;

const block = async (db, userId, otherId) => (await db.query(
  'INSERT INTO blocks (user_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING created_at', [userId, otherId],
)).rowCount > 0;

const unblock = async (db, userId, otherId) => (await db.query(
  'DELETE FROM blocks WHERE user_id = $1 AND blocked_id = $2', [userId, otherId],
)).rowCount > 0;

/** People `userId` blocked, newest first (keyset on created_at, blocked_id). */
const blockedPage = async (db, userId, after, limit) => (await db.query(
  `SELECT b.blocked_id, b.created_at FROM blocks b
   WHERE b.user_id = $1 AND ($2::timestamptz IS NULL OR (b.created_at, b.blocked_id) < ($2::timestamptz, $3::bigint))
   ORDER BY b.created_at DESC, b.blocked_id DESC LIMIT $4`,
  [userId, after?.at || null, after?.id || null, limit],
)).rows;

/** A new open report, or the one this person already has open on the target: { id, created }. */
const insertReport = async (db, r) => {
  const row = (await db.query(
    `INSERT INTO reports (reporter_id, target_type, target_id, reason, body) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (reporter_id, target_type, target_id) WHERE status = 'open' DO NOTHING RETURNING id`,
    [r.reporterId, r.targetType, r.targetId, r.reason, r.body || ''],
  )).rows[0];
  if (row) return { id: String(row.id), created: true };
  const open = (await db.query(
    "SELECT id FROM reports WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3 AND status = 'open'",
    [r.reporterId, r.targetType, r.targetId],
  )).rows[0];
  return { id: String(open.id), created: false };
};

const reportsToday = async (db, userId, since) => Number((await db.query(
  'SELECT count(*) AS n FROM reports WHERE reporter_id = $1 AND created_at >= $2', [userId, since],
)).rows[0].n);

module.exports = { blockedBetween, hasBlocked, block, unblock, blockedPage, insertReport, reportsToday };
