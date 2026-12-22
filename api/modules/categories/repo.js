/** Categories · SQL. */
const listActive = async (db) => (await db.query(
  `SELECT c.id, c.parent_id, c.slug, c.name, c.icon, c.fields, c.has_condition, c.sort_order
   FROM categories c
   LEFT JOIN categories p ON p.id = c.parent_id
   WHERE c.is_active AND (p.id IS NULL OR p.is_active)
   ORDER BY c.parent_id NULLS FIRST, c.sort_order, c.id`,
)).rows;

/** A level-2 category a listing may go in (active, parent active), with its fields. */
const findPostable = async (db, id) => (await db.query(
  `SELECT c.id, c.parent_id, c.slug, c.name, c.fields, c.has_condition
   FROM categories c JOIN categories p ON p.id = c.parent_id
   WHERE c.id = $1 AND c.is_active AND p.is_active`,
  [id],
)).rows[0] || null;

/** A category's slug and its root's. */
const slugsOf = async (db, id) => (await db.query(
  'SELECT c.slug, p.slug AS root_slug FROM categories c LEFT JOIN categories p ON p.id = c.parent_id WHERE c.id = $1', [id],
)).rows[0] || null;

const namesBySlugs = async (db, slugs) => (await db.query(
  'SELECT slug, name FROM categories WHERE slug = ANY($1::text[]) ORDER BY sort_order', [slugs],
)).rows;

module.exports = { listActive, findPostable, slugsOf, namesBySlugs };
