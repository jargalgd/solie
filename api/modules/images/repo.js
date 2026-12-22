/** Listing pictures · SQL. A picture with listing_id NULL is a fresh upload not yet attached. */
const insert = async (db, { userId, file, width, height }) => (await db.query(
  `INSERT INTO listing_images (user_id, file, width, height) VALUES ($1, $2, $3, $4)
   RETURNING id, file, width, height`,
  [userId, file, width, height],
)).rows[0];

/** Today's uploads by one person (a guard against filling the disk). */
const countToday = async (db, userId) => Number((await db.query(
  "SELECT count(*) AS n FROM listing_images WHERE user_id = $1 AND created_at > now() - INTERVAL '1 day'",
  [userId],
)).rows[0].n);

/** Deletes an own picture that is not attached, or attached to an own listing; the file name for removal. */
const removeOwn = async (db, userId, id) => (await db.query(
  `DELETE FROM listing_images i
   WHERE i.id = $2 AND i.user_id = $1
     AND (i.listing_id IS NULL OR EXISTS (SELECT 1 FROM listings l WHERE l.id = i.listing_id AND l.user_id = $1))
   RETURNING file`,
  [userId, id],
)).rows[0] || null;

/**
 * Sets a listing's pictures to `ids`, in that order. Only the person's own pictures that are free or already on
 * this listing may be used; pictures left out are detached (and later removed with the orphan cleanup).
 * Returns the number of ids that were usable.
 */
const attach = async (db, userId, listingId, ids) => {
  const usable = (await db.query(
    `UPDATE listing_images i SET listing_id = $2, sort_order = o.ord - 1
     FROM unnest($3::bigint[]) WITH ORDINALITY AS o(id, ord)
     WHERE i.id = o.id AND i.user_id = $1 AND (i.listing_id IS NULL OR i.listing_id = $2)
     RETURNING i.id`,
    [userId, listingId, ids],
  )).rowCount;
  await db.query(
    `UPDATE listing_images SET listing_id = NULL, created_at = now()
     WHERE listing_id = $1 AND NOT (id = ANY($2::bigint[]))`,
    [listingId, ids],
  );
  return usable;
};

/** Pictures of many listings at once: Map listingId → [{ file, width, height, total }] (total: all of the listing's). */
const ofListings = async (db, listingIds, { firstOnly = false } = {}) => {
  const map = new Map();
  if (!listingIds.length) return map;
  const rows = (await db.query(
    `SELECT ${firstOnly ? 'DISTINCT ON (listing_id)' : ''} id, listing_id, file, width, height,
       count(*) OVER (PARTITION BY listing_id) AS total
     FROM listing_images WHERE listing_id = ANY($1::bigint[])
     ORDER BY listing_id, sort_order, id`,
    [listingIds],
  )).rows;
  for (const row of rows) {
    const key = String(row.listing_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
};

/** Uploads never attached within a day (PLAN §4.7), oldest first. */
const orphans = async (db, limit = 500) => (await db.query(
  `SELECT id, file FROM listing_images
   WHERE listing_id IS NULL AND created_at < now() - INTERVAL '24 hours'
   ORDER BY created_at LIMIT $1`,
  [limit],
)).rows;

/** Pictures of listings closed more than 90 days ago (PLAN §4.7). */
const expired = async (db, limit = 500) => (await db.query(
  `SELECT i.id, i.file FROM listing_images i JOIN listings l ON l.id = i.listing_id
   WHERE l.status IN ('closed','swapped','sold','given','removed') AND l.closed_at < now() - INTERVAL '90 days'
   LIMIT $1`,
  [limit],
)).rows;

const deleteRow = (db, id) => db.query('DELETE FROM listing_images WHERE id = $1', [id]);

module.exports = { insert, countToday, removeOwn, attach, ofListings, orphans, expired, deleteRow };
