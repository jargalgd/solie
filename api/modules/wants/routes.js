/**
 *   GET    /wants                  own wants with the number of listings that fit
 *   POST   /wants                  { text, categoryId?, maxPrice?, bySwap, byBuy, byFree, placeId? + radiusKm? | regionId? }
 *   PATCH  /wants/:id              any of those, status = active | paused | found
 *   DELETE /wants/:id
 *   GET    /wants/:id/matches      the listings that fit
 *   POST   /matches/:id/dismiss    «Хамаагүй»
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { listingWriteLimiter } = require('../../middleware/rateLimit');
const service = require('./service');

const router = express.Router();
const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });
const RADII = [0.5, 1, 3, 5, 10, 25, 50, 100];

const shape = {
  text: z.string().trim().min(2, '2-оос дээш тэмдэгт').max(100, '100 хүртэл тэмдэгт').regex(/^[^<>]*$/, '< > ашиглахгүй'),
  categoryId: z.coerce.number().int().positive().nullable(),
  maxPrice: z.coerce.number().int().positive('0-ээс их').max(10_000_000_000).nullable(),
  bySwap: z.boolean(),
  byBuy: z.boolean(),
  byFree: z.boolean(),
  placeId: z.string().regex(ID).nullable(),
  radiusKm: z.coerce.number().refine((v) => RADII.includes(v), 'Радиус 0.5, 1, 3, 5, 10, 25, 50, 100 км'),
  regionId: z.coerce.number().int().positive().nullable(),
};
const optional = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.optional()]));

const createBody = z.object({
  ...optional(shape),
  text: shape.text,
  bySwap: z.boolean().default(true),
  byBuy: z.boolean().default(true),
  byFree: z.boolean().default(true),
});
const patchBody = z.object({ ...optional(shape), status: z.enum(['active', 'paused', 'found']).optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Өөрчлөх зүйл алга', path: ['text'] });

router.get('/wants', requireAuth, async (req, res) => {
  res.json({ data: await service.list(req.user.id) });
});

router.post('/wants', requireAuth, listingWriteLimiter, validate({ body: createBody }), async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
});

router.patch('/wants/:id', requireAuth, listingWriteLimiter, validate({ params: idParam, body: patchBody }), async (req, res) => {
  res.json({ data: await service.update(req.user.id, req.params.id, req.body) });
});

router.delete('/wants/:id', requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.remove(req.user.id, req.params.id) });
});

router.get('/wants/:id/matches', requireAuth, validate({ params: idParam }), async (req, res) => {
  res.json(await service.matches(req.user.id, req.params.id));
});

router.post('/matches/:id/dismiss', requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.dismiss(req.user.id, req.params.id) });
});

module.exports = router;
