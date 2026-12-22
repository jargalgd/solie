/**
 * Reference data (PLAN §8.2), public and cached:
 *   GET  /categories              the two-level tree with each category's extra fields
 *   GET  /regions?parent=<id>     the capital and aimags, or the children of one
 *   GET  /regions/search?q=       by name (sum, district, aimag)
 *   POST /regions/locate          { lat, lng } → the sum / district holding the point (the point stays in the body)
 */
const express = require('express');
const { z } = require('zod');
const { getPool } = require('../../config/db');
const { validate } = require('../../middleware/validate');
const { notFound } = require('../../core/errors');
const categories = require('../categories/service');
const repo = require('./repo');

const router = express.Router();

const toRegion = (row) => ({
  id: String(row.id),
  parentId: row.parent_id === null ? null : String(row.parent_id),
  level: row.level,
  kind: row.kind,
  name: row.name,
  ...(row.parent_name !== undefined ? { parentName: row.parent_name } : {}),
});

router.get('/categories', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ data: await categories.tree() });
});

const listQuery = z.object({ parent: z.string().regex(/^\d{1,9}$/).optional() });

router.get('/regions', validate({ query: listQuery }), async (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  const rows = await repo.children(getPool(), req.validQuery.parent || null);
  res.json({ data: rows.map(toRegion) });
});

const searchQuery = z.object({ q: z.string().trim().min(1).max(50) });

router.get('/regions/search', validate({ query: searchQuery }), async (req, res) => {
  res.set('Cache-Control', 'public, max-age=600');
  const rows = await repo.search(getPool(), req.validQuery.q.toLowerCase());
  res.json({ data: rows.map(toRegion) });
});

const pointBody = z.object({
  lat: z.coerce.number().min(41).max(53, 'Монголын нутагт биш'),
  lng: z.coerce.number().min(87).max(120, 'Монголын нутагт биш'),
});

router.post('/regions/locate', validate({ body: pointBody }), async (req, res) => {
  const row = await repo.locate(getPool(), req.body.lng, req.body.lat);
  if (!row) throw notFound('Энэ цэг аль ч сум, дүүрэгт орохгүй байна', 'REGION_NOT_FOUND');
  res.json({ data: toRegion(row) });
});

module.exports = router;
module.exports.toRegion = toRegion;
