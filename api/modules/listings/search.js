/**
 * Listing lists (PLAN §5.3, §7.4, §8.2): the public list and search, «from me» (the point in the body, rounded,
 * never saved or logged), a person's listings, own listings, favourites. Answers { data: cards, next: cursor }.
 */
const { getPool } = require('../../config/db');
const { roundPoint } = require('../../core/geo');
const { badRequest, notFound } = require('../../core/errors');
const imagesRepo = require('../images/repo');
const regionsRepo = require('../regions/repo');
const placesRepo = require('../places/repo');
const categoriesRepo = require('../categories/repo');
const { queryTerms } = require('../search/service');
const searchRepo = require('./searchRepo');
const listingsRepo = require('./repo');
const { toCard } = require('./view');

/** The cursor is the last row's sort key, opaque to clients. */
const encodeCursor = (sort, key) => Buffer.from(JSON.stringify([sort, ...key.map((v) => (v instanceof Date ? v.toISOString() : String(v)))])).toString('base64url');

const decodeCursor = (cursor, sort) => {
  if (!cursor) return null;
  try {
    const [s, a, b] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (s !== sort || a === undefined || !/^\d+$/.test(String(b))) throw new Error('bad');
    return [a, b];
  } catch {
    throw badRequest('Хуудасны түлхүүр буруу байна', 'CURSOR_INVALID');
  }
};

const page = async (db, filters) => {
  const result = await searchRepo.search(db, filters);
  const images = await imagesRepo.ofListings(db, result.rows.map((r) => String(r.id)), { firstOnly: true });
  const data = result.rows.map((r) => toCard(r, images.get(String(r.id)) || []));
  const last = result.rows[result.rows.length - 1];
  return { data, next: result.more && last ? encodeCursor(filters.sort, result.key(last)) : null };
};

/** Shared filters of GET /listings and POST /listings/nearby (already checked by zod). */
const baseFilters = async (db, q, viewerId) => {
  const f = { viewerId: viewerId || null, sort: q.sort || 'new' };
  if (q.q) {
    f.terms = await queryTerms(q.q, db);
    if (!f.terms.length) delete f.terms;
  }
  if (q.category) f.categoryId = Number(q.category);
  if (q.region) {
    const region = await regionsRepo.findById(db, q.region);
    if (!region) throw badRequest('Бүс олдсонгүй', 'VALIDATION', { fields: { region: 'Бүс олдсонгүй' } });
    f.region = { id: region.id, level: region.level };
  }
  if (q.way?.length) f.ways = q.way;
  if (q.priceMin !== undefined) f.priceMin = q.priceMin;
  if (q.priceMax !== undefined) f.priceMax = q.priceMax;
  if (q.dropped) f.dropped = true;
  if (q.limit) f.limit = q.limit;
  if (q.condition?.length) f.conditions = q.condition;
  if (q.attrs && Object.keys(q.attrs).length) {
    // only keys that the category marks as filters, values as their type
    const category = f.categoryId ? await categoriesRepo.findPostable(db, f.categoryId) : null;
    if (!category) throw badRequest('Нэмэлт шүүлтийг дэд ангилалтай хамт', 'VALIDATION', { fields: { attr: 'Дэд ангилал сонгоно уу' } });
    f.attrs = {};
    for (const field of category.fields || []) {
      const raw = q.attrs[field.key];
      if (raw === undefined || !field.filter) continue;
      f.attrs[field.key] = field.type === 'number' ? Number(raw) : String(raw);
    }
  }
  return f;
};

const list = async (q, viewerId) => {
  const db = getPool();
  const f = await baseFilters(db, q, viewerId);
  if (f.sort === 'near') throw badRequest('«Ойр» эрэмбэ зөвхөн байршилтай хайлтад', 'VALIDATION', { fields: { sort: 'Байршил сонгоно уу' } });
  f.after = decodeCursor(q.cursor, f.sort);
  return page(db, f);
};

/** «From me»: { lat, lng } (rounded here as well) or { placeId } of the signed-in person. */
const nearby = async (body, viewerId) => {
  const db = getPool();
  const f = await baseFilters(db, body, viewerId);
  let origin;
  if (body.placeId) {
    if (!viewerId) throw notFound('Хадгалсан газар олдсонгүй', 'PLACE_NOT_FOUND');
    const place = await placesRepo.pointOf(db, viewerId, body.placeId);
    if (!place) throw notFound('Хадгалсан газар олдсонгүй', 'PLACE_NOT_FOUND');
    origin = { lat: place.lat, lng: place.lng };
  } else {
    origin = roundPoint(body.lat, body.lng);
  }
  f.near = { ...origin, radiusM: body.radiusKm ? body.radiusKm * 1000 : null };
  f.sort = body.sort || 'near';
  f.after = decodeCursor(body.cursor, f.sort);
  return page(db, f);
};

/** A person's public listings (active and agreed), newest first. */
const ofUser = async (userId, cursor, viewerId) => {
  const db = getPool();
  const f = { ownerId: userId, statuses: ['active', 'reserved'], sort: 'new', viewerId };
  f.after = decodeCursor(cursor, 'new');
  return page(db, f);
};

/** Own listings by status group, newest made first. */
const OWN_GROUPS = {
  active: ['active', 'reserved'],
  draft: ['draft'],
  hidden: ['hidden'],
  done: ['swapped', 'sold', 'given', 'closed'],
};
const mine = async (userId, group, cursor) => {
  const db = getPool();
  const f = { ownerId: userId, own: true, statuses: OWN_GROUPS[group] || OWN_GROUPS.active, sort: 'created' };
  f.after = decodeCursor(cursor, 'created');
  return page(db, f);
};

const favorites = async (userId, cursor) => {
  const db = getPool();
  const f = { savedBy: userId, statuses: ['active', 'reserved'], sort: 'saved', viewerId: userId };
  f.after = decodeCursor(cursor, 'saved');
  return page(db, f);
};

/** The sitemap's list (PLAN N-09): id and last change of the newest public listings. */
const sitemap = async () => (await listingsRepo.forSitemap(getPool(), 45000)).map((r) => ({ id: String(r.id), updatedAt: r.updated_at }));

module.exports = { sitemap, list, nearby, ofUser, mine, favorites, encodeCursor, decodeCursor, OWN_GROUPS };
