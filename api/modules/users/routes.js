/**
 *   GET    /me          own account
 *   PATCH  /me          { displayName?, regionId? }
 *   DELETE /me          delete own account (signed in within the last 15 minutes)
 *   GET    /users/:id   public profile
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { userWriteLimiter } = require('../../middleware/rateLimit');
const { clearRefreshCookie, refreshCookieOf } = require('../auth/cookies');
const service = require('./service');

const router = express.Router();

const idParam = z.object({ id: z.string().regex(/^\d{1,18}$/, 'Буруу дугаар') });

router.get('/me', requireAuth, async (req, res) => {
  res.json({ data: await service.getMe(req.user.id) });
});

const patchBody = z.object({
  displayName: z.string().trim().min(2, 'Нэр 2-оос дээш тэмдэгт').max(40, 'Нэр 40 хүртэл тэмдэгт')
    .regex(/^[^<>]*$/, 'Нэрэнд < > ашиглахгүй').optional(),
  regionId: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
}).refine((v) => v.displayName !== undefined || v.regionId !== undefined, { message: 'Өөрчлөх зүйл алга', path: ['displayName'] });

router.patch('/me', requireAuth, userWriteLimiter, validate({ body: patchBody }), async (req, res) => {
  res.json({ data: await service.updateMe(req.user.id, req.body) });
});

router.delete('/me', requireAuth, userWriteLimiter, async (req, res) => {
  const result = await service.deleteMe(req.user);
  if (refreshCookieOf(req)) clearRefreshCookie(res);
  res.json({ data: result });
});

router.get('/users/:id', optionalAuth, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.getPublic(req.params.id, req.user?.id) });
});

module.exports = router;
