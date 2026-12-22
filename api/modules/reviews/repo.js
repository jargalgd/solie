/**
 * Reviews · SQL only (PLAN §7.3). The person's rating is kept on users (rating_avg, rating_count) and recounted in
 * the same transaction as every new or removed review (PLAN §7.3 «API-аар шалгах»).
 */
const insert = async (db, r) => (await db.query(
  `INSERT INTO reviews (offer_id, from_user, to_user, rating, body) VALUES ($1, $2, $3, $4, $5)
   ON CONFLICT (offer_id, from_user) DO NOTHING RETURNING id`,
  [r.offerId, r.fromUser, r.toUser, r.rating, r.body || ''],
)).rows[0] || null;

const recount = (db, userId) => db.query(
  `UPDATE users u SET rating_avg = x.avg, rating_count = x.n
   FROM (SELECT round(avg(rating)::numeric, 2) AS avg, count(*) AS n FROM reviews WHERE to_user = $1 AND removed_at IS NULL) x
   WHERE u.id = $1`,
  [userId],
);

const mineFor = async (db, offerId, userId) => (await db.query(
  'SELECT id, rating FROM reviews WHERE offer_id = $1 AND from_user = $2', [offerId, userId],
)).rows[0] || null;

/** Reviews a person got, newest first (by id). */
const pageTo = async (db, userId, beforeId, limit) => (await db.query(
  `SELECT rv.id, rv.rating, rv.body, rv.from_user, rv.created_at, o.kind, l.title AS listing_title
   FROM reviews rv JOIN offers o ON o.id = rv.offer_id JOIN listings l ON l.id = o.listing_id
   WHERE rv.to_user = $1 AND rv.removed_at IS NULL AND ($2::bigint IS NULL OR rv.id < $2::bigint)
   ORDER BY rv.id DESC LIMIT $3`,
  [userId, beforeId, limit],
)).rows;

const findById = async (db, id) => (await db.query(
  'SELECT id, offer_id, from_user, to_user, rating, body, removed_at, created_at FROM reviews WHERE id = $1', [id],
)).rows[0] || null;

const remove = async (db, id) => (await db.query(
  'UPDATE reviews SET removed_at = COALESCE(removed_at, now()) WHERE id = $1 RETURNING to_user', [id],
)).rows[0] || null;

module.exports = { insert, recount, mineFor, pageTo, findById, remove };
