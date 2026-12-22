/**
 * One-time sign-in codes (PLAN §10): 6 digits, 10 minutes, 5 tries. Only an HMAC of the code is stored.
 * A new code for the same target makes the earlier unused one stop working.
 * Limits counted in the `otps` table (so they hold across processes): per target, per IP, and a daily total of
 * SMS (their cost). Adapted from Webmix modules/members/otp.js (no web, no purpose).
 */
const crypto = require('crypto');
const { env } = require('../../config/env');

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const LIMITS = {
  targetCooldownSeconds: 60,     // one code per minute to the same contact
  targetPerHour: 5,
  ipPerHour: 20,
};

const hashCode = (target, code) => crypto
  .createHmac('sha256', env().jwtSecret)
  .update(`otp:${String(target).toLowerCase()}:${String(code)}`)
  .digest('hex');

const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

/**
 * Which limit a new code to `target` from `ip` would break: null when none, else
 * 'cooldown' | 'target' | 'ip' | 'daily'.
 */
const limitHit = async (client, { target, channel, ip }) => {
  const row = (await client.query(
    `SELECT
       count(*) FILTER (WHERE target = $1 AND created_at > now() - ($3::int * INTERVAL '1 second')) AS recent,
       count(*) FILTER (WHERE target = $1 AND created_at > now() - INTERVAL '1 hour') AS target_hour,
       count(*) FILTER (WHERE $2::inet IS NOT NULL AND ip = $2::inet AND created_at > now() - INTERVAL '1 hour') AS ip_hour,
       count(*) FILTER (WHERE channel = $4 AND created_at > date_trunc('day', now())) AS channel_day
     FROM otps
     WHERE created_at > LEAST(now() - INTERVAL '1 hour', date_trunc('day', now()))`,
    [target, ip || null, LIMITS.targetCooldownSeconds, channel],
  )).rows[0];
  if (Number(row.recent) > 0) return 'cooldown';
  if (Number(row.target_hour) >= LIMITS.targetPerHour) return 'target';
  if (Number(row.ip_hour) >= LIMITS.ipPerHour) return 'ip';
  if (channel === 'sms' && Number(row.channel_day) >= env().otpDailyLimit) return 'daily';
  return null;
};

/** A fresh code for `target`; earlier unused ones stop working. Returns the plain code (for the send job only). */
const createOtp = async (client, { target, channel, ip }) => {
  await client.query(
    'UPDATE otps SET expires_at = now() WHERE target = $1 AND used_at IS NULL AND expires_at > now()',
    [target],
  );
  const code = newCode();
  await client.query(
    `INSERT INTO otps (target, channel, code_hash, ip, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5::int * INTERVAL '1 minute'))`,
    [target, channel, hashCode(target, code), ip || null, OTP_TTL_MINUTES],
  );
  return code;
};

/**
 * Check a code: { ok: true } (now used) or { ok: false, reason: 'missing' | 'wrong', attemptsLeft? }.
 * Runs its statements one by one, outside any transaction, so a wrong try is counted even if the request then fails.
 */
const consumeOtp = async (db, { target, code }) => {
  const clean = String(code ?? '').replace(/\s+/g, '');
  const tried = await db.query(
    `UPDATE otps SET attempts = attempts + 1
     WHERE id = (
       SELECT id FROM otps
       WHERE target = $1 AND used_at IS NULL AND expires_at > now() AND attempts < $2
       ORDER BY created_at DESC, id DESC LIMIT 1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING id, code_hash, attempts`,
    [target, OTP_MAX_ATTEMPTS],
  );
  const row = tried.rows[0];
  if (!row) return { ok: false, reason: 'missing' };
  const expected = Buffer.from(row.code_hash, 'utf8');
  const given = Buffer.from(/^\d{6}$/.test(clean) ? hashCode(target, clean) : '', 'utf8');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return { ok: false, reason: 'wrong', attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - Number(row.attempts)) };
  }
  const used = await db.query('UPDATE otps SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id', [row.id]);
  return used.rowCount ? { ok: true } : { ok: false, reason: 'missing' };
};

module.exports = { OTP_TTL_MINUTES, OTP_MAX_ATTEMPTS, LIMITS, hashCode, newCode, limitHit, createOtp, consumeOtp };
