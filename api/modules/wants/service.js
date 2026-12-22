/**
 * Wants (PLAN F-30, §4.5): what a person looks for, with its category, top price, ways and where (a saved place +
 * radius, or an aimag / district). At most 20 active. A new or changed want queues match_want, which shows the
 * listings already there; new listings reach it through match_listing.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { enqueue } = require('../../core/jobs');
const { badRequest, notFound, conflict } = require('../../core/errors');
const categoriesRepo = require('../categories/repo');
const regionsRepo = require('../regions/repo');
const imagesRepo = require('../images/repo');
const listingsRepo = require('../listings/repo');
const { toCard, money } = require('../listings/view');
const { storedText } = require('../search/service');
const repo = require('./repo');

const MAX_ACTIVE = 20;

const toWant = (row) => ({
  id: String(row.id),
  text: row.text,
  category: row.category_id ? { id: String(row.category_id), name: row.category_name } : null,
  maxPrice: money(row.max_price),
  bySwap: row.by_swap,
  byBuy: row.by_buy,
  byFree: row.by_free,
  place: row.place_id ? { id: String(row.place_id), label: row.place_label, radiusKm: row.radius_m / 1000 } : null,
  region: row.region_id ? { id: String(row.region_id), name: row.region_name } : null,
  status: row.status,
  matches: Number(row.matches),
  createdAt: row.created_at,
});

const invalid = (field, message) => badRequest(message, 'VALIDATION', { fields: { [field]: message } });

const prepare = async (db, userId, input) => {
  if (input.categoryId) {
    const category = (await categoriesRepo.listActive(db)).find((c) => String(c.id) === String(input.categoryId));
    if (!category) throw invalid('categoryId', 'Ангилал олдсонгүй');
  }
  if (input.placeId && !await repo.ownsPlace(db, userId, input.placeId)) throw invalid('placeId', 'Хадгалсан газар олдсонгүй');
  if (input.regionId) {
    const region = await regionsRepo.findById(db, input.regionId);
    if (!region || region.level > 2) throw invalid('regionId', 'Аймаг, дүүргээ сонгоно уу');
  }
  if (!input.bySwap && !input.byBuy && !input.byFree) throw invalid('bySwap', 'Дор хаяж нэг аргыг сонгоно уу');
  return {
    text: input.text,
    searchText: await storedText(input.text, db),
    categoryId: input.categoryId || null,
    maxPrice: input.maxPrice || null,
    bySwap: input.bySwap,
    byBuy: input.byBuy,
    byFree: input.byFree,
    placeId: input.placeId || null,
    radiusM: input.placeId ? Math.round((input.radiusKm || 3) * 1000) : null,
    regionId: input.placeId ? null : input.regionId || null,
  };
};

const queueMatchWant = (db, userId, wantId) => enqueue(db, {
  type: 'match_want', payload: { wantId: String(wantId), userId: String(userId) }, uniqueKey: `match_want:${wantId}`,
});

const list = async (userId) => (await repo.listOwn(getPool(), userId)).map(toWant);

const create = (userId, input) => withTransaction(async (db) => {
  if (await repo.countActive(db, userId) >= MAX_ACTIVE) throw conflict(`${MAX_ACTIVE}-аас олон хэрэгтэй зүйл бичихгүй`, 'WANTS_LIMIT');
  const id = await repo.insert(db, userId, await prepare(db, userId, input));
  await queueMatchWant(db, userId, id);
  return toWant(await repo.findOwn(db, userId, id));
});

const update = (userId, id, patch) => withTransaction(async (db) => {
  const row = await repo.findOwn(db, userId, id);
  if (!row) throw notFound('Олдсонгүй', 'WANT_NOT_FOUND');
  const status = patch.status ?? row.status;
  if (status === 'active' && row.status !== 'active' && await repo.countActive(db, userId) >= MAX_ACTIVE) {
    throw conflict(`${MAX_ACTIVE}-аас олон хэрэгтэй зүйл бичихгүй`, 'WANTS_LIMIT');
  }
  const whereChanged = patch.placeId !== undefined || patch.regionId !== undefined;
  const merged = {
    text: patch.text ?? row.text,
    categoryId: patch.categoryId !== undefined ? patch.categoryId : row.category_id,
    maxPrice: patch.maxPrice !== undefined ? patch.maxPrice : row.max_price,
    bySwap: patch.bySwap ?? row.by_swap,
    byBuy: patch.byBuy ?? row.by_buy,
    byFree: patch.byFree ?? row.by_free,
    placeId: whereChanged ? patch.placeId ?? null : row.place_id,
    radiusKm: patch.radiusKm ?? (row.radius_m ? row.radius_m / 1000 : undefined),
    regionId: whereChanged ? patch.regionId ?? null : row.region_id,
  };
  await repo.update(db, userId, id, { ...await prepare(db, userId, merged), status });
  if (status === 'active') await queueMatchWant(db, userId, id);
  return toWant(await repo.findOwn(db, userId, id));
});

const remove = async (userId, id) => {
  if (!await repo.remove(getPool(), userId, id)) throw notFound('Олдсонгүй', 'WANT_NOT_FOUND');
  return { deleted: true };
};

/** The listings matched to one want, as cards with the match id (for «Хамаагүй»). */
const matches = async (userId, wantId) => {
  const db = getPool();
  if (!await repo.findOwn(db, userId, wantId)) throw notFound('Олдсонгүй', 'WANT_NOT_FOUND');
  const rows = await repo.matches(db, userId, wantId);
  const cards = [];
  const images = await imagesRepo.ofListings(db, rows.map((r) => String(r.listing_id)), { firstOnly: true });
  for (const r of rows) {
    const listing = await listingsRepo.findById(db, r.listing_id);
    if (listing) {
      cards.push(toCard({ ...listing, distance_m: r.distance_m }, images.get(String(r.listing_id)) || [], {
        match: { id: String(r.match_id), kind: r.kind },
      }));
    }
  }
  return { data: cards, next: null };
};

const dismiss = async (userId, matchId) => {
  if (!await repo.dismiss(getPool(), userId, matchId)) throw notFound('Олдсонгүй', 'MATCH_NOT_FOUND');
  return { dismissed: true };
};

module.exports = { list, create, update, remove, matches, dismiss, toWant };
