/**
 * Who is calling. `Authorization: Bearer <access token>` for web and app alike (PLAN §8.1).
 *   requireAuth   → 401 without a valid token and open session; 403 when the account is blocked.
 *   optionalAuth  → req.user or nothing, never an error (public pages that show more to a signed-in person).
 *   requireRole('moderator' | 'admin')
 * req.user = { id, role, sessionId, sessionCreatedAt, client }.
 */
const { getPool } = require('../config/db');
const { unauthorized, forbidden } = require('../core/errors');
const { readAccessToken } = require('../modules/auth/tokens');
const { findSessionUser } = require('../modules/auth/repo');

const bearerOf = (req) => {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

/** { user, reason } — reason 'missing' | 'expired' | 'invalid' | 'blocked' when there is no usable user. */
const userFromRequest = async (req) => {
  const token = bearerOf(req);
  if (!token) return { user: null, reason: 'missing' };
  const { claims, reason } = readAccessToken(token);
  if (!claims) return { user: null, reason };
  const row = await findSessionUser(getPool(), claims);
  if (!row || row.status === 'deleted') return { user: null, reason: 'invalid' };
  if (row.status === 'blocked') return { user: null, reason: 'blocked' };
  return {
    user: {
      id: String(row.id), role: row.role, sessionId: claims.sessionId, sessionCreatedAt: row.session_created_at, client: row.client,
      stepUpAt: row.step_up_at, totpOn: row.totp_on,
    },
    reason: null,
  };
};

const requireAuth = async (req, _res, next) => {
  const { user, reason } = await userFromRequest(req);
  if (!user) {
    if (reason === 'blocked') throw forbidden('Таны бүртгэл хаагдсан байна', 'USER_BLOCKED');
    if (reason === 'expired') throw unauthorized('Нэвтрэлтийн хугацаа дууссан', 'TOKEN_EXPIRED');
    throw unauthorized('Нэвтэрнэ үү', 'UNAUTHORIZED');
  }
  req.user = user;
  next();
};

const optionalAuth = async (req, _res, next) => {
  const { user } = await userFromRequest(req);
  if (user) req.user = user;
  next();
};

const RANK = { user: 0, moderator: 1, admin: 2 };
const requireRole = (role) => (req, _res, next) => {
  if (!req.user || RANK[req.user.role] < RANK[role]) throw forbidden();
  next();
};

module.exports = { requireAuth, optionalAuth, requireRole, bearerOf, userFromRequest };
