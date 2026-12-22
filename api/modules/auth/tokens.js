/**
 * Tokens (PLAN §6.1). Adapted from Webmix modules/members/tokens.js.
 *
 * Access token: JWT { typ: 'access', sub: '<userId>', sid: '<sessionId>' }, issuer and audience `solie`, 15 minutes.
 * Web keeps it in memory only; the app in memory too. Every request also checks the session is still open, so a
 * sign-out ends the access token at once.
 * Refresh token: "<sessionId>.<random>", opaque; only its SHA-256 is stored. 60 days, a new one on every use.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../../config/env');

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_DAYS = 60;
const ISSUER = 'solie';
const AUDIENCE = 'solie';

const signAccessToken = ({ userId, sessionId }) => jwt.sign(
  { typ: 'access', sid: sessionId },
  env().jwtSecret,
  { algorithm: 'HS256', expiresIn: ACCESS_TTL_SECONDS, subject: String(userId), issuer: ISSUER, audience: AUDIENCE },
);

/** { claims: { userId, sessionId } } or { claims: null, reason: 'expired' | 'invalid' }. */
const readAccessToken = (token) => {
  try {
    const claims = jwt.verify(String(token || ''), env().jwtSecret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    if (claims.typ !== 'access' || !/^\d+$/.test(String(claims.sub || '')) || !claims.sid) return { claims: null, reason: 'invalid' };
    return { claims: { userId: String(claims.sub), sessionId: String(claims.sid) }, reason: null };
  } catch (error) {
    return { claims: null, reason: error?.name === 'TokenExpiredError' ? 'expired' : 'invalid' };
  }
};

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const newRefreshToken = (sessionId) => `${sessionId}.${crypto.randomBytes(32).toString('base64url')}`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "<sessionId>.<random>" → { sessionId, hash } or null. */
const parseRefreshToken = (value) => {
  const raw = String(value || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0 || raw.length - dot < 20) return null;
  const sessionId = raw.slice(0, dot);
  if (!UUID_RE.test(sessionId)) return null;
  return { sessionId, hash: sha256(raw) };
};

const sameHash = (a, b) => {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

const refreshExpiry = (from = Date.now()) => new Date(from + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

module.exports = {
  ACCESS_TTL_SECONDS, REFRESH_TTL_DAYS, signAccessToken, readAccessToken, sha256, newRefreshToken, parseRefreshToken, sameHash, refreshExpiry,
};
