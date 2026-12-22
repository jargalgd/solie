/**
 * Matching · SQL (PLAN §4.5, §7.4). word_similarity(want, listing): how well the want's words appear in the
 * listing's text (both folded, with synonyms). The way, category, price, place and blocks are filters.
 */

/** A want and a listing fit each other (everything but the text score); `w`, `l`, `p` (want's place), `r` (listing's region). */
const FITS = `((l.is_free AND w.by_free) OR (l.accepts_swap AND w.by_swap) OR (l.accepts_sale AND w.by_buy))
  AND (w.max_price IS NULL OR l.price IS NULL OR l.price <= w.max_price)
  AND (w.category_id IS NULL OR w.category_id = l.category_id
       OR w.category_id = (SELECT parent_id FROM categories WHERE id = l.category_id))
  AND (w.region_id IS NULL OR w.region_id IN (l.region_id, r.parent_id))
  AND (w.radius_m IS NULL OR p.point IS NULL OR ST_DWithin(p.point, l.point, w.radius_m))
  AND EXISTS (SELECT 1 FROM users ou WHERE ou.id = l.user_id AND ou.status = 'active')
  AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.user_id = w.user_id AND b.blocked_id = l.user_id)
       OR (b.user_id = l.user_id AND b.blocked_id = w.user_id))`;

/** The §7.4 query: for a new listing, the best want of each person (not the owner). */
const wantsForListing = async (db, listingId, threshold) => (await db.query(
  `SELECT DISTINCT ON (w.user_id)
          w.user_id, w.id AS want_id,
          word_similarity(w.search_text, l.search_text) AS score,
          CASE WHEN p.point IS NOT NULL THEN ST_Distance(p.point, l.point)::int END AS distance_m
   FROM listings l
   JOIN regions r ON r.id = l.region_id
   JOIN wants w ON w.status = 'active' AND w.user_id <> l.user_id
   LEFT JOIN user_places p ON p.id = w.place_id
   WHERE l.id = $1 AND l.status = 'active'
     AND word_similarity(w.search_text, l.search_text) >= $2::real
     AND ${FITS}
   ORDER BY w.user_id, score DESC, w.id`,
  [listingId, threshold],
)).rows;

/**
 * Mutual (PLAN §4.5 step 5): for each person in `userIds`, one of their active listings that one of `ownerId`'s
 * active wants fits. Returns [{ user_id, listing_id, want_id, score, distance_m }].
 */
const mutualFor = async (db, ownerId, userIds, threshold) => (userIds.length ? (await db.query(
  `SELECT DISTINCT ON (l.user_id)
          l.user_id, l.id AS listing_id, w.id AS want_id,
          word_similarity(w.search_text, l.search_text) AS score,
          CASE WHEN p.point IS NOT NULL THEN ST_Distance(p.point, l.point)::int END AS distance_m
   FROM wants w
   JOIN listings l ON l.user_id = ANY($2::bigint[]) AND l.status = 'active'
   JOIN regions r ON r.id = l.region_id
   LEFT JOIN user_places p ON p.id = w.place_id
   WHERE w.user_id = $1 AND w.status = 'active'
     AND word_similarity(w.search_text, l.search_text) >= $3::real
     AND ${FITS}
   ORDER BY l.user_id, score DESC, l.bumped_at DESC`,
  [ownerId, userIds, threshold],
)).rows : []);

/** For a new want: the listings that were there before it and fit it, best first. */
const listingsForWant = async (db, wantId, threshold, limit = 50) => (await db.query(
  `SELECT l.id AS listing_id, l.user_id AS owner_id,
          word_similarity(w.search_text, l.search_text) AS score,
          CASE WHEN p.point IS NOT NULL THEN ST_Distance(p.point, l.point)::int END AS distance_m
   FROM wants w
   JOIN listings l ON l.status = 'active' AND l.user_id <> w.user_id
     -- listings published after the want reach it through match_listing (with an alert); not here, silently
     AND l.published_at < w.created_at
   JOIN regions r ON r.id = l.region_id
   LEFT JOIN user_places p ON p.id = w.place_id
   WHERE w.id = $1 AND w.status = 'active'
     AND word_similarity(w.search_text, l.search_text) >= $2::real
     AND ${FITS}
   ORDER BY score DESC, l.bumped_at DESC
   LIMIT $3`,
  [wantId, threshold, limit],
)).rows;

/** One match per person and listing; returns the row only when it is new. */
const insertMatch = async (db, m) => (await db.query(
  `INSERT INTO matches (user_id, listing_id, want_id, kind, distance_m, score, notified_at)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   ON CONFLICT (user_id, listing_id) DO NOTHING
   RETURNING id`,
  [m.userId, m.listingId, m.wantId, m.kind, m.distanceM ?? null, m.score ?? null, m.notifiedAt ?? null],
)).rows[0] || null;

/** An earlier plain match becomes mutual (a new listing of the other side made it so). */
const upgradeToMutual = async (db, userId, listingId) => (await db.query(
  `UPDATE matches SET kind = 'mutual' WHERE user_id = $1 AND listing_id = $2 AND kind <> 'mutual' AND dismissed_at IS NULL
   RETURNING id`,
  [userId, listingId],
)).rows[0] || null;

const markNotified = (db, id) => db.query('UPDATE matches SET notified_at = now() WHERE id = $1', [id]);

const listingBrief = async (db, id) => (await db.query(
  'SELECT id, user_id, title, is_free, accepts_swap, accepts_sale, accepts_offers FROM listings WHERE id = $1', [id],
)).rows[0] || null;

module.exports = { wantsForListing, mutualFor, listingsForWant, insertMatch, upgradeToMutual, markNotified, listingBrief };
