/**
 * The admin side · SQL only (PLAN F-61). Lists page back by id (`before`), 50 at a time. Staff screens never get a
 * person's phone, e-mail or coordinates either (CLAUDE.md): a contact can be searched for, not read.
 */

/* ---------- the second step (TOTP; secrets sealed by core/totp.js) ---------- */

const totpOf = async (db, userId) => (await db.query(
  'SELECT totp_secret, totp_pending, totp_enabled_at FROM users WHERE id = $1', [userId],
)).rows[0];
const setTotpPending = (db, userId, sealed) => db.query('UPDATE users SET totp_pending = $2 WHERE id = $1', [userId, sealed]);
const enableTotp = (db, userId) => db.query(
  'UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled_at = now() WHERE id = $1', [userId],
);
const markStepUp = async (db, sessionId) => (await db.query(
  'UPDATE sessions SET step_up_at = now() WHERE id = $1 RETURNING step_up_at', [sessionId],
)).rows[0].step_up_at;

/* ---------- reports ---------- */

const REPORT_COLUMNS = `rp.id, rp.reporter_id, rp.target_type, rp.target_id, rp.reason, rp.body, rp.status, rp.handled_by,
  rp.resolution, rp.created_at, rp.handled_at, ru.display_name AS reporter_name,
  (SELECT count(*) FROM reports o WHERE o.target_type = rp.target_type AND o.target_id = rp.target_id AND o.status = 'open') AS open_on_target`;

/** Open ones oldest first (a queue); handled ones newest first. */
const reports = async (db, { status, type, before, limit }) => {
  const open = status === 'open';
  return (await db.query(
    `SELECT ${REPORT_COLUMNS} FROM reports rp JOIN users ru ON ru.id = rp.reporter_id
     WHERE rp.status = $1 AND ($2::text IS NULL OR rp.target_type = $2)
       AND ($3::bigint IS NULL OR rp.id ${open ? '>' : '<'} $3::bigint)
     ORDER BY rp.id ${open ? 'ASC' : 'DESC'} LIMIT $4`,
    [status, type || null, before || null, limit],
  )).rows;
};

const reportById = async (db, id, { lock = false } = {}) => (await db.query(
  `SELECT ${REPORT_COLUMNS} FROM reports rp JOIN users ru ON ru.id = rp.reporter_id WHERE rp.id = $1${lock ? ' FOR UPDATE OF rp' : ''}`, [id],
)).rows[0] || null;

/** Closes this report and every other open one on the same target; returns the reporters to tell. */
const closeReports = async (db, { targetType, targetId, status, handledBy, resolution }) => (await db.query(
  `UPDATE reports SET status = $3, handled_by = $4, resolution = $5, handled_at = now()
   WHERE target_type = $1 AND target_id = $2 AND status = 'open' RETURNING id, reporter_id`,
  [targetType, targetId, status, handledBy, resolution],
)).rows;

const countOpenReports = async (db) => Number((await db.query("SELECT count(*) AS n FROM reports WHERE status = 'open'")).rows[0].n);

/* ---------- what a report points at ---------- */

const listingBrief = async (db, id) => (await db.query(
  `SELECT l.id, l.title, l.body AS description, l.status, l.price, l.user_id, l.category_id, l.created_at, u.display_name AS owner_name
   FROM listings l JOIN users u ON u.id = l.user_id WHERE l.id = $1`, [id],
)).rows[0] || null;

const conversationBrief = async (db, id) => (await db.query(
  'SELECT id, listing_id, owner_id, buyer_id FROM conversations WHERE id = $1', [id],
)).rows[0] || null;

/** The last messages of a reported chat (only staff reading a report; logged in audit_logs). */
const conversationMessages = async (db, id, limit = 100) => (await db.query(
  `SELECT id, sender_id, type, body, offer_id, created_at FROM messages WHERE conversation_id = $1
   ORDER BY id DESC LIMIT $2`, [id, limit],
)).rows.reverse();

const reviewBrief = async (db, id) => (await db.query(
  'SELECT id, offer_id, from_user, to_user, rating, body, removed_at, created_at FROM reviews WHERE id = $1', [id],
)).rows[0] || null;

/* ---------- users ---------- */

const USER_COLUMNS = `u.id, u.display_name, u.role, u.status, u.blocked_reason, u.rating_avg, u.rating_count, u.deals_count,
  u.created_at, u.last_seen_at, u.totp_enabled_at IS NOT NULL AS totp_on,
  (SELECT count(*) FROM listings l WHERE l.user_id = u.id AND l.status IN ('active','reserved')) AS listings_active,
  (SELECT count(*) FROM reports r WHERE r.target_type = 'user' AND r.target_id = u.id) AS reports_against`;

/** By id, name part, or an exact phone / e-mail (found, never shown). */
const users = async (db, { q, status, role, before, limit }) => {
  const text = (q || '').trim();
  const asId = /^\d{1,18}$/.test(text) ? text : null;
  return (await db.query(
    `SELECT ${USER_COLUMNS} FROM users u
     WHERE u.status <> 'deleted'
       AND ($1::text = '' OR u.id = $2::bigint OR u.display_name ILIKE '%' || $1 || '%' OR lower(u.email) = lower($1) OR u.phone = $1)
       AND ($3::text IS NULL OR u.status = $3) AND ($4::text IS NULL OR u.role = $4)
       AND ($5::bigint IS NULL OR u.id < $5::bigint)
     ORDER BY u.id DESC LIMIT $6`,
    [text.replace(/[%_\\]/g, (c) => `\\${c}`), asId, status || null, role || null, before || null, limit],
  )).rows;
};

const userById = async (db, id, { lock = false } = {}) => (await db.query(
  `SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1${lock ? ' FOR UPDATE OF u' : ''}`, [id],
)).rows[0] || null;

const setUserStatus = (db, id, status, reason) => db.query(
  'UPDATE users SET status = $2, blocked_reason = $3 WHERE id = $1', [id, status, reason || null],
);

const setRole = (db, id, role) => db.query('UPDATE users SET role = $2 WHERE id = $1', [id, role]);

/* ---------- listings ---------- */

const listings = async (db, { q, status, userId, before, limit }) => (await db.query(
  `SELECT l.id, l.title, l.status, l.price, l.is_free, l.user_id, u.display_name AS owner_name, l.created_at,
     (SELECT count(*) FROM reports r WHERE r.target_type = 'listing' AND r.target_id = l.id) AS reports
   FROM listings l JOIN users u ON u.id = l.user_id
   WHERE ($1::text = '' OR l.title ILIKE '%' || $1 || '%' OR l.id::text = $1)
     AND ($2::text IS NULL OR l.status = $2) AND ($3::bigint IS NULL OR l.user_id = $3::bigint)
     AND ($4::bigint IS NULL OR l.id < $4::bigint)
   ORDER BY l.id DESC LIMIT $5`,
  [(q || '').trim().replace(/[%_\\]/g, (c) => `\\${c}`), status || null, userId || null, before || null, limit],
)).rows;

/** Taken down by a moderator: from any state an owner could still change. */
const removeListing = async (db, id) => (await db.query(
  `UPDATE listings SET status = 'removed', deal_offer_id = NULL, updated_at = now()
   WHERE id = $1 AND status IN ('draft','active','reserved','hidden') RETURNING id, user_id, title`, [id],
)).rows[0] || null;

/** Back to the owner as hidden: they look at it and publish again. */
const restoreListing = async (db, id) => (await db.query(
  `UPDATE listings SET status = 'hidden', updated_at = now() WHERE id = $1 AND status = 'removed' RETURNING id, user_id, title`, [id],
)).rows[0] || null;

/* ---------- reference data ---------- */

const updateCategory = async (db, id, { name, isActive, sortOrder, icon }) => (await db.query(
  `UPDATE categories SET name = COALESCE($2, name), is_active = COALESCE($3, is_active), sort_order = COALESCE($4, sort_order),
     icon = COALESCE($5, icon) WHERE id = $1 RETURNING id, parent_id, slug, name, icon, sort_order, is_active`,
  [id, name ?? null, isActive ?? null, sortOrder ?? null, icon ?? null],
)).rows[0] || null;

const categories = async (db) => (await db.query(
  `SELECT c.id, c.parent_id, c.slug, c.name, c.icon, c.sort_order, c.is_active,
     (SELECT count(*) FROM listings l WHERE l.category_id = c.id AND l.status = 'active') AS listings
   FROM categories c ORDER BY c.parent_id NULLS FIRST, c.sort_order, c.id`,
)).rows;

const updateRegion = async (db, id, { name, isActive, sortOrder }) => (await db.query(
  `UPDATE regions SET name = COALESCE($2, name), is_active = COALESCE($3, is_active), sort_order = COALESCE($4, sort_order)
   WHERE id = $1 RETURNING id, parent_id, level, kind, name, sort_order, is_active`,
  [id, name ?? null, isActive ?? null, sortOrder ?? null],
)).rows[0] || null;

const synonyms = async (db) => (await db.query('SELECT word, canonical FROM synonyms ORDER BY canonical, word')).rows;
const putSynonym = (db, word, canonical) => db.query(
  'INSERT INTO synonyms (word, canonical) VALUES ($1, $2) ON CONFLICT (word) DO UPDATE SET canonical = EXCLUDED.canonical', [word, canonical],
);
const deleteSynonym = async (db, word) => (await db.query('DELETE FROM synonyms WHERE word = $1', [word])).rowCount > 0;

const bannedWords = async (db) => (await db.query('SELECT word, action FROM banned_words ORDER BY word')).rows;
const putBanned = (db, word, action) => db.query(
  'INSERT INTO banned_words (word, action) VALUES ($1, $2) ON CONFLICT (word) DO UPDATE SET action = EXCLUDED.action', [word, action],
);
const deleteBanned = async (db, word) => (await db.query('DELETE FROM banned_words WHERE word = $1', [word])).rowCount > 0;

/* ---------- audit, jobs, numbers ---------- */

const auditPage = async (db, { actorId, targetType, targetId, before, limit }) => (await db.query(
  `SELECT a.id, a.actor_id, u.display_name AS actor_name, a.action, a.target_type, a.target_id, a.detail, a.created_at
   FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
   WHERE ($1::bigint IS NULL OR a.actor_id = $1::bigint) AND ($2::text IS NULL OR a.target_type = $2)
     AND ($3::bigint IS NULL OR a.target_id = $3::bigint) AND ($4::bigint IS NULL OR a.id < $4::bigint)
   ORDER BY a.id DESC LIMIT $5`,
  [actorId || null, targetType || null, targetId || null, before || null, limit],
)).rows;

const failedJobs = async (db, limit) => (await db.query(
  `SELECT id, type, attempts, max_attempts, last_error, created_at, finished_at FROM jobs WHERE status = 'failed'
   ORDER BY id DESC LIMIT $1`, [limit],
)).rows;

const retryJob = async (db, id) => (await db.query(
  `UPDATE jobs SET status = 'queued', attempts = 0, run_at = now(), locked_at = NULL, finished_at = NULL
   WHERE id = $1 AND status = 'failed' RETURNING id, type`, [id],
)).rows[0] || null;

const stats = async (db) => (await db.query(
  `SELECT
     (SELECT count(*) FROM users WHERE status = 'active') AS users_active,
     (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days') AS users_new_week,
     (SELECT count(*) FROM listings WHERE status = 'active') AS listings_active,
     (SELECT count(*) FROM listings WHERE created_at > now() - interval '7 days') AS listings_new_week,
     (SELECT count(*) FROM offers WHERE status = 'completed' AND completed_at > now() - interval '7 days') AS deals_week,
     (SELECT count(*) FROM reports WHERE status = 'open') AS reports_open,
     (SELECT count(*) FROM jobs WHERE status = 'failed') AS jobs_failed`,
)).rows[0];

/**
 * The pilot numbers (PLAN §13 «Хэмжих») over the last `days`. Made-up people (demo and load-test addresses) are
 * left out, so the numbers are about real use.
 */
const REAL = "u.email IS NULL OR (u.email NOT LIKE '%@demo.solie.mn' AND u.email NOT LIKE '%@load.solie.mn')";
const metrics = async (db, days) => (await db.query(
  `WITH since AS (SELECT now() - make_interval(days => $1::int) AS at),
   real_users AS (SELECT u.id FROM users u WHERE ${REAL}),
   o AS (SELECT o.kind, o.status, o.parent_offer_id FROM offers o, since
         WHERE o.created_at >= since.at AND o.buyer_id IN (SELECT id FROM real_users)),
   n AS (SELECT n.read_at FROM notifications n, since
         WHERE n.created_at >= since.at AND n.type IN ('match_want','match_mutual') AND n.user_id IN (SELECT id FROM real_users))
   SELECT
     (SELECT count(*) FROM listings l WHERE l.status = 'active' AND l.user_id IN (SELECT id FROM real_users)) AS listings_active,
     (SELECT count(*) FROM listings l, since WHERE l.published_at >= since.at AND l.user_id IN (SELECT id FROM real_users)) AS listings_new,
     (SELECT count(*) FROM users u, since WHERE u.created_at >= since.at AND u.status = 'active' AND (${REAL})) AS people_new,
     (SELECT count(*) FROM matches m, since WHERE m.created_at >= since.at AND m.user_id IN (SELECT id FROM real_users)) AS matches,
     (SELECT count(*) FROM n) AS alerts, (SELECT count(*) FROM n WHERE read_at IS NOT NULL) AS alerts_opened,
     (SELECT count(*) FROM reports r, since WHERE r.created_at >= since.at) AS reports,
     (SELECT json_object_agg(kind, json_build_object('offers', started, 'deals', done)) FROM (
        SELECT k.kind, (SELECT count(*) FROM o WHERE o.kind = k.kind AND o.parent_offer_id IS NULL) AS started,
               (SELECT count(*) FROM o WHERE o.kind = k.kind AND o.status = 'completed') AS done
        FROM (VALUES ('swap'), ('price'), ('free')) k(kind)) x) AS by_kind`,
  [days],
)).rows[0];

module.exports = {
  metrics, totpOf, setTotpPending, enableTotp, markStepUp, reports, reportById, closeReports, countOpenReports, listingBrief, conversationBrief, conversationMessages, reviewBrief,
  users, userById, setUserStatus, setRole, listings, removeListing, restoreListing,
  categories, updateCategory, updateRegion, synonyms, putSynonym, deleteSynonym, bannedWords, putBanned, deleteBanned,
  auditPage, failedJobs, retryJob, stats,
};
