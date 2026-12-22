/**
 * Offers · SQL only (PLAN §4.3, §6.4, §7.3). Locks always go listings first (by id), then the offer row, so two
 * accepts that share a listing wait for each other instead of deadlocking.
 */
const COLUMNS = `o.id, o.listing_id, o.kind, o.owner_id, o.buyer_id, o.made_by, o.parent_offer_id, o.cash_amount,
  o.cash_payer_id, o.note, o.status, o.owner_confirmed_at, o.buyer_confirmed_at, o.expires_at, o.accepted_at,
  o.completed_at, o.created_at, o.updated_at`;

const OPEN = ['pending', 'accepted'];

const findById = async (db, id, { lock = false } = {}) => (await db.query(
  `SELECT ${COLUMNS} FROM offers o WHERE o.id = $1${lock ? ' FOR UPDATE' : ''}`, [id],
)).rows[0] || null;

/** The open offer (pending or accepted) of one buyer on one listing. */
const openOf = async (db, listingId, buyerId, { lock = false } = {}) => (await db.query(
  `SELECT ${COLUMNS} FROM offers o
   WHERE o.listing_id = $1 AND o.buyer_id = $2 AND o.status = ANY($3::text[])${lock ? ' FOR UPDATE' : ''}`,
  [listingId, buyerId, OPEN],
)).rows[0] || null;

const insert = async (db, o) => (await db.query(
  `INSERT INTO offers (listing_id, kind, owner_id, buyer_id, made_by, parent_offer_id, cash_amount, cash_payer_id, note)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
  [o.listingId, o.kind, o.ownerId, o.buyerId, o.madeBy, o.parentId || null, o.cash, o.cashPayerId, o.note],
)).rows[0].id;

/** items: [{ listingId, side }] */
const insertItems = (db, offerId, items) => db.query(
  `INSERT INTO offer_items (offer_id, listing_id, side)
   SELECT $1, x.listing_id, x.side FROM unnest($2::bigint[], $3::text[]) AS x(listing_id, side)`,
  [offerId, items.map((i) => i.listingId), items.map((i) => i.side)],
);

const itemsOf = async (db, offerIds) => (await db.query(
  'SELECT offer_id, listing_id, side FROM offer_items WHERE offer_id = ANY($1::bigint[]) ORDER BY offer_id, side DESC, listing_id',
  [offerIds],
)).rows;

/** Locks every listing of the offer, in id order. Returns { id, user_id, status } rows. */
const lockListings = async (db, offerId) => (await db.query(
  `SELECT l.id, l.user_id, l.status, l.deal_offer_id FROM listings l
   WHERE l.id IN (SELECT listing_id FROM offer_items WHERE offer_id = $1)
   ORDER BY l.id FOR UPDATE OF l`,
  [offerId],
)).rows;

/** Listings by id with owner and status (for checking what a person puts into a swap). */
const listingsByIds = async (db, ids) => (await db.query(
  'SELECT id, user_id, status FROM listings WHERE id = ANY($1::bigint[])', [ids],
)).rows;

/** A status step from the given states. Returns true when the row changed. */
const setStatus = async (db, id, from, to, extra = '') => (await db.query(
  `UPDATE offers SET status = $3, updated_at = now()${extra} WHERE id = $1 AND status = ANY($2::text[]) RETURNING id`,
  [id, from, to],
)).rowCount > 0;

const accept = (db, id) => setStatus(db, id, ['pending'], 'accepted', ', accepted_at = now()');

const reserveListings = (db, offerId) => db.query(
  `UPDATE listings SET status = 'reserved', deal_offer_id = $1, updated_at = now()
   WHERE id IN (SELECT listing_id FROM offer_items WHERE offer_id = $1) AND status = 'active'`,
  [offerId],
);

/** A deal called off: its listings are active again. */
const releaseListings = (db, offerId) => db.query(
  `UPDATE listings SET status = 'active', deal_offer_id = NULL, updated_at = now()
   WHERE deal_offer_id = $1 AND status = 'reserved'`,
  [offerId],
);

/** One side said «it happened». Returns the row after the change. */
const confirmBy = async (db, id, side) => (await db.query(
  `UPDATE offers SET ${side === 'owner' ? 'owner_confirmed_at' : 'buyer_confirmed_at'} = COALESCE(${side === 'owner' ? 'owner_confirmed_at' : 'buyer_confirmed_at'}, now()),
     updated_at = now()
   WHERE id = $1 AND status = 'accepted' RETURNING ${COLUMNS.replace(/o\./g, '')}`,
  [id],
)).rows[0] || null;

const FINAL = { swap: 'swapped', price: 'sold', free: 'given' };

/**
 * The deal is done: the offer completed, its listings swapped / sold / given, other open offers on them closed,
 * both people one deal more. Returns the ids of the offers closed by it (their makers hear of it).
 */
const complete = async (db, offer) => {
  await db.query("UPDATE offers SET status = 'completed', completed_at = now(), updated_at = now() WHERE id = $1", [offer.id]);
  await db.query(
    `UPDATE listings SET status = $2, closed_at = now(), updated_at = now()
     WHERE deal_offer_id = $1 AND status = 'reserved'`,
    [offer.id, FINAL[offer.kind]],
  );
  const closed = (await db.query(
    `UPDATE offers SET status = 'closed', updated_at = now()
     WHERE status = 'pending' AND id <> $1
       AND id IN (SELECT offer_id FROM offer_items WHERE listing_id IN (SELECT listing_id FROM offer_items WHERE offer_id = $1))
     RETURNING id, made_by, owner_id, buyer_id, listing_id`,
    [offer.id],
  )).rows;
  await db.query('UPDATE users SET deals_count = deals_count + 1 WHERE id IN ($1, $2)', [offer.owner_id, offer.buyer_id]);
  return closed;
};

/** Pending offers on a listing that its owner closed or that is gone: they can no longer be accepted. */
const closePendingOn = (db, listingId) => db.query(
  `UPDATE offers SET status = 'closed', updated_at = now()
   WHERE status = 'pending' AND id IN (SELECT offer_id FROM offer_items WHERE listing_id = $1)`,
  [listingId],
);

/** An account deleted: its open offers end and the other side's listings are free again. */
const dropAllOf = async (db, userId) => {
  const accepted = (await db.query(
    "SELECT id FROM offers WHERE status = 'accepted' AND (owner_id = $1 OR buyer_id = $1)", [userId],
  )).rows;
  for (const row of accepted) await releaseListings(db, row.id);
  await db.query(
    `UPDATE offers SET status = 'cancelled', updated_at = now()
     WHERE status IN ('pending','accepted') AND (owner_id = $1 OR buyer_id = $1)`,
    [userId],
  );
};

/** A moderator removed a listing: every open offer it is part of ends, reserved listings are free again. */
const endAllOn = async (db, listingId) => {
  const open = (await db.query(
    `SELECT o.id, o.status FROM offers o
     WHERE o.status IN ('pending','accepted') AND o.id IN (SELECT offer_id FROM offer_items WHERE listing_id = $1)`,
    [listingId],
  )).rows;
  for (const row of open) {
    if (row.status === 'accepted') await releaseListings(db, row.id);
    await setStatus(db, row.id, ['pending', 'accepted'], 'closed');
  }
  return open.length;
};

/** A block between two people ends their open offers both ways; reserved listings are free again. */
const dropBetween = async (db, a, b) => {
  const open = (await db.query(
    `SELECT id, status FROM offers WHERE status IN ('pending','accepted')
       AND ((owner_id = $1 AND buyer_id = $2) OR (owner_id = $2 AND buyer_id = $1))`,
    [a, b],
  )).rows;
  for (const row of open) {
    await lockListings(db, row.id);
    if (row.status === 'accepted') await releaseListings(db, row.id);
    await setStatus(db, row.id, ['pending', 'accepted'], 'cancelled');
  }
  return open.length;
};

/** Free requests this person sent since `since` (PLAN §14: a daily limit against resellers). */
const freeRequestsSince = async (db, userId, since) => Number((await db.query(
  "SELECT count(*) AS n FROM offers WHERE buyer_id = $1 AND made_by = $1 AND kind = 'free' AND parent_offer_id IS NULL AND created_at >= $2",
  [userId, since],
)).rows[0].n);

/** Counts on one listing for its page: pending offers, of them price offers (PLAN §4.3: the count only). */
const countsOn = async (db, listingId) => {
  const row = (await db.query(
    `SELECT count(*) AS pending, count(*) FILTER (WHERE kind = 'price') AS price
     FROM offers WHERE listing_id = $1 AND status = 'pending'`,
    [listingId],
  )).rows[0];
  return { pending: Number(row.pending), price: Number(row.price) };
};

const BOX = { in: 'o.owner_id', out: 'o.buyer_id' };
const STATES = { open: ['pending', 'accepted'], done: ['completed', 'declined', 'countered', 'cancelled', 'expired', 'closed'] };

/** One page of a person's offers: in (on their listings) or out (theirs on others'); newest first, by id. */
const page = async (db, userId, { box, state, listingId = null, beforeId = null, limit }) => (await db.query(
  `SELECT ${COLUMNS} FROM offers o
   WHERE ${BOX[box]} = $1 AND o.status = ANY($2::text[])
     AND ($3::bigint IS NULL OR o.listing_id = $3::bigint)
     AND ($4::bigint IS NULL OR o.id < $4::bigint)
   ORDER BY o.id DESC LIMIT $5`,
  [userId, STATES[state], listingId, beforeId, limit],
)).rows;

/** The earlier versions of an offer (counter offers), newest first. */
const history = async (db, id) => (await db.query(
  `WITH RECURSIVE chain AS (
     SELECT ${COLUMNS}, 0 AS depth FROM offers o WHERE o.id = $1
     UNION ALL
     SELECT ${COLUMNS}, c.depth + 1 FROM offers o JOIN chain c ON o.id = c.parent_offer_id WHERE c.depth < 50
   )
   SELECT * FROM chain WHERE depth > 0 ORDER BY depth`,
  [id],
)).rows;

/** Pending offers past their 7 days → expired. */
const expireDue = async (db) => (await db.query(
  `UPDATE offers SET status = 'expired', updated_at = now()
   WHERE status = 'pending' AND expires_at <= now()
   RETURNING id, listing_id, made_by, owner_id, buyer_id, kind`,
)).rows;

/** Accepted deals older than `days` (PLAN §4.4 reminders and the 14-day end). */
const acceptedBefore = async (db, days) => (await db.query(
  `SELECT ${COLUMNS} FROM offers o WHERE o.status = 'accepted' AND o.accepted_at <= now() - ($1::int * INTERVAL '1 day')
   ORDER BY o.id LIMIT 500`,
  [days],
)).rows;

module.exports = {
  findById, openOf, insert, insertItems, itemsOf, lockListings, listingsByIds, setStatus, accept, reserveListings,
  releaseListings, confirmBy, complete, closePendingOn, dropAllOf, dropBetween, endAllOn, freeRequestsSince, countsOn, page, history,
  expireDue, acceptedBefore, FINAL, STATES,
};
