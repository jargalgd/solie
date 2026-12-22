/**
 * The admin side (PLAN §10 «Админд хоёр шатлалт нэвтрэлт»): a moderator or admin, with a TOTP code given on this
 * session within the last 12 hours. The screen reads the codes:
 *   403 FORBIDDEN                  not staff
 *   403 ADMIN_2FA_SETUP_REQUIRED   no authenticator app yet → /admin/2fa/setup
 *   403 ADMIN_2FA_REQUIRED         this session has not given a code (or it is older than 12 h) → /admin/2fa/verify
 */
const { requireAuth } = require('./auth');
const { forbidden } = require('../core/errors');

const STEP_UP_HOURS = 12;
const RANK = { user: 0, moderator: 1, admin: 2 };

const isStaff = (user, role = 'moderator') => Boolean(user && RANK[user.role] >= RANK[role]);

const stepUpFresh = (user, at = Date.now()) => Boolean(user.stepUpAt && at - new Date(user.stepUpAt) < STEP_UP_HOURS * 3600000);

/** requireAuth, then the role, then the second step. */
const requireStaff = (role = 'moderator') => [requireAuth, (req, _res, next) => {
  if (!isStaff(req.user, role)) throw forbidden();
  if (!req.user.totpOn) throw forbidden('Хоёр шатлалт нэвтрэлтээ тохируулна уу', 'ADMIN_2FA_SETUP_REQUIRED');
  if (!stepUpFresh(req.user)) throw forbidden('Баталгаажуулах кодоо оруулна уу', 'ADMIN_2FA_REQUIRED');
  next();
}];

/** Staff without the second step: only for the 2FA routes themselves. */
const requireStaffLogin = [requireAuth, (req, _res, next) => {
  if (!isStaff(req.user)) throw forbidden();
  next();
}];

module.exports = { requireStaff, requireStaffLogin, isStaff, stepUpFresh, STEP_UP_HOURS };
