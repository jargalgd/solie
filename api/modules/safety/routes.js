/**
 * Blocks and reports (PLAN §8.2):
 *   GET    /blocks?cursor=          the people I blocked
 *   PUT    /blocks/:userId          block (their open offers with me end)
 *   DELETE /blocks/:userId          lift it
 *   POST   /reports                 { targetType: listing | user | conversation | review, targetId, reason, body? }
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { userWriteLimiter, reportLimiter } = require('../../middleware/rateLimit');
const { badRequest } = require('../../core/errors');
const service = require('./service');

const router = express.Router();
const ID = /^\d{1,18}$/;
const userParam = z.object({ userId: z.string().regex(ID, 'Буруу дугаар') });

const encode = (next) => (next ? Buffer.from(JSON.stringify([next.at, next.id])).toString('base64url') : null);
const decode = (cursor) => {
  if (!cursor) return null;
  try {
    const [at, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Number.isNaN(Date.parse(at)) || !ID.test(String(id))) throw new Error('bad');
    return { at, id };
  } catch {
    throw badRequest('Хуудасны заагч буруу', 'CURSOR_INVALID');
  }
};

router.get('/blocks', requireAuth, validate({ query: z.object({ cursor: z.string().max(200).optional() }) }), async (req, res) => {
  const page = await service.list(req.user.id, decode(req.validQuery.cursor));
  res.json({ data: page.data, next: encode(page.next) });
});

router.put('/blocks/:userId', requireAuth, userWriteLimiter, validate({ params: userParam }), async (req, res) => {
  res.json({ data: await service.block(req.user.id, req.params.userId) });
});

router.delete('/blocks/:userId', requireAuth, userWriteLimiter, validate({ params: userParam }), async (req, res) => {
  res.json({ data: await service.unblock(req.user.id, req.params.userId) });
});

const REASONS = ['prohibited', 'fraud', 'fake', 'abuse', 'spam', 'other'];
const reportBody = z.object({
  targetType: z.enum(['listing', 'user', 'conversation', 'review']),
  targetId: z.string().regex(ID, 'Буруу дугаар'),
  reason: z.enum(REASONS, { message: 'Шалтгаанаа сонгоно уу' }),
  body: z.string().trim().max(1000, '1000 хүртэл тэмдэгт').optional(),
}).refine((v) => v.reason !== 'other' || (v.body && v.body.length >= 5), { message: 'Юу болсныг товч бичнэ үү', path: ['body'] });

router.post('/reports', requireAuth, reportLimiter, validate({ body: reportBody }), async (req, res) => {
  const result = await service.report(req.user.id, req.body);
  res.status(result.created ? 201 : 200).json({ data: result });
});

module.exports = router;
