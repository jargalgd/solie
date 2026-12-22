/**
 * Users · SQL. `db` is the pool or a transaction client. Ids leave as strings (BIGINT), never as numbers.
 */
const COLUMNS = `u.id, u.phone, u.email, u.display_name, u.avatar_file, u.role, u.status, u.region_id,
  u.rating_avg, u.rating_count, u.deals_count, u.verified_at, u.created_at, u.deleted_at,
  r.name AS region_name`;
const FROM = 'users u LEFT JOIN regions r ON r.id = u.region_id';

const DELETED_NAME = 'Устгасан хэрэглэгч';

const ratingOf = (row) => ({
  average: row.rating_avg === null ? null : Number(row.rating_avg),
  count: Number(row.rating_count),
});

const regionOf = (row) => (row.region_id ? { id: String(row.region_id), name: row.region_name } : null);

/** What a person sees of themselves. */
const toMe = (row) => (row ? {
  id: String(row.id),
  phone: row.phone || null,
  email: row.email || null,
  displayName: row.display_name,
  avatar: row.avatar_file || null,
  role: row.role,
  region: regionOf(row),
  rating: ratingOf(row),
  dealsCount: Number(row.deals_count),
  createdAt: row.created_at,
} : null);

/** What others see (PLAN N-12: never phone, e-mail or coordinates). */
const toPublic = (row) => (row ? {
  id: String(row.id),
  displayName: row.status === 'deleted' ? DELETED_NAME : row.display_name,
  avatar: row.status === 'deleted' ? null : row.avatar_file || null,
  region: row.status === 'deleted' ? null : regionOf(row),
  rating: ratingOf(row),
  dealsCount: Number(row.deals_count),
  deleted: row.status === 'deleted',
  createdAt: row.created_at,
} : null);

const findById = async (db, id) => (await db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE u.id = $1`, [id])).rows[0] || null;

/** By the sign-in contact; deleted accounts have no contact left, so they are never found. */
const findByContact = async (db, { phone, email }, { lock = false } = {}) => {
  const where = phone ? 'u.phone = $1' : 'lower(u.email) = lower($1)';
  const sql = `SELECT ${COLUMNS} FROM ${FROM} WHERE ${where}${lock ? ' FOR UPDATE OF u' : ''}`;
  return (await db.query(sql, [phone || email])).rows[0] || null;
};

/** A new verified user; a duplicate contact raises 23505 (the caller reads the row again). */
const insertVerified = async (db, { phone, email }) => {
  const id = (await db.query(
    `INSERT INTO users (phone, email, verified_at) VALUES ($1, $2, now())
     ON CONFLICT DO NOTHING RETURNING id`,
    [phone, email],
  )).rows[0]?.id;
  return id ? findById(db, id) : null;
};

const markVerified = (db, id) => db.query('UPDATE users SET verified_at = COALESCE(verified_at, now()), last_seen_at = now() WHERE id = $1', [id]);

const regionIsDistrict = async (db, regionId) => (await db.query(
  'SELECT 1 FROM regions WHERE id = $1 AND level = 2 AND is_active',
  [regionId],
)).rowCount > 0;

const updateProfile = async (db, id, { displayName, regionId }) => {
  await db.query(
    `UPDATE users SET
       display_name = COALESCE($2, display_name),
       region_id = CASE WHEN $3::boolean THEN $4::int ELSE region_id END
     WHERE id = $1 AND status = 'active'`,
    [id, displayName ?? null, regionId !== undefined, regionId ?? null],
  );
  return findById(db, id);
};

/**
 * Deleting an account (PLAN §7.3): the row stays (reviews and deals point at it) but name, phone, e-mail and
 * picture go; listings close; sessions, devices, saved places and wants are removed.
 */
const anonymize = async (db, id) => {
  const row = (await db.query('SELECT phone, email FROM users WHERE id = $1 FOR UPDATE', [id])).rows[0];
  await db.query(
    `UPDATE users SET status = 'deleted', deleted_at = now(), display_name = '', phone = NULL, email = NULL,
       avatar_file = NULL, region_id = NULL
     WHERE id = $1`,
    [id],
  );
  await db.query(
    `UPDATE listings SET status = 'closed', closed_at = now(), updated_at = now()
     WHERE user_id = $1 AND status IN ('draft','active','hidden')`,
    [id],
  );
  await db.query('DELETE FROM sessions WHERE user_id = $1', [id]);
  await db.query('DELETE FROM devices WHERE user_id = $1', [id]);
  await db.query('DELETE FROM wants WHERE user_id = $1', [id]);
  await db.query('DELETE FROM user_places WHERE user_id = $1', [id]);
  await db.query('DELETE FROM favorites WHERE user_id = $1', [id]);
  await db.query('DELETE FROM notification_prefs WHERE user_id = $1', [id]);
  const targets = [row?.phone, row?.email && row.email.toLowerCase()].filter(Boolean);
  if (targets.length) await db.query('DELETE FROM otps WHERE target = ANY($1::text[])', [targets]);
};

module.exports = {
  DELETED_NAME, toMe, toPublic, findById, findByContact, insertVerified, markVerified, regionIsDistrict, updateProfile, anonymize,
};
