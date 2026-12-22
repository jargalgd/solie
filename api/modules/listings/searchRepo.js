/**
 * Listing lists and searches · SQL (PLAN §7.4, §8.2). One query builder for GET /listings, POST /listings/nearby,
 * a person's listings and favourites. Only checked values reach here; every value goes in as $n, and the order is
 * picked from SORTS, never from the request. Pages by keyset (no OFFSET): 21 rows are read, the 21st only says
 * that more follow.
 */
const { CARD, CARD_FROM } = require('./repo');

// 48 fills whole rows at 2, 4, 6 and 8 columns (the web grid): no half-empty row before «Цааш үзэх»
const PAGE = 48;

/** sort → ORDER BY, the cursor comparison, and the key the cursor carries. */
const SORTS = {
  new: { order: 'l.bumped_at DESC, l.id DESC', cmp: '(l.bumped_at, l.id) < ($A::timestamptz, $B::bigint)', key: (r) => [r.bumped_at, r.id] },
  price_asc: { order: 'l.price ASC, l.id ASC', cmp: '(l.price, l.id) > ($A::bigint, $B::bigint)', key: (r) => [r.price, r.id] },
  price_desc: { order: 'l.price DESC, l.id DESC', cmp: '(l.price, l.id) < ($A::bigint, $B::bigint)', key: (r) => [r.price, r.id] },
  near: { order: 'distance_m ASC, l.id ASC', cmp: '(ST_Distance(l.point, me.p), l.id) > ($A::float8, $B::bigint)', key: (r) => [r.distance_m, r.id] },
  created: { order: 'l.created_at DESC, l.id DESC', cmp: '(l.created_at, l.id) < ($A::timestamptz, $B::bigint)', key: (r) => [r.created_at, r.id] },
  saved: { order: 'f.created_at DESC, l.id DESC', cmp: '(f.created_at, l.id) < ($A::timestamptz, $B::bigint)', key: (r) => [r.saved_at, r.id] },
};

const WAYS = { swap: 'l.accepts_swap', sale: 'l.accepts_sale', offers: 'l.accepts_offers', free: 'l.is_free' };

/**
 * f: { terms?, categoryId?, region?: { id, level }, ways?, priceMin?, priceMax?, conditions?, attrs?, near?:
 *   { lng, lat, radiusM }, ownerId?, own? (the viewer's own list), savedBy?, statuses?, viewerId?, sort, after?: [a, b] }
 * Returns { rows, more, key(row) }.
 */
const search = async (db, f) => {
  const params = [];
  const p = (value) => { params.push(value); return `$${params.length}`; };
  const where = [];
  const joins = [];
  let me = '';

  const statuses = f.statuses || ['active'];
  where.push(statuses.length === 1 ? `l.status = ${p(statuses[0])}` : `l.status = ANY(${p(statuses)}::text[])`);

  if (f.near) {
    me = `, (SELECT ST_SetSRID(ST_MakePoint(${p(f.near.lng)}::float8, ${p(f.near.lat)}::float8), 4326)::geography AS p) me`;
    if (f.near.radiusM) where.push(`ST_DWithin(l.point, me.p, ${p(f.near.radiusM)}::float8)`);
  }
  if (f.terms?.length) {
    const ors = f.terms.map((t) => { const at = p(t); return `l.search_text ILIKE '%' || ${at} || '%' OR ${at} <% l.search_text`; });
    where.push(`(${ors.join(' OR ')})`);
  }
  if (f.categoryId) {
    const at = p(f.categoryId);
    where.push(`l.category_id IN (SELECT id FROM categories WHERE id = ${at}::int OR parent_id = ${at}::int)`);
  }
  if (f.region) {
    where.push(f.region.level === 1
      ? `l.region_id IN (SELECT id FROM regions WHERE parent_id = ${p(f.region.id)}::int)`
      : `l.region_id = ${p(f.region.id)}::int`);
  }
  if (f.ways?.length) where.push(`(${f.ways.map((w) => WAYS[w]).join(' OR ')})`);
  if (f.dropped) where.push("l.price_dropped_at > now() - INTERVAL '30 days' AND l.price_before > l.price");
  if (f.priceMin !== undefined) where.push(`l.price >= ${p(f.priceMin)}::bigint`);
  if (f.priceMax !== undefined) where.push(`(l.price <= ${p(f.priceMax)}::bigint OR l.is_free)`);
  if (f.conditions?.length) where.push(`l.condition = ANY(${p(f.conditions)}::text[])`);
  if (f.attrs && Object.keys(f.attrs).length) where.push(`l.attrs @> ${p(JSON.stringify(f.attrs))}::jsonb`);
  if (f.ownerId) where.push(`l.user_id = ${p(f.ownerId)}::bigint`);
  if (f.savedBy) joins.push(`JOIN favorites f ON f.listing_id = l.id AND f.user_id = ${p(f.savedBy)}::bigint`);
  // someone else's listings: not of an account the admin closed (PLAN §5-р шат), not across a block
  if (!f.own) where.push(`EXISTS (SELECT 1 FROM users ou WHERE ou.id = l.user_id AND ou.status = 'active')`);
  if (f.viewerId && !f.own) {
    const at = p(f.viewerId);
    where.push(`NOT EXISTS (SELECT 1 FROM blocks b
      WHERE (b.user_id = ${at}::bigint AND b.blocked_id = l.user_id) OR (b.user_id = l.user_id AND b.blocked_id = ${at}::bigint))`);
  }

  const sort = SORTS[f.sort] || SORTS.new;
  const size = f.limit || PAGE;   // a shorter page for the home page's groups
  if (f.sort === 'price_asc' || f.sort === 'price_desc') where.push('l.price IS NOT NULL');
  if (f.after) {
    where.push(sort.cmp.replace('$A', p(f.after[0])).replace('$B', p(f.after[1])));
  }

  const sql = `SELECT ${CARD}${f.near ? ', ST_Distance(l.point, me.p) AS distance_m' : ''}${f.savedBy ? ', f.created_at AS saved_at' : ''}
     ${f.ownerId || f.savedBy ? ', l.created_at' : ''}
     FROM ${CARD_FROM} ${joins.join(' ')}${me}
     WHERE ${where.join('\n       AND ')}
     ORDER BY ${sort.order}
     LIMIT ${size + 1}`;
  const rows = (await db.query(sql, params)).rows;
  return { rows: rows.slice(0, size), more: rows.length > size, key: sort.key, sql, params };
};

/** Counts per way in a set of ids are not needed; only the plain number of active listings (health, load tests). */
const countActive = async (db) => Number((await db.query("SELECT count(*) AS n FROM listings WHERE status = 'active'")).rows[0].n);

module.exports = { search, countActive, SORTS, PAGE };
