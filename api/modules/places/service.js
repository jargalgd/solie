/**
 * Saved places (PLAN §5.3): at most 5, one default. The point is snapped before it is saved and its sum /
 * district found by the boundary; a point outside every boundary is refused.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { snapPoint } = require('../../core/geo');
const { badRequest, notFound, conflict } = require('../../core/errors');
const regions = require('../regions/repo');
const repo = require('./repo');

const MAX_PLACES = 5;

const toPlace = (row) => ({
  id: String(row.id),
  label: row.label,
  // the snapped point (~300 m), answered to the owner only: every route here is /me/places
  point: { lat: Number(row.lat), lng: Number(row.lng) },
  region: row.region_id ? { id: String(row.region_id), name: row.region_name, parentName: row.region_parent_name } : null,
  radiusKm: row.radius_m / 1000,
  notify: row.notify,
  isDefault: row.is_default,
  createdAt: row.created_at,
});

const locatePoint = async (db, lat, lng) => {
  const snapped = snapPoint(lat, lng);
  // the district of the real point (a snapped point near a border may fall on the other side); only the snapped one is stored
  const region = await regions.locate(db, lng, lat) || await regions.locate(db, snapped.lng, snapped.lat);
  if (!region) throw badRequest('Энэ цэг аль ч сум, дүүрэгт орохгүй байна', 'REGION_NOT_FOUND', { fields: { lat: 'Газрын зураг дээрээс дахин сонгоно уу' } });
  return { ...snapped, regionId: region.id };
};

const list = async (userId) => (await repo.listOwn(getPool(), userId)).map(toPlace);

const create = (userId, input) => withTransaction(async (db) => {
  if (await repo.countOwn(db, userId) >= MAX_PLACES) throw conflict(`${MAX_PLACES}-аас олон газар хадгалахгүй`, 'PLACES_LIMIT');
  const point = await locatePoint(db, input.lat, input.lng);
  const first = (await repo.countOwn(db, userId)) === 0;
  const isDefault = input.isDefault ?? first;
  if (isDefault) await repo.clearDefault(db, userId);
  const id = await repo.insert(db, userId, {
    label: input.label, ...point, radiusM: Math.round(input.radiusKm * 1000), notify: input.notify ?? true, isDefault,
  });
  return toPlace(await repo.findOwn(db, userId, id));
});

const update = (userId, id, input) => withTransaction(async (db) => {
  if (!await repo.findOwn(db, userId, id)) throw notFound('Газар олдсонгүй', 'PLACE_NOT_FOUND');
  const patch = { label: input.label, notify: input.notify, isDefault: input.isDefault };
  if (input.radiusKm !== undefined) patch.radiusM = Math.round(input.radiusKm * 1000);
  if (input.lat !== undefined) Object.assign(patch, await locatePoint(db, input.lat, input.lng));
  if (input.isDefault) await repo.clearDefault(db, userId);
  await repo.update(db, userId, id, patch);
  return toPlace(await repo.findOwn(db, userId, id));
});

const remove = (userId, id) => withTransaction(async (db) => {
  const row = await repo.remove(db, userId, id);
  if (!row) throw notFound('Газар олдсонгүй', 'PLACE_NOT_FOUND');
  if (row.is_default) {
    const next = await repo.defaultOf(db, userId);
    if (next) await repo.update(db, userId, next.id, { isDefault: true });
  }
  return { deleted: true };
});

module.exports = { list, create, update, remove, locatePoint, toPlace };
