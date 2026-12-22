/**
 * /api/v1/auth (PLAN §8.2). Web and app use the same routes; they differ only in where the refresh token lives:
 *   web (client: 'web')          → httpOnly cookie, never in the body; requests that use it must come from APP_ORIGIN
 *   app (client: 'ios'|'android') → in the body; the app keeps it in Keychain / Keystore
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth, userFromRequest } = require('../../middleware/auth');
const { verifyLimiter, refreshLimiter } = require('../../middleware/rateLimit');
const { unauthorized } = require('../../core/errors');
const { withContact } = require('./contact');
const cookies = require('./cookies');
const service = require('./service');

const router = express.Router();

const ctxOf = (req, clientType) => ({ ip: req.ip || null, userAgent: req.get('user-agent') || null, clientType });

/** The answer for a sign-in / refresh: a web client gets the refresh token as a cookie, not in the body. */
const answerTokens = (res, result, isWeb, status = 200) => {
  const { refreshToken, ...rest } = result;
  if (isWeb) {
    cookies.setRefreshCookie(res, refreshToken);
    return res.status(status).json({ data: rest });
  }
  return res.status(status).json({ data: { ...rest, refreshToken } });
};

router.post('/otp', validate({ body: withContact() }), async (req, res) => {
  res.status(202).json({ data: await service.requestCode(req.body.contact, { ip: req.ip }) });
});

const verifyBody = withContact({
  code: z.string().trim().regex(/^\d{6}$/, '6 оронтой код оруулна уу'),
  client: z.enum(['web', 'ios', 'android']).default('web'),
});

router.post('/verify', verifyLimiter, validate({ body: verifyBody }), async (req, res) => {
  const isWeb = req.body.client === 'web';
  if (isWeb) cookies.assertSameOrigin(req);
  const result = await service.verifyCode(req.body.contact, req.body.code, ctxOf(req, req.body.client));
  answerTokens(res, result, isWeb);
});

const refreshBody = z.object({ refreshToken: z.string().max(200).optional() });

router.post('/refresh', refreshLimiter, validate({ body: refreshBody }), async (req, res) => {
  if (req.body.refreshToken) {
    answerTokens(res, await service.refresh(req.body.refreshToken, 'app'), false);
    return;
  }
  cookies.assertSameOrigin(req);
  const token = cookies.refreshCookieOf(req);
  if (!token) throw unauthorized('Нэвтрээгүй байна', 'REFRESH_INVALID');
  try {
    answerTokens(res, await service.refresh(token, 'web'), true);
  } catch (error) {
    cookies.clearRefreshCookie(res);
    throw error;
  }
});

/** Bearer token (its session), or else the refresh token (body for the app, cookie for the web). */
router.post('/logout', refreshLimiter, validate({ body: refreshBody }), async (req, res) => {
  const { user } = await userFromRequest(req);
  const cookieToken = cookies.refreshCookieOf(req);
  if (!user && !req.body.refreshToken && cookieToken) cookies.assertSameOrigin(req);
  await service.logout({ sessionId: user?.sessionId, refreshToken: req.body.refreshToken || cookieToken });
  if (cookieToken) cookies.clearRefreshCookie(res);
  res.json({ data: { ok: true } });
});

router.post('/logout-all', requireAuth, async (req, res) => {
  await service.logoutAll(req.user.id);
  if (cookies.refreshCookieOf(req)) cookies.clearRefreshCookie(res);
  res.json({ data: { ok: true } });
});

module.exports = router;
