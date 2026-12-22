/**
 * The authenticator app for staff (PLAN §10). The secret is stored sealed (core/totp.js); it is shown once, at
 * setup, and only until the first right code turns it on. A lost phone: `node scripts/make-admin.js --reset-2fa`.
 *   GET  /admin/2fa          { enabled, verified, until }
 *   POST /admin/2fa/setup    { secret, uri }        (only while not enabled)
 *   POST /admin/2fa/enable   { code }               turns it on and counts as this session's step
 *   POST /admin/2fa/verify   { code }               this session's step, good for 12 hours
 */
const express = require('express');
const { z } = require('zod');
const { getPool } = require('../../config/db');
const { validate } = require('../../middleware/validate');
const { requireStaffLogin, stepUpFresh, STEP_UP_HOURS } = require('../../middleware/staff');
const { staffCodeLimiter } = require('../../middleware/rateLimit');
const { badRequest, conflict } = require('../../core/errors');
const totp = require('../../core/totp');
const { audit } = require('../../core/audit');
const usersRepo = require('../users/repo');
const repo = require('./repo');

const router = express.Router();

const codeLimiter = staffCodeLimiter;

const codeBody = z.object({ code: z.string().trim().regex(/^\d{6}$/, '6 оронтой код') });

const untilOf = (at) => new Date(new Date(at).getTime() + STEP_UP_HOURS * 3600000).toISOString();

router.get('/admin/2fa', requireStaffLogin, async (req, res) => {
  const verified = req.user.totpOn && stepUpFresh(req.user);
  res.json({ data: { enabled: req.user.totpOn, verified, until: verified ? untilOf(req.user.stepUpAt) : null, role: req.user.role } });
});

router.post('/admin/2fa/setup', requireStaffLogin, async (req, res) => {
  const db = getPool();
  if (req.user.totpOn) throw conflict('Аль хэдийн тохируулсан', 'ADMIN_2FA_ENABLED');
  const secret = totp.newSecret();
  await repo.setTotpPending(db, req.user.id, totp.seal(secret));
  const me = await usersRepo.findById(db, req.user.id);
  res.json({ data: { secret, uri: totp.uri(secret, me.display_name || `staff-${req.user.id}`) } });
});

router.post('/admin/2fa/enable', requireStaffLogin, codeLimiter, validate({ body: codeBody }), async (req, res) => {
  const db = getPool();
  const row = await repo.totpOf(db, req.user.id);
  if (row.totp_enabled_at) throw conflict('Аль хэдийн тохируулсан', 'ADMIN_2FA_ENABLED');
  if (!row.totp_pending) throw badRequest('Эхлээд тохиргоог эхлүүлнэ үү', 'ADMIN_2FA_NO_SETUP');
  if (!totp.verify(totp.open(row.totp_pending), req.body.code)) throw badRequest('Код буруу байна', 'ADMIN_2FA_WRONG', { fields: { code: 'Код буруу' } });
  await repo.enableTotp(db, req.user.id);
  const at = await repo.markStepUp(db, req.user.sessionId);
  await audit(db, { actorId: req.user.id, action: '2fa.enable', targetType: 'user', targetId: req.user.id });
  res.json({ data: { enabled: true, verified: true, until: untilOf(at) } });
});

router.post('/admin/2fa/verify', requireStaffLogin, codeLimiter, validate({ body: codeBody }), async (req, res) => {
  const db = getPool();
  const row = await repo.totpOf(db, req.user.id);
  if (!row.totp_enabled_at) throw badRequest('Хоёр шатлалт нэвтрэлтээ тохируулна уу', 'ADMIN_2FA_SETUP_REQUIRED');
  if (!totp.verify(totp.open(row.totp_secret), req.body.code)) throw badRequest('Код буруу байна', 'ADMIN_2FA_WRONG', { fields: { code: 'Код буруу' } });
  const at = await repo.markStepUp(db, req.user.sessionId);
  res.json({ data: { enabled: true, verified: true, until: untilOf(at) } });
});

module.exports = router;
