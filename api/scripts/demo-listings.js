#!/usr/bin/env node
/**
 * Demo data for local work and the N-01 load check (PLAN §2.2, §13 phase 2): people and listings spread over the
 * districts and sums, most of them in Ulaanbaatar. Everything made here belongs to users with an
 * «@demo.solie.mn» address, so it can be taken out again with --reset.
 *
 *   node scripts/demo-listings.js --count 100000 [--users 2000] [--photos 300]
 *   node scripts/demo-listings.js --reset
 *
 * --photos N: the N newest listings get a picture from Pixabay (PIXABAY_API_KEY in .env), searched with the
 * category's English words, downloaded once and drawn again like any upload (WebP, no EXIF). Pixabay's licence
 * allows this; the pictures are for local work, not for the live site.
 * Never run against the live database: it refuses when NODE_ENV=production.
 */
const { env } = require('../config/env');
const { getPool, closePool } = require('../config/db');
const { fold } = require('../modules/search/normalize');
const { saveListingImage } = require('../modules/images/process');
const { snapPoint } = require('../core/geo');

const DOMAIN = 'demo.solie.mn';
const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};

/** Titles per root category (Mongolian) and Pixabay words (English). */
const KINDS = {
  phones: { titles: ['iPhone 13 128GB', 'Samsung Galaxy A54', 'Xiaomi Redmi Note 12', 'Гар утасны цэнэглэгч', 'iPad 9 таблет', 'Ухаалаг цаг'], photo: 'smartphone' },
  computers: { titles: ['Зөөврийн компьютер Lenovo', 'MacBook Air M1', 'PlayStation 5', 'Монитор 27 инч', 'Гар, хулгана', 'Принтер HP'], photo: 'laptop' },
  electronics: { titles: ['Зурагт 43 инч', 'Хөргөгч LG', 'Угаалгын машин', 'Тоос сорогч', 'Богино долгионы зуух', 'Фото аппарат Canon'], photo: 'television' },
  home: { titles: ['Буйдан саарал', 'Ширээ модон', 'Сандал 4 ширхэг', 'Шүүгээ цагаан', 'Гэрэл, чийдэн', 'Аяга таваг'], photo: 'sofa' },
  kids: { titles: ['Хүүхдийн дугуй 16 инч', 'Хүүхдийн тэрэг', 'Тоглоом лего', 'Хүүхдийн хувцас 3 нас', 'Хүүхдийн ор', 'Машин суудал'], photo: 'toys' },
  fashion: { titles: ['Өвлийн гутал 42', 'Эмэгтэй куртка', 'Эрэгтэй цамц', 'Цүнх арьсан', 'Дээл', 'Гоёлын даашинз'], photo: 'jacket' },
  hobby: { titles: ['Цанын хэрэгсэл', 'Гитар акустик', 'Ном 10 ширхэг', 'Майхан 4 хүний', 'Гантель 10кг', 'Уран зургийн будаг'], photo: 'guitar' },
  collectibles: { titles: ['Хуучин зоос', 'Марк цуглуулга', 'Пянз', 'Эртний ваар'], photo: 'coins' },
  tools: { titles: ['Өрөм Bosch', 'Багажны иж бүрдэл', 'Шат төмөр', 'Хийн түлхүүр', 'Тоосго'], photo: 'tools' },
  beauty: { titles: ['Үнэртэн', 'Нүүрний тос', 'Үс хатаагч'], photo: 'perfume' },
  vehicles: { titles: ['Унадаг дугуй', 'Машины дугуй 4ш', 'Мотоцикл', 'Машины суудлын бүрээс'], photo: 'bicycle' },
  other: { titles: ['Бусад зүйлс', 'Хайрцаг', 'Сав'], photo: 'box' },
};
const WAYS = [
  // [weight, is_free, swap, sale, offers, priced]
  [30, false, true, false, false, false],
  [25, false, true, true, false, true],
  [20, false, false, true, false, true],
  [10, false, false, true, true, false],
  [15, true, false, false, false, false],
];
const CONDITIONS = ['new', 'like_new', 'used', 'used', 'used', 'repair'];

let seed = 42;
// mulberry32: 32-bit integer steps (a float LCG loses precision past 2^53 and repeats every few hundred rows)
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const weighted = (list) => {
  const total = list.reduce((s, w) => s + w[0], 0);
  let r = rand() * total;
  for (const item of list) { r -= item[0]; if (r <= 0) return item; }
  return list[list.length - 1];
};

const reset = async (pool) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const users = `SELECT id FROM users WHERE email LIKE '%@${DOMAIN}'`;
    for (const sql of [
      `DELETE FROM matches WHERE listing_id IN (SELECT id FROM listings WHERE user_id IN (${users}))`,
      `DELETE FROM listing_images WHERE user_id IN (${users})`,
      `DELETE FROM listings WHERE user_id IN (${users})`,
      `DELETE FROM users WHERE id IN (${users})`,
    ]) await client.query(sql);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  console.log('demo data removed (picture files stay under files/public/listings until files_cleanup or by hand)');
};

const pixabay = async (query, key) => {
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&image_type=photo&safesearch=true&per_page=30`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`pixabay ${res.status}`);
  return ((await res.json()).hits || []).map((h) => h.webformatURL).filter((u) => /^https:\/\/pixabay\.com\/get\//.test(u) || /^https:\/\/cdn\.pixabay\.com\//.test(u));
};

const addPhotos = async (pool, count) => {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) { console.log('PIXABAY_API_KEY is empty: no pictures'); return; }
  const rows = (await pool.query(
    `SELECT l.id, l.user_id, p.slug AS root FROM listings l
     JOIN categories c ON c.id = l.category_id JOIN categories p ON p.id = c.parent_id
     WHERE l.user_id IN (SELECT id FROM users WHERE email LIKE '%@${DOMAIN}')
       AND NOT EXISTS (SELECT 1 FROM listing_images i WHERE i.listing_id = l.id)
     ORDER BY l.bumped_at DESC, l.id DESC LIMIT $1`, // the newest: what the home page shows first
    [count],
  )).rows;
  const urls = {};
  let done = 0;
  for (const row of rows) {
    const kind = KINDS[row.root] || KINDS.other;
    urls[row.root] ||= await pixabay(kind.photo, key).catch((e) => { console.log(e.message); return []; });
    const url = urls[row.root][done % Math.max(urls[row.root].length, 1)];
    if (!url) continue;
    const res = await fetch(url);
    if (!res.ok) continue;
    const saved = await saveListingImage(Buffer.from(await res.arrayBuffer()), env().filesDir).catch(() => null);
    if (!saved) continue;
    await pool.query(
      'INSERT INTO listing_images (listing_id, user_id, file, width, height) VALUES ($1, $2, $3, $4, $5)',
      [row.id, row.user_id, saved.name, saved.width, saved.height],
    );
    done += 1;
    if (done % 50 === 0) console.log(`pictures ${done}/${rows.length}`);
  }
  console.log(`pictures: ${done}`);
};

const run = async () => {
  if (env().isProduction) throw new Error('demo data is for local databases only');
  const pool = getPool();
  if (process.argv.includes('--reset')) return reset(pool);
  const count = Number(arg('count', 1000));
  const userCount = Number(arg('users', Math.max(20, Math.round(count / 50))));
  const photos = Number(arg('photos', 0));

  const categories = (await pool.query(
    `SELECT c.id, p.slug AS root FROM categories c JOIN categories p ON p.id = c.parent_id
     WHERE c.is_active AND p.is_active AND p.slug = ANY($1::text[])`,
    [Object.keys(KINDS)],
  )).rows;
  const regions = (await pool.query(
    `SELECT r.id, ST_Y(r.center::geometry) AS lat, ST_X(r.center::geometry) AS lng, p.kind = 'capital' AS ub
     FROM regions r JOIN regions p ON p.id = r.parent_id WHERE r.level = 2 AND r.center IS NOT NULL`,
  )).rows;
  const ub = regions.filter((r) => r.ub);
  const rest = regions.filter((r) => !r.ub);

  const startUser = Number((await pool.query(`SELECT count(*) AS n FROM users WHERE email LIKE '%@${DOMAIN}'`)).rows[0].n);
  const emails = Array.from({ length: userCount }, (_, i) => `user${startUser + i + 1}@${DOMAIN}`);
  const names = emails.map((_, i) => `Туршилт ${startUser + i + 1}`);
  const userIds = (await pool.query(
    `INSERT INTO users (email, display_name, verified_at) SELECT * , now() FROM unnest($1::text[], $2::text[])
     RETURNING id`,
    [emails, names],
  )).rows.map((r) => r.id);

  const BATCH = 5000;
  const searchCache = new Map();
  for (let from = 0; from < count; from += BATCH) {
    const n = Math.min(BATCH, count - from);
    const cols = { user: [], cat: [], title: [], search: [], cond: [], free: [], swap: [], sale: [], offers: [], price: [], region: [], lat: [], lng: [], ago: [] };
    for (let i = 0; i < n; i += 1) {
      const category = pick(categories);
      const kind = KINDS[category.root];
      const title = pick(kind.titles);
      if (!searchCache.has(title)) searchCache.set(title, fold(title));
      const region = rand() < 0.7 ? pick(ub) : pick(rest);
      // within ~4 km of the district centre (UB districts are small; sums share their centre's town)
      const p = snapPoint(region.lat + (rand() - 0.5) * 0.07, region.lng + (rand() - 0.5) * 0.1);
      const [, free, swap, sale, offers, priced] = weighted(WAYS);
      cols.user.push(pick(userIds));
      cols.cat.push(category.id);
      cols.title.push(title);
      cols.search.push(searchCache.get(title));
      cols.cond.push(pick(CONDITIONS));
      cols.free.push(free); cols.swap.push(swap); cols.sale.push(sale); cols.offers.push(offers);
      cols.price.push(priced ? Math.round((5 + rand() * 995) * 1000) : null);
      cols.region.push(region.id);
      cols.lat.push(p.lat); cols.lng.push(p.lng);
      cols.ago.push(Math.round(rand() * 60 * 24 * 60));         // up to 60 days old, in minutes
    }
    await pool.query(
      `INSERT INTO listings (user_id, category_id, title, search_text, condition, is_free, accepts_swap, accepts_sale,
         accepts_offers, price, region_id, point, status, published_at, bumped_at, created_at)
       SELECT u, c, t, s, co, f, sw, sa, o, pr, r, ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography, 'active',
              now() - make_interval(mins => a), now() - make_interval(mins => a), now() - make_interval(mins => a)
       FROM unnest($1::bigint[], $2::int[], $3::text[], $4::text[], $5::text[], $6::bool[], $7::bool[], $8::bool[],
                   $9::bool[], $10::bigint[], $11::int[], $12::float8[], $13::float8[], $14::int[])
            AS x(u, c, t, s, co, f, sw, sa, o, pr, r, la, lo, a)`,
      [cols.user, cols.cat, cols.title, cols.search, cols.cond, cols.free, cols.swap, cols.sale, cols.offers,
        cols.price, cols.region, cols.lat, cols.lng, cols.ago],
    );
    console.log(`listings ${from + n}/${count}`);
  }
  await pool.query('ANALYZE listings');
  if (photos) await addPhotos(pool, photos);
  console.log(`demo: ${userIds.length} people, ${count} listings`);
  return undefined;
};

run()
  .catch((error) => { console.error(`demo failed: ${error.message}`); process.exitCode = 1; })
  .finally(() => closePool());
