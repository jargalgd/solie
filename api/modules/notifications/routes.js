/**
 *   GET  /notifications?cursor=           newest first, with the words to show
 *   GET  /notifications/unread            { unread }
 *   POST /notifications/read              { ids? } (none: all)
 *   GET, PUT /me/notification-prefs       { email?, push?, muted?, quietFrom?, quietTo?, dailyLimit? }
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { userWriteLimiter } = require('../../middleware/rateLimit');
const service = require('./service');

const router = express.Router();
const ID = /^\d{1,18}$/;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'ЦЦ:ММ хэлбэрээр');

router.get('/notifications', requireAuth, validate({ query: z.object({ cursor: z.string().regex(ID).optional() }) }), async (req, res) => {
  res.json(await service.list(req.user.id, req.validQuery.cursor));
});

router.get('/notifications/unread', requireAuth, async (req, res) => {
  res.json({ data: await service.unread(req.user.id) });
});

router.post('/notifications/read', requireAuth, validate({ body: z.object({ ids: z.array(z.string().regex(ID)).max(100).optional() }) }), async (req, res) => {
  res.json({ data: await service.markRead(req.user.id, req.body.ids) });
});

router.get('/me/notification-prefs', requireAuth, async (req, res) => {
  res.json({ data: await service.getPrefs(req.user.id) });
});

const prefsBody = z.object({
  email: z.boolean().optional(),
  push: z.boolean().optional(),
  muted: z.array(z.enum(Object.keys(service.TYPES))).max(10).optional(),
  quietFrom: time.optional(),
  quietTo: time.optional(),
  dailyLimit: z.coerce.number().int().min(0).max(50).optional(),
});

router.put('/me/notification-prefs', requireAuth, userWriteLimiter, validate({ body: prefsBody }), async (req, res) => {
  res.json({ data: await service.putPrefs(req.user.id, req.body) });
});

module.exports = router;
