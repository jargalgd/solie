/**
 * Listings · SQL for one listing: insert, change, status steps, favourites. Lists and searches are in
 * searchRepo.js. Every owner check is in the WHERE (PLAN §10: others' rows answer 404).
 */
const CARD = `l.id, l.user_id, l.category_id, l.title, l.price, l.is_free, l.accepts_swap, l.accepts_sale,
  l.accepts_offers, l.condition, l.status, l.region_id, l.published_at, l.bumped_at, l.price_before, l.price_dropped_at,
  c.slug AS category_slug, c.name AS category_name, r.name AS region_name, rp.name AS region_parent_name`;
const CARD_FROM = `listings l
  JOIN categories c ON c.id = l.category_id
  JOIN regions r ON r.id = l.region_id
  LEFT JOIN regions rp ON rp.id = r.parent_id`;

const DETAIL = `${CARD}, l.body, l.attrs, l.views, l.created_at, l.updated_at, l.closed_at,
  ST_DWithin(l.point, r.center, 1) AS approximate,
  (SELECT count(*) FROM favorites f WHERE f.listing_id = l.id) AS favorites`;

const point = (lngAt, latAt) => `ST_SetSRID(ST_MakePoint($${lngAt}::float8, $${latAt}::float8), 4326)::geography`;

const findById = async (db, id) => (await db.query(
  `SELECT ${DETAIL} FROM ${CARD_FROM} WHERE l.id = $1`, [id],
)).rows[0] || null;

/** The owner's own listing; the point comes out only here, for the service to keep it on a change. */
const findOwn = async (db, userId, id, { lock = false } = {}) => (await db.query(
  `SELECT ${DETAIL}, l.search_text, ST_Y(l.point::geometry) AS lat, ST_X(l.point::geometry) AS lng
   FROM ${CARD_FROM} WHERE l.id = $1 AND l.user_id = $2${lock ? ' FOR UPDATE OF l' : ''}`, [id, userId],
)).rows[0] || null;

const values = (v) => [v.categoryId, v.title, v.body, v.searchText, v.condition, JSON.stringify(v.attrs), v.isFree,
  v.acceptsSwap, v.acceptsSale, v.acceptsOffers, v.price, v.regionId, v.lng, v.lat];

/** v: the checked values (point already snapped). */
const insert = async (db, userId, v) => (await db.query(
  `INSERT INTO listings (user_id, category_id, title, body, search_text, condition, attrs, is_free, accepts_swap,
     accepts_sale, accepts_offers, price, region_id, point, status, published_at, bumped_at)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, ${point(14, 15)}, $16,
     CASE WHEN $16 = 'active' THEN now() END, CASE WHEN $16 = 'active' THEN now() END)
   RETURNING id`,
  [userId, ...values(v), v.status],
)).rows[0].id;

/** All editable columns at once (the service merged the patch into the current row). */
const update = (db, id, v) => db.query(
  `UPDATE listings SET category_id = $2, title = $3, body = $4, search_text = $5, condition = $6, attrs = $7,
     is_free = $8, accepts_swap = $9, accepts_sale = $10, accepts_offers = $11, price = $12, region_id = $13,
     point = ${point(14, 15)}, updated_at = now(),
     -- «Хямдарсан»: a lower price keeps the higher one (the right-hand side sees the old row)
     price_before = CASE
       WHEN $12::bigint IS NULL THEN NULL
       WHEN price IS NOT NULL AND $12::bigint < price THEN GREATEST(price, COALESCE(price_before, price))
       WHEN price_before IS NOT NULL AND $12::bigint >= price_before THEN NULL
       ELSE price_before END,
     price_dropped_at = CASE
       WHEN $12::bigint IS NULL THEN NULL
       WHEN price IS NOT NULL AND $12::bigint < price THEN now()
       WHEN price_before IS NOT NULL AND $12::bigint >= price_before THEN NULL
       ELSE price_dropped_at END
   WHERE id = $1`,
  [id, ...values(v)],
);

/** A status step, only from the given states. Returns the row or null. */
const setStatus = async (db, userId, id, { from, to }) => (await db.query(
  `UPDATE listings SET status = $4, updated_at = now(),
     published_at = CASE WHEN $4 = 'active' THEN COALESCE(published_at, now()) ELSE published_at END,
     bumped_at = CASE WHEN $4 = 'active' AND bumped_at IS NULL THEN now() ELSE bumped_at END,
     closed_at = CASE WHEN $4 = 'closed' THEN now() ELSE closed_at END
   WHERE id = $1 AND user_id = $2 AND status = ANY($3::text[])
   RETURNING id`,
  [id, userId, from, to],
)).rows[0] || null;

/** Up the list again, once a day. */
const bump = async (db, userId, id) => (await db.query(
  `UPDATE listings SET bumped_at = now()
   WHERE id = $1 AND user_id = $2 AND status = 'active' AND bumped_at < now() - INTERVAL '24 hours'
   RETURNING id`,
  [id, userId],
)).rows[0] || null;

/** A draft goes for good; its pictures become free uploads past their day, so the next cleanup takes them. */
const deleteDraft = async (db, userId, id) => {
  await db.query(
    "UPDATE listing_images SET listing_id = NULL, created_at = now() - INTERVAL '25 hours' WHERE listing_id = $1 AND user_id = $2",
    [id, userId],
  );
  const gone = await db.query("DELETE FROM listings WHERE id = $1 AND user_id = $2 AND status = 'draft' RETURNING id", [id, userId]);
  return gone.rowCount > 0;
};

const addView = (db, id) => db.query('UPDATE listings SET views = views + 1 WHERE id = $1', [id]);

const imageCount = async (db, id) => Number((await db.query(
  'SELECT count(*) AS n FROM listing_images WHERE listing_id = $1', [id],
)).rows[0].n);

const setFavorite = async (db, userId, id, on) => {
  const sql = on
    ? 'INSERT INTO favorites (user_id, listing_id) VALUES ($1, $2) ON CONFLICT DO NOTHING'
    : 'DELETE FROM favorites WHERE user_id = $1 AND listing_id = $2';
  await db.query(sql, [userId, id]);
};

const isFavorite = async (db, userId, id) => (await db.query(
  'SELECT 1 FROM favorites WHERE user_id = $1 AND listing_id = $2', [userId, id],
)).rowCount > 0;

/** Distance from the viewer's default place, with its label («Гэрээс 2.3 км»). */
const distanceFromPlace = async (db, userId, id) => (await db.query(
  `SELECT p.label, ST_Distance(p.point, l.point) AS distance_m
   FROM user_places p JOIN listings l ON l.id = $2
   WHERE p.user_id = $1 ORDER BY p.is_default DESC, p.id LIMIT 1`,
  [userId, id],
)).rows[0] || null;

/** How many people's wants matched this listing (the owner sees it when ≥ 3, PLAN §4.5). */
const wantedBy = async (db, id) => Number((await db.query(
  "SELECT count(*) AS n FROM matches WHERE listing_id = $1 AND kind IN ('want','mutual') AND dismissed_at IS NULL", [id],
)).rows[0].n);

/** May be favourited: visible to others. */
const isVisible = async (db, id) => (await db.query(
  "SELECT 1 FROM listings WHERE id = $1 AND status IN ('active','reserved')", [id],
)).rowCount > 0;

/** Cards of the given listings (any status: an offer shows what was swapped even after). */
const cardsByIds = async (db, ids) => (ids.length ? (await db.query(
  `SELECT ${CARD} FROM ${CARD_FROM} WHERE l.id = ANY($1::bigint[])`, [ids],
)).rows : []);

/** For the sitemap (PLAN N-09): the newest public listings, id and when they last changed. Nothing private. */
const forSitemap = async (db, limit) => (await db.query(
  `SELECT l.id, l.updated_at FROM listings l JOIN users u ON u.id = l.user_id
   WHERE l.status = 'active' AND u.status = 'active' ORDER BY l.bumped_at DESC, l.id DESC LIMIT $1`, [limit],
)).rows;

module.exports = {
  forSitemap,
  cardsByIds,
  CARD, CARD_FROM, findById, findOwn, insert, update, setStatus, bump, deleteDraft, addView, imageCount,
  setFavorite, isFavorite, distanceFromPlace, wantedBy, isVisible,
};
