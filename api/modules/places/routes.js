/**
 *   GET    /me/places          own saved places (no coordinates in the answer)
 *   POST   /me/places          { label, lat, lng, radiusKm?, notify?, isDefault? }
 *   PATCH  /me/places/:id      any of those; lat and lng together
 *   DELETE /me/places/:id
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { userWriteLimiter } = require('../../middleware/rateLimit');
const { latSchema, lngSchema } = require('../../core/geo');
const service = require('./service');

const router = express.Router();

const idParam = z.object({ id: z.string().regex(/^\d{1,18}$/, 'Буруу дугаар') });
const RADII = [0.5, 1, 3, 5, 10, 25, 50, 100];
const label = z.string().trim().min(1, 'Нэр өгнө үү').max(20, '20 хүртэл тэмдэгт').regex(/^[^<>]*$/, '< > ашиглахгүй');
const radiusKm = z.coerce.number().refine((v) => RADII.includes(v), 'Радиус 0.5, 1, 3, 5, 10, 25, 50, 100 км');

const createBody = z.object({
  label, lat: latSchema, lng: lngSchema, radiusKm: radiusKm.default(3), notify: z.boolean().optional(), isDefault: z.boolean().optional(),
});
const patchBody = z.object({
  label: label.optional(), lat: latSchema.optional(), lng: lngSchema.optional(), radiusKm: radiusKm.optional(),
  notify: z.boolean().optional(), isDefault: z.literal(true).optional(),
}).refine((v) => (v.lat === undefined) === (v.lng === undefined), { message: 'lat, lng хоёулаа', path: ['lat'] });

router.get('/me/places', requireAuth, async (req, res) => {
  res.json({ data: await service.list(req.user.id) });
});

router.post('/me/places', requireAuth, userWriteLimiter, validate({ body: createBody }), async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
});

router.patch('/me/places/:id', requireAuth, userWriteLimiter, validate({ params: idParam, body: patchBody }), async (req, res) => {
  res.json({ data: await service.update(req.user.id, req.params.id, req.body) });
});

router.delete('/me/places/:id', requireAuth, userWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.remove(req.user.id, req.params.id) });
});

module.exports = router;
