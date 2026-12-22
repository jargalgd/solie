/**
 * Listings (PLAN §8.2):
 *   GET    /listings                     list and search: q, category, region, way, price_min, price_max, condition,
 *                                        attr.<key>, sort = new | price_asc | price_desc, cursor,
 *                                        dropped=1 (price lowered in 30 days), limit (1–48, default 48)
 *   POST   /listings/nearby              the same in the body, plus lat + lng (or placeId), radiusKm, sort: near
 *   GET    /search/popular               «Түгээмэл хайлт»: the most searched words of two weeks
 *   GET    /listings/:id                 detail
 *   POST   /listings                     create (publish: true to publish at once); Idempotency-Key
 *   PATCH  /listings/:id                 change
 *   DELETE /listings/:id                 a draft goes; others are closed
 *   POST   /listings/:id/publish | hide | bump | close
 *   PUT / DELETE /listings/:id/favorite, GET /me/favorites, GET /me/listings?status=, GET /users/:id/listings
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { listingWriteLimiter, searchLimiter } = require('../../middleware/rateLimit');
const { idempotent } = require('../../core/idempotency');
const { latSchema, lngSchema } = require('../../core/geo');
const service = require('./service');
const search = require('./search');
const popular = require('../search/popular');
const logger = require('../../core/logger');

const router = express.Router();

const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });
const RADII = [0.5, 1, 3, 5, 10, 25, 50, 100];
const WAYS = ['swap', 'sale', 'offers', 'free'];
const CONDITIONS = ['new', 'like_new', 'used', 'repair'];

const csv = (allowed, message) => z.string().max(100)
  .transform((v) => [...new Set(v.split(',').map((s) => s.trim()).filter(Boolean))])
  .refine((list) => list.every((x) => allowed.includes(x)), message);
const money = z.coerce.number().int('Бүхэл төгрөг').positive('0-ээс их').max(10_000_000_000, 'Хэт их үнэ');
const cursor = z.string().max(300).optional();

const filterShape = {
  q: z.string().trim().max(60).optional(),
  category: z.string().regex(/^\d{1,9}$/).optional(),
  region: z.string().regex(/^\d{1,9}$/).optional(),
  way: csv(WAYS, 'Арга: swap, sale, offers, free').optional(),
  priceMin: money.optional(),
  priceMax: money.optional(),
  condition: csv(CONDITIONS, 'Байдал буруу').optional(),
  dropped: z.enum(['1']).optional(),
  limit: z.coerce.number().int().min(1).max(48).optional(),
  cursor,
};

/** attr.<key>=<value> from the query string. */
const attrsOf = (query) => {
  const out = {};
  for (const [k, v] of Object.entries(query || {})) {
    const m = /^attr\.([a-z][a-z0-9_]{0,30})$/.exec(k);
    if (m && typeof v === 'string' && v.length <= 60) out[m[1]] = v;
  }
  return out;
};

const listQuery = z.object({
  ...filterShape,
  price_min: money.optional(),
  price_max: money.optional(),
  sort: z.enum(['new', 'price_asc', 'price_desc']).default('new'),
}).transform((v) => ({ ...v, priceMin: v.priceMin ?? v.price_min, priceMax: v.priceMax ?? v.price_max }));

/** A first page that found something counts towards «Түгээмэл хайлт» (after the answer, never failing it). */
const countSearch = (req, q, out) => {
  if (!q.q || q.cursor || !out.data.length) return;
  popular.record(q.q, req.user?.id ? `u${req.user.id}` : `ip${req.ip}`).catch((error) => logger.warn('search count failed', { err: error.message }));
};

router.get('/listings', searchLimiter, optionalAuth, validate({ query: listQuery }), async (req, res) => {
  const q = { ...req.validQuery, attrs: attrsOf(req.query) };
  const out = await search.list(q, req.user?.id);
  res.json(out);
  countSearch(req, q, out);
});

const nearbyBody = z.object({
  ...filterShape,
  way: z.array(z.enum(WAYS)).max(4).optional(),
  condition: z.array(z.enum(CONDITIONS)).max(4).optional(),
  attrs: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,30}$/), z.string().max(60)).optional(),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  placeId: z.string().regex(ID).optional(),
  radiusKm: z.coerce.number().refine((v) => RADII.includes(v), 'Радиус 0.5, 1, 3, 5, 10, 25, 50, 100 км').optional(),
  sort: z.enum(['near', 'new', 'price_asc', 'price_desc']).default('near'),
}).refine((v) => v.placeId || (v.lat !== undefined && v.lng !== undefined), { message: 'Байршил өгнө үү', path: ['lat'] });

router.post('/listings/nearby', searchLimiter, optionalAuth, validate({ body: nearbyBody }), async (req, res) => {
  const out = await search.nearby(req.body, req.user?.id);
  res.json(out);
  countSearch(req, req.body, out);
});

const title = z.string().trim().min(2, 'Гарчиг 2-оос дээш тэмдэгт').max(100, 'Гарчиг 100 хүртэл тэмдэгт');
const body = z.string().trim().max(4000, 'Тайлбар 4000 хүртэл тэмдэгт');
const place = z.union([
  z.object({ lat: latSchema, lng: lngSchema }).strict(),
  z.object({ placeId: z.string().regex(ID) }).strict(),
  z.object({ regionId: z.coerce.number().int().positive() }).strict(),
], { message: 'Байршлаа сонгоно уу' });
const imageIds = z.array(z.string().regex(ID)).max(10, '10 хүртэл зураг')
  .refine((ids) => new Set(ids).size === ids.length, 'Ижил зураг давтагдсан');

const listingShape = {
  title,
  body: body.optional(),
  categoryId: z.coerce.number().int().positive({ message: 'Ангиллаа сонгоно уу' }),
  condition: z.enum(CONDITIONS).nullable().optional(),
  attrs: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  way: z.enum(['swap', 'swap_sale', 'sale', 'offers', 'free']).default('swap'),
  acceptsOffers: z.boolean().optional(),
  price: money.nullable().optional(),
  place,
  imageIds: imageIds.default([]),
};

const createBody = z.object({ ...listingShape, publish: z.boolean().default(false) });
const patchBody = z.object(Object.fromEntries(Object.entries(listingShape).map(([k, s]) => [k, k === 'way' ? z.enum(['swap', 'swap_sale', 'sale', 'offers', 'free']).optional() : k === 'imageIds' ? imageIds.optional() : s.optional()])))
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Өөрчлөх зүйл алга', path: ['title'] });

router.post('/listings', requireAuth, listingWriteLimiter, idempotent(), validate({ body: createBody }), async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
});

// ?view=0: a second read of a page already counted (the web reads again in the browser after the server did)
// the sitemap's list (PLAN N-09): newest 45 000 public listings, cached an hour
router.get('/search/popular', searchLimiter, async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=600');
  res.json({ data: await popular.list(10) });
});

router.get('/sitemap/listings', searchLimiter, async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ data: await search.sitemap() });
});

router.get('/listings/:id', optionalAuth, validate({ params: idParam, query: z.object({ view: z.enum(['0', '1']).default('1') }) }), async (req, res) => {
  res.json({ data: await service.get(req.params.id, req.user?.id, { countView: req.validQuery.view === '1' }) });
});

router.patch('/listings/:id', requireAuth, listingWriteLimiter, validate({ params: idParam, body: patchBody }), async (req, res) => {
  res.json({ data: await service.update(req.user.id, req.params.id, req.body) });
});

router.delete('/listings/:id', requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.remove(req.user.id, req.params.id) });
});

for (const action of ['publish', 'hide', 'bump', 'close']) {
  router.post(`/listings/:id/${action}`, requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
    res.json({ data: await service[action](req.user.id, req.params.id) });
  });
}

router.put('/listings/:id/favorite', requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.setFavorite(req.user.id, req.params.id, true) });
});
router.delete('/listings/:id/favorite', requireAuth, listingWriteLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.setFavorite(req.user.id, req.params.id, false) });
});

const pageQuery = z.object({ cursor });
const mineQuery = z.object({ cursor, status: z.enum(Object.keys(search.OWN_GROUPS)).default('active') });

router.get('/me/favorites', requireAuth, validate({ query: pageQuery }), async (req, res) => {
  res.json(await search.favorites(req.user.id, req.validQuery.cursor));
});

router.get('/me/listings', requireAuth, validate({ query: mineQuery }), async (req, res) => {
  res.json(await search.mine(req.user.id, req.validQuery.status, req.validQuery.cursor));
});

router.get('/users/:id/listings', optionalAuth, validate({ params: idParam, query: pageQuery }), async (req, res) => {
  res.json(await search.ofUser(req.params.id, req.validQuery.cursor, req.user?.id));
});

module.exports = router;
