/**
 * Regions · SQL. Boundaries never leave the database; centres only as needed for the «approximately» point of a
 * listing (never answered to clients: PLAN N-12 is about people's points, but the API keeps one rule — no
 * coordinates in answers).
 */
const COLUMNS = 'r.id, r.parent_id, r.level, r.kind, r.code, r.name';

const children = async (db, parentId) => (await db.query(
  `SELECT ${COLUMNS} FROM regions r
   WHERE r.is_active AND ${parentId ? 'r.parent_id = $1' : 'r.parent_id IS NULL'}
   ORDER BY r.sort_order, r.name`,
  parentId ? [parentId] : [],
)).rows;

const findById = async (db, id) => (await db.query(
  `SELECT ${COLUMNS}, p.name AS parent_name
   FROM regions r LEFT JOIN regions p ON p.id = r.parent_id WHERE r.id = $1`,
  [id],
)).rows[0] || null;

/** Name search across levels 1–3; prefix matches first. `q` is already lower-cased. */
const search = async (db, q, limit = 20) => (await db.query(
  `SELECT ${COLUMNS}, p.name AS parent_name
   FROM regions r LEFT JOIN regions p ON p.id = r.parent_id
   WHERE r.is_active AND lower(r.name) LIKE '%' || $1 || '%'
   ORDER BY (lower(r.name) LIKE $1 || '%') DESC, r.level, r.sort_order
   LIMIT $2`,
  [q.replace(/[%_\\]/g, (c) => `\\${c}`), limit],
)).rows;

/** The level-2 region (sum / district) whose boundary holds the point, with its parent. */
const locate = async (db, lng, lat) => (await db.query(
  `SELECT ${COLUMNS}, p.name AS parent_name
   FROM regions r JOIN regions p ON p.id = r.parent_id
   WHERE r.level = 2 AND r.is_active
     AND ST_Contains(r.boundary, ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326))
   LIMIT 1`,
  [lng, lat],
)).rows[0] || null;

/** Level 2 (and, if given, its level-3 child) checked together; the centre of the smallest given. */
const checkPlace = async (db, regionId, subregionId) => (await db.query(
  `SELECT r.id, r.level, s.id AS sub_id, s.parent_id AS sub_parent,
          ST_X(COALESCE(s.center, r.center)::geometry) AS lng, ST_Y(COALESCE(s.center, r.center)::geometry) AS lat
   FROM regions r LEFT JOIN regions s ON s.id = $2
   WHERE r.id = $1 AND r.is_active`,
  [regionId, subregionId || null],
)).rows[0] || null;

/** A region's P-code and its parent's (the pilot check compares prefixes). */
const codesOf = async (db, id) => (await db.query(
  'SELECT r.code, p.code AS parent_code FROM regions r LEFT JOIN regions p ON p.id = r.parent_id WHERE r.id = $1', [id],
)).rows[0] || null;

/** Level-1 and level-2 regions whose code is one of `codes` (names for the pilot notice). */
const byCodes = async (db, codes) => (await db.query(
  'SELECT id, name, level FROM regions WHERE code = ANY($1::text[]) ORDER BY level, sort_order, name', [codes],
)).rows;

module.exports = { children, findById, search, locate, checkPlace, codesOf, byCodes };
