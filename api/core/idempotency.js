/**
 * Idempotency-Key (PLAN §8.1): a write sent twice with the same key (a phone network that dropped the answer)
 * runs once; the second call gets the first answer. The same key with another body → 422. A key still being
 * worked on → 409. Keys belong to the signed-in user. Rows older than a day go with rows_cleanup.
 *
 * Use after requireAuth: router.post('/…', requireAuth, idempotent(), handler). Without the header the request
 * runs as usual; use requireIdempotencyKey where a retry must never double the write.
 * Adapted from Webmix core/idempotency.js (scope = user_id, PLAN §7.3).
 */
const crypto = require('crypto');
const { getPool } = require('../config/db');
const { AppError, conflict, unprocessable, badRequest } = require('./errors');

const KEY = /^[A-Za-z0-9_.:-]{8,128}$/;

const hashOf = (req) => crypto.createHash('sha256')
  .update(`${req.method} ${req.baseUrl}${req.path}\n${JSON.stringify(req.body ?? null)}`)
  .digest('hex');

/** The stored answer for (user, key), or null when the key is new (and now reserved for this request). */
const reserve = async (db, userId, key, requestHash) => {
  const inserted = await db.query(
    `INSERT INTO idempotency_keys (user_id, key, request_hash) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, key) DO NOTHING RETURNING key`,
    [userId, key, requestHash],
  );
  if (inserted.rowCount) return null;
  const row = (await db.query(
    'SELECT request_hash, status_code, response FROM idempotency_keys WHERE user_id = $1 AND key = $2',
    [userId, key],
  )).rows[0];
  if (!row) return null;
  if (row.request_hash !== requestHash) throw unprocessable('Ижил түлхүүрийг өөр хүсэлтэд ашигласан байна', 'IDEMPOTENCY_MISMATCH');
  if (row.status_code === null) throw conflict('Энэ хүсэлт боловсруулагдаж байна', 'IDEMPOTENCY_IN_PROGRESS');
  return { status: row.status_code, body: row.response };
};

const store = (db, userId, key, status, body) => db.query(
  'UPDATE idempotency_keys SET status_code = $3, response = $4 WHERE user_id = $1 AND key = $2',
  [userId, key, status, JSON.stringify(body ?? null)],
).catch((error) => console.error('idempotency store failed:', error.message));

const release = (db, userId, key) => db.query(
  'DELETE FROM idempotency_keys WHERE user_id = $1 AND key = $2 AND status_code IS NULL',
  [userId, key],
).catch(() => {});

const idempotent = ({ db } = {}) => async (req, res, next) => {
  const key = String(req.get('Idempotency-Key') || '').trim();
  if (!key) return next();
  if (!KEY.test(key)) return next(badRequest('Idempotency-Key буруу байна (8–128 тэмдэгт)', 'IDEMPOTENCY_KEY_INVALID'));
  if (!req.user) return next(new AppError(500, 'IDEMPOTENCY_NO_USER', 'idempotent() must follow requireAuth'));
  const pool = db || getPool();
  const userId = req.user.id;
  try {
    const replay = await reserve(pool, userId, key, hashOf(req));
    if (replay) {
      res.set('Idempotent-Replayed', 'true');
      return res.status(replay.status).json(replay.body);
    }
  } catch (error) {
    return next(error);
  }
  // the first call: keep what the handler answers (a 5xx is not kept, so a retry may succeed)
  const json = res.json.bind(res);
  res.json = (body) => {
    const status = res.statusCode || 200;
    if (status < 500) void store(pool, userId, key, status, body);
    else void release(pool, userId, key);
    return json(body);
  };
  res.on('close', () => { if (!res.writableEnded) void release(pool, userId, key); });
  return next();
};

const requireIdempotencyKey = (req, _res, next) => {
  if (String(req.get('Idempotency-Key') || '').trim()) return next();
  return next(badRequest('Idempotency-Key толгой заавал', 'IDEMPOTENCY_KEY_REQUIRED'));
};

module.exports = { idempotent, requireIdempotencyKey, hashOf };
