/**
 * Offers (PLAN §8.2):
 *   POST /listings/:id/offers      { kind: swap | price | free, itemIds?, cash?: { amount, payer: me | them }, amount?, note? }
 *                                  Idempotency-Key required (a retry never sends a second offer)
 *   GET  /listings/:id/offers      the owner: open offers on one listing
 *   GET  /offers?box=in|out&state=open|done&cursor=
 *   GET  /offers/:id
 *   POST /offers/:id/accept | decline | cancel | confirm
 *   POST /offers/:id/counter       { itemIds?, cash?, amount?, note? }
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { offerLimiter } = require('../../middleware/rateLimit');
const { idempotent, requireIdempotencyKey } = require('../../core/idempotency');
const service = require('./service');
const { MAX_ITEMS } = require('./rules');

const router = express.Router();

const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });
const money = z.coerce.number().int('Бүхэл төгрөг').positive('0-ээс их').max(10_000_000_000, 'Хэт их дүн');

const terms = {
  itemIds: z.array(z.string().regex(ID)).min(1, 'Солих бараагаа сонгоно уу').max(MAX_ITEMS, `${MAX_ITEMS} хүртэл бараа`).optional(),
  cash: z.object({
    amount: z.coerce.number().int('Бүхэл төгрөг').min(0).max(10_000_000_000),
    payer: z.enum(['me', 'them']),
  }).optional(),
  amount: money.optional(),
  note: z.string().trim().max(500, '500 хүртэл тэмдэгт').optional(),
};

const createBody = z.object({ kind: z.enum(['swap', 'price', 'free']), ...terms });
const counterBody = z.object(terms)
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Өөрчлөх зүйл алга', path: ['amount'] });

router.post('/listings/:id/offers', requireAuth, offerLimiter, requireIdempotencyKey, idempotent(),
  validate({ params: idParam, body: createBody }), async (req, res) => {
    res.status(201).json({ data: await service.create(req.user.id, req.params.id, req.body) });
  });

const pageQuery = z.object({ cursor: z.string().regex(ID).optional() });

router.get('/listings/:id/offers', requireAuth, validate({ params: idParam, query: pageQuery }), async (req, res) => {
  res.json(await service.ofListing(req.user.id, req.params.id, req.validQuery.cursor));
});

const listQuery = z.object({
  box: z.enum(['in', 'out']).default('in'),
  state: z.enum(['open', 'done']).default('open'),
  cursor: z.string().regex(ID).optional(),
});

router.get('/offers', requireAuth, validate({ query: listQuery }), async (req, res) => {
  res.json(await service.list(req.user.id, req.validQuery));
});

router.get('/offers/:id', requireAuth, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.get(req.user.id, req.params.id) });
});

for (const action of ['accept', 'decline', 'cancel', 'confirm']) {
  router.post(`/offers/:id/${action}`, requireAuth, offerLimiter, validate({ params: idParam }), async (req, res) => {
    res.json({ data: await service[action](req.user.id, req.params.id) });
  });
}

router.post('/offers/:id/counter', requireAuth, offerLimiter, idempotent(), validate({ params: idParam, body: counterBody }), async (req, res) => {
  res.status(201).json({ data: await service.counter(req.user.id, req.params.id, req.body) });
});

module.exports = router;
