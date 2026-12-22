/** Wants · SQL. Own rows only (the person's id is in every WHERE). */
const COLUMNS = `w.id, w.text, w.category_id, c.name AS category_name, w.max_price, w.by_swap, w.by_buy, w.by_free,
  w.place_id, pl.label AS place_label, w.radius_m, w.region_id, r.name AS region_name, w.status, w.ask_again_at,
  w.created_at,
  (SELECT count(*) FROM matches m JOIN listings l ON l.id = m.listing_id
   WHERE m.want_id = w.id AND m.dismissed_at IS NULL AND l.status = 'active') AS matches`;
const FROM = `wants w
  LEFT JOIN categories c ON c.id = w.category_id
  LEFT JOIN user_places pl ON pl.id = w.place_id
  LEFT JOIN regions r ON r.id = w.region_id`;

const listOwn = async (db, userId) => (await db.query(
  `SELECT ${COLUMNS} FROM ${FROM} WHERE w.user_id = $1 ORDER BY (w.status = 'active') DESC, w.created_at DESC`, [userId],
)).rows;

const findOwn = async (db, userId, id) => (await db.query(
  `SELECT ${COLUMNS}, w.search_text FROM ${FROM} WHERE w.user_id = $1 AND w.id = $2`, [userId, id],
)).rows[0] || null;

const countActive = async (db, userId) => Number((await db.query(
  "SELECT count(*) AS n FROM wants WHERE user_id = $1 AND status = 'active'", [userId],
)).rows[0].n);

const values = (v) => [v.text, v.searchText, v.categoryId, v.maxPrice, v.bySwap, v.byBuy, v.byFree, v.placeId, v.radiusM, v.regionId];

const insert = async (db, userId, v) => (await db.query(
  `INSERT INTO wants (user_id, text, search_text, category_id, max_price, by_swap, by_buy, by_free, place_id, radius_m, region_id)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
  [userId, ...values(v)],
)).rows[0].id;

const update = (db, userId, id, v) => db.query(
  `UPDATE wants SET text = $3, search_text = $4, category_id = $5, max_price = $6, by_swap = $7, by_buy = $8,
     by_free = $9, place_id = $10, radius_m = $11, region_id = $12, status = $13,
     ask_again_at = CASE WHEN $13 = 'active' AND status <> 'active' THEN now() + INTERVAL '90 days' ELSE ask_again_at END
   WHERE user_id = $1 AND id = $2`,
  [userId, id, ...values(v), v.status],
);

const remove = async (db, userId, id) => (await db.query(
  'DELETE FROM wants WHERE user_id = $1 AND id = $2 RETURNING id', [userId, id],
)).rowCount > 0;

/** Matched listings of one want that are still on offer, best first; keyset by (score, match id). */
const matches = async (db, userId, wantId) => (await db.query(
  `SELECT m.id AS match_id, m.kind, m.distance_m, m.score, m.listing_id
   FROM matches m JOIN listings l ON l.id = m.listing_id
   WHERE m.user_id = $1 AND m.want_id = $2 AND m.dismissed_at IS NULL AND l.status = 'active'
     -- a block made after the match hides it too
     AND NOT EXISTS (SELECT 1 FROM blocks b
       WHERE (b.user_id = $1 AND b.blocked_id = l.user_id) OR (b.user_id = l.user_id AND b.blocked_id = $1))
     AND EXISTS (SELECT 1 FROM users ou WHERE ou.id = l.user_id AND ou.status = 'active')
   ORDER BY (m.kind = 'mutual') DESC, m.score DESC NULLS LAST, m.id DESC
   LIMIT 50`,
  [userId, wantId],
)).rows;

const dismiss = async (db, userId, matchId) => (await db.query(
  'UPDATE matches SET dismissed_at = COALESCE(dismissed_at, now()) WHERE user_id = $1 AND id = $2 RETURNING id', [userId, matchId],
)).rowCount > 0;

/** An own place id → true when it is the person's. */
const ownsPlace = async (db, userId, placeId) => (await db.query(
  'SELECT 1 FROM user_places WHERE user_id = $1 AND id = $2', [userId, placeId],
)).rowCount > 0;

module.exports = { listOwn, findOwn, countActive, insert, update, remove, matches, dismiss, ownsPlace };
