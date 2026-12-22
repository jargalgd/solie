/**
 * Chat · SQL only (PLAN §6.5, §7.3). One conversation per (listing, buyer); the listing's owner is the other side.
 * A person only reaches a conversation they are in: every read carries the member check in its WHERE.
 */
const CONV = `c.id, c.listing_id, c.owner_id, c.buyer_id, c.owner_read_id, c.buyer_read_id, c.last_message_at, c.created_at`;

const MESSAGE = `m.id, m.conversation_id, m.sender_id, m.client_id, m.type, m.body, m.offer_id, m.image_file, m.image_width,
  m.image_height, m.image_deleted_at, m.created_at, o.kind AS offer_kind, o.status AS offer_status,
  o.cash_amount AS offer_cash, o.cash_payer_id AS offer_cash_payer, o.made_by AS offer_made_by`;
const MESSAGE_FROM = 'messages m LEFT JOIN offers o ON o.id = m.offer_id';

/** The conversation of (listing, buyer), made when missing. */
const ensure = async (db, { listingId, ownerId, buyerId }) => {
  await db.query(
    `INSERT INTO conversations (listing_id, owner_id, buyer_id) VALUES ($1, $2, $3)
     ON CONFLICT (listing_id, buyer_id) DO NOTHING`,
    [listingId, ownerId, buyerId],
  );
  return (await db.query(
    `SELECT ${CONV} FROM conversations c WHERE c.listing_id = $1 AND c.buyer_id = $2`, [listingId, buyerId],
  )).rows[0];
};

const findOf = (db, listingId, buyerId) => db.query(
  'SELECT id FROM conversations WHERE listing_id = $1 AND buyer_id = $2', [listingId, buyerId],
).then((r) => (r.rows[0] ? String(r.rows[0].id) : null));

/** The conversation when `userId` is in it, else null. */
const findMine = async (db, id, userId, { lock = false } = {}) => (await db.query(
  `SELECT ${CONV} FROM conversations c WHERE c.id = $1 AND $2 IN (c.owner_id, c.buyer_id)${lock ? ' FOR UPDATE' : ''}`,
  [id, userId],
)).rows[0] || null;

/** The summary columns of a conversation as $1 (the person) sees it: listing, other side, last message, unread. */
const SUMMARY = `${CONV},
     l.title AS listing_title, l.status AS listing_status, l.price AS listing_price, l.is_free AS listing_free,
     l.accepts_swap AS listing_swap, l.accepts_sale AS listing_sale, l.accepts_offers AS listing_offers,
     (SELECT i.file FROM listing_images i WHERE i.listing_id = l.id ORDER BY i.sort_order, i.id LIMIT 1) AS listing_image,
     CASE WHEN c.owner_id = $1 THEN c.buyer_id ELSE c.owner_id END AS other_id,
     last.type AS last_type, last.body AS last_body, last.sender_id AS last_sender, last.id AS last_id,
     (SELECT count(*) FROM messages u
       WHERE u.conversation_id = c.id AND u.sender_id IS DISTINCT FROM $1
         AND u.id > CASE WHEN c.owner_id = $1 THEN c.owner_read_id ELSE c.buyer_read_id END) AS unread
   FROM conversations c
   JOIN listings l ON l.id = c.listing_id
   LEFT JOIN LATERAL (SELECT id, type, body, sender_id FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) last ON true
   WHERE $1 IN (c.owner_id, c.buyer_id)`;

/** One page of a person's conversations, latest first (keyset on last_message_at, id). */
const page = async (db, userId, after, limit) => (await db.query(
  `SELECT ${SUMMARY}
     AND ($2::timestamptz IS NULL OR (c.last_message_at, c.id) < ($2::timestamptz, $3::bigint))
   ORDER BY c.last_message_at DESC, c.id DESC
   LIMIT $4`,
  [userId, after?.at || null, after?.id || null, limit],
)).rows;

/** One conversation's summary, when the person is in it. */
const summary = async (db, userId, id) => (await db.query(
  `SELECT ${SUMMARY} AND c.id = $2`, [userId, id],
)).rows[0] || null;

/** Messages a person has not read, over all their conversations. */
const unreadTotal = async (db, userId) => Number((await db.query(
  `SELECT count(*) AS n FROM conversations c JOIN messages m ON m.conversation_id = c.id
   WHERE $1 IN (c.owner_id, c.buyer_id) AND m.sender_id IS DISTINCT FROM $1
     AND m.id > CASE WHEN c.owner_id = $1 THEN c.owner_read_id ELSE c.buyer_read_id END`,
  [userId],
)).rows[0].n);

/** Older messages (before an id), newest first; the service turns them round. */
const before = async (db, conversationId, beforeId, limit) => (await db.query(
  `SELECT ${MESSAGE} FROM ${MESSAGE_FROM}
   WHERE m.conversation_id = $1 AND ($2::bigint IS NULL OR m.id < $2::bigint)
   ORDER BY m.id DESC LIMIT $3`,
  [conversationId, beforeId, limit],
)).rows;

/** Messages after an id, oldest first: what a client missed while it was away (PLAN §6.5). */
const after = async (db, conversationId, afterId, limit) => (await db.query(
  `SELECT ${MESSAGE} FROM ${MESSAGE_FROM}
   WHERE m.conversation_id = $1 AND m.id > $2 ORDER BY m.id LIMIT $3`,
  [conversationId, afterId, limit],
)).rows;

const messageById = async (db, id) => (await db.query(
  `SELECT ${MESSAGE} FROM ${MESSAGE_FROM} WHERE m.id = $1`, [id],
)).rows[0] || null;

/**
 * Adds a message. A client_id sent again returns the first message instead (PLAN §6.5: a retry never doubles).
 * Returns { row, created }.
 */
const insert = async (db, m) => {
  const inserted = (await db.query(
    `INSERT INTO messages (conversation_id, sender_id, client_id, type, body, offer_id, image_file, image_width, image_height)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (conversation_id, sender_id, client_id) DO NOTHING RETURNING id`,
    [m.conversationId, m.senderId || null, m.clientId || null, m.type, m.body || '', m.offerId || null,
      m.imageFile || null, m.imageWidth || null, m.imageHeight || null],
  )).rows[0];
  if (inserted) {
    await db.query(
      `UPDATE conversations SET last_message_at = now(),
         owner_read_id = CASE WHEN owner_id = $2 THEN $3 ELSE owner_read_id END,
         buyer_read_id = CASE WHEN buyer_id = $2 THEN $3 ELSE buyer_read_id END
       WHERE id = $1`,
      [m.conversationId, m.senderId || null, inserted.id],
    );
    return { row: await messageById(db, inserted.id), created: true };
  }
  const existing = (await db.query(
    `SELECT ${MESSAGE} FROM ${MESSAGE_FROM} WHERE m.conversation_id = $1 AND m.sender_id = $2 AND m.client_id = $3`,
    [m.conversationId, m.senderId, m.clientId],
  )).rows[0];
  return { row: existing, created: false };
};

/** Moves a person's read mark forward (never back), up to the last message. Returns the new mark. */
const markRead = async (db, conversationId, userId, upTo) => {
  const row = (await db.query(
    `UPDATE conversations c SET
       owner_read_id = CASE WHEN c.owner_id = $2 THEN GREATEST(c.owner_read_id, LEAST($3::bigint, x.last)) ELSE c.owner_read_id END,
       buyer_read_id = CASE WHEN c.buyer_id = $2 THEN GREATEST(c.buyer_read_id, LEAST($3::bigint, x.last)) ELSE c.buyer_read_id END
     FROM (SELECT COALESCE(max(id), 0) AS last FROM messages WHERE conversation_id = $1) x
     WHERE c.id = $1
     RETURNING CASE WHEN c.owner_id = $2 THEN c.owner_read_id ELSE c.buyer_read_id END AS read_id`,
    [conversationId, userId, upTo],
  )).rows[0];
  return row ? String(row.read_id) : '0';
};

/** Chat pictures past their days (PLAN §4.7: 30), unless the conversation is in an open report. */
const expiredImages = async (db, days, limit = 500) => (await db.query(
  `SELECT m.id, m.image_file FROM messages m
   WHERE m.image_file IS NOT NULL AND m.created_at < now() - ($1::int * INTERVAL '1 day')
     AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.status = 'open' AND r.target_type = 'conversation' AND r.target_id = m.conversation_id)
   ORDER BY m.id LIMIT $2`,
  [days, limit],
)).rows;

/** Called only after the file is gone (PLAN §4.7). */
const markImageDeleted = (db, id) => db.query(
  'UPDATE messages SET image_file = NULL, image_deleted_at = now() WHERE id = $1', [id],
);

/** Text older than a year goes (PLAN §4.7), again not while a report is open. */
const deleteOldMessages = async (db, days) => (await db.query(
  `DELETE FROM messages m
   WHERE m.created_at < now() - ($1::int * INTERVAL '1 day') AND m.image_file IS NULL
     AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.status = 'open' AND r.target_type = 'conversation' AND r.target_id = m.conversation_id)`,
  [days],
)).rowCount;

module.exports = {
  ensure, findOf, findMine, page, summary, unreadTotal, before, after, messageById, insert, markRead, expiredImages,
  markImageDeleted, deleteOldMessages,
};
