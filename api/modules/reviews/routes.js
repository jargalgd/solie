/**
 *   POST /offers/:id/review     { rating: 1–5, body? }  after a completed deal, once per side
 *   GET  /users/:id/reviews     newest first
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { offerLimiter } = require('../../middleware/rateLimit');
const service = require('./service');

const router = express.Router();
const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });

const body = z.object({
  rating: z.coerce.number().int().min(1, '1–5 од').max(5, '1–5 од'),
  body: z.string().trim().max(1000, '1000 хүртэл тэмдэгт').optional(),
});

router.post('/offers/:id/review', requireAuth, offerLimiter, validate({ params: idParam, body }), async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.params.id, req.body) });
});

router.get('/users/:id/reviews', validate({ params: idParam, query: z.object({ cursor: z.string().regex(ID).optional() }) }), async (req, res) => {
  res.json(await service.ofUser(req.params.id, req.validQuery.cursor));
});

module.exports = router;
