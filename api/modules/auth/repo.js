/**
 * Sessions · SQL (PLAN §7.3 `sessions`). One row per signed-in device; the refresh token's hash and the one before
 * it (a returning old token means someone kept a copy: the session is closed).
 */
const insertSession = (db, { id, userId, client, refreshHash, userAgent, ip, expiresAt }) => db.query(
  `INSERT INTO sessions (id, user_id, client, refresh_hash, user_agent, ip, expires_at)
   VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  [id, userId, client, refreshHash, userAgent ? String(userAgent).slice(0, 300) : null, ip || null, expiresAt],
);

const findSessionForUpdate = async (db, id) => (await db.query(
  `SELECT id, user_id, client, refresh_hash, prev_hash, expires_at, revoked_at, created_at
   FROM sessions WHERE id = $1 FOR UPDATE`,
  [id],
)).rows[0] || null;

const rotateSession = (db, id, refreshHash, expiresAt) => db.query(
  `UPDATE sessions SET prev_hash = refresh_hash, refresh_hash = $2, expires_at = $3, last_used_at = now()
   WHERE id = $1`,
  [id, refreshHash, expiresAt],
);

const revokeSession = (db, id) => db.query(
  'UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
  [id],
);

const revokeUserSessions = (db, userId) => db.query(
  'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
  [userId],
);

const deleteSessionDevices = (db, sessionId) => db.query('DELETE FROM devices WHERE session_id = $1', [sessionId]);
const deleteUserDevices = (db, userId) => db.query('DELETE FROM devices WHERE user_id = $1', [userId]);

/**
 * For requireAuth, in one query: the user of an open session. Null when the session is closed, expired, or not
 * this user's.
 */
const findSessionUser = async (db, { userId, sessionId }) => (await db.query(
  `SELECT u.id, u.role, u.status, s.created_at AS session_created_at, s.client, s.step_up_at,
          u.totp_enabled_at IS NOT NULL AS totp_on
   FROM sessions s JOIN users u ON u.id = s.user_id
   WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL AND s.expires_at > now()`,
  [sessionId, userId],
)).rows[0] || null;

module.exports = {
  insertSession, findSessionForUpdate, rotateSession, revokeSession, revokeUserSessions,
  deleteSessionDevices, deleteUserDevices, findSessionUser,
};
