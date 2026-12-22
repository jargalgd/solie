/**
 * Saved places (Home, Work) · SQL. The point is stored already snapped (~300 m); it goes back only to its owner
 * (to draw their own pins on one map, the user 2026-12-23), never to anyone else.
 */
const COLUMNS = `p.id, p.label, ST_Y(p.point::geometry) AS lat, ST_X(p.point::geometry) AS lng,
  p.region_id, r.name AS region_name, pr.name AS region_parent_name, p.radius_m, p.notify, p.is_default, p.created_at`;
const FROM = 'user_places p LEFT JOIN regions r ON r.id = p.region_id LEFT JOIN regions pr ON pr.id = r.parent_id';

const listOwn = async (db, userId) => (await db.query(
  `SELECT ${COLUMNS} FROM ${FROM} WHERE p.user_id = $1 ORDER BY p.is_default DESC, p.id`,
  [userId],
)).rows;

const findOwn = async (db, userId, id) => (await db.query(
  `SELECT ${COLUMNS} FROM ${FROM} WHERE p.user_id = $1 AND p.id = $2`,
  [userId, id],
)).rows[0] || null;

const countOwn = async (db, userId) => Number((await db.query(
  'SELECT count(*) AS n FROM user_places WHERE user_id = $1', [userId],
)).rows[0].n);

const clearDefault = (db, userId) => db.query('UPDATE user_places SET is_default = false WHERE user_id = $1 AND is_default', [userId]);

const insert = async (db, userId, { label, lat, lng, regionId, radiusM, notify, isDefault }) => (await db.query(
  `INSERT INTO user_places (user_id, label, point, region_id, radius_m, notify, is_default)
   VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3::float8, $4::float8), 4326)::geography, $5, $6, $7, $8)
   RETURNING id`,
  [userId, label, lng, lat, regionId, radiusM, notify, isDefault],
)).rows[0].id;

/** Changes the given fields; a new point comes with its region. */
const update = async (db, userId, id, patch) => db.query(
  `UPDATE user_places SET
     label = COALESCE($3, label),
     point = CASE WHEN $4::float8 IS NULL THEN point
                  ELSE ST_SetSRID(ST_MakePoint($4::float8, $5::float8), 4326)::geography END,
     region_id = CASE WHEN $4::float8 IS NULL THEN region_id ELSE $6::int END,
     radius_m = COALESCE($7, radius_m),
     notify = COALESCE($8, notify),
     is_default = COALESCE($9, is_default)
   WHERE user_id = $1 AND id = $2`,
  [userId, id, patch.label ?? null, patch.lng ?? null, patch.lat ?? null, patch.regionId ?? null,
    patch.radiusM ?? null, patch.notify ?? null, patch.isDefault ?? null],
);

const remove = async (db, userId, id) => (await db.query(
  'DELETE FROM user_places WHERE user_id = $1 AND id = $2 RETURNING is_default', [userId, id],
)).rows[0] || null;

/** The person's default place, else their first one (used for «Гэрээс 2.3 км»). */
const defaultOf = async (db, userId) => (await db.query(
  `SELECT id, label FROM user_places WHERE user_id = $1 ORDER BY is_default DESC, id LIMIT 1`, [userId],
)).rows[0] || null;

/** Inside the API only (a listing placed at a saved place copies its snapped point): never answered. */
const pointOf = async (db, userId, id) => (await db.query(
  `SELECT ST_Y(point::geometry) AS lat, ST_X(point::geometry) AS lng, region_id
   FROM user_places WHERE user_id = $1 AND id = $2`,
  [userId, id],
)).rows[0] || null;

module.exports = { pointOf, listOwn, findOwn, countOwn, clearDefault, insert, update, remove, defaultOf };
