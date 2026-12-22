/**
 * Core pieces against the real schema: migrations, the job queue (retry, failed, scheduled), the clock, and the
 * constraints the database enforces by itself (PLAN §4.2 listings_way_ck …).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi } = require('./helpers/server');
const { nextUbTime, ubDate } = require('../core/clock');
const { isOlder } = require('../middleware/clientVersion');
const { normalizePhone, normalizeEmail } = require('../modules/auth/contact');
const logger = require('../core/logger');

let t;
test.before(async () => { t = await startTestApi(); });
test.after(async () => { await t.stop(); });

test('migrations: a second run applies nothing', async () => {
  const { runMigrations } = require('../core/migrations');
  const client = await t.pool.connect();
  try {
    const result = await runMigrations(client);
    assert.deepEqual(result.applied, []);
  } finally { client.release(); }
});

test('jobs: retry after 1, 5, 25 … minutes, then failed', async () => {
  const { enqueue } = require('../core/jobs');
  const { runJobs } = require('../core/worker');
  const { id } = await enqueue(t.pool, { type: 'always_fails', maxAttempts: 2 });
  const handlers = { always_fails: async () => { throw new Error('nope'); } };

  await runJobs(t.pool, { handlers });
  let row = (await t.pool.query('SELECT status, attempts, run_at > now() + INTERVAL \'50 seconds\' AS later, last_error FROM jobs WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { status: 'queued', attempts: 1, later: true, last_error: 'nope' });

  await t.pool.query('UPDATE jobs SET run_at = now() WHERE id = $1', [id]);
  await runJobs(t.pool, { handlers });
  row = (await t.pool.query('SELECT status, attempts FROM jobs WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { status: 'failed', attempts: 2 });
});

test('jobs: a unique key is queued once while open, and a stuck running job is taken again', async () => {
  const { enqueue } = require('../core/jobs');
  const { runJobs } = require('../core/worker');
  const a = await enqueue(t.pool, { type: 'noop', uniqueKey: 'noop:1', runAt: new Date(Date.now() + 3600e3) });
  const b = await enqueue(t.pool, { type: 'noop', uniqueKey: 'noop:1' });
  assert.ok(a.id);
  assert.equal(b.id, null);

  await t.pool.query("UPDATE jobs SET status = 'running', locked_at = now() - INTERVAL '11 minutes', run_at = now() WHERE id = $1", [a.id]);
  let ran = 0;
  await runJobs(t.pool, { handlers: { noop: async () => { ran += 1; } } });
  assert.equal(ran, 1);
  assert.equal((await t.pool.query('SELECT status FROM jobs WHERE id = $1', [a.id])).rows[0].status, 'done');
  // done: the same key may be queued again
  assert.ok((await enqueue(t.pool, { type: 'noop', uniqueKey: 'noop:1' })).id);
});

test('scheduled jobs: next 04:00 in Ulaanbaatar, queued once', async () => {
  const { queueScheduled } = require('../core/worker');
  // 2026-12-22 03:00 UB = 2026-12-21 19:00 UTC → 04:00 UB the same day = 20:00 UTC
  assert.equal(nextUbTime(4, 0, new Date('2026-12-21T19:00:00Z')).toISOString(), '2026-12-21T20:00:00.000Z');
  // 05:00 UB → tomorrow 04:00 UB
  assert.equal(nextUbTime(4, 0, new Date('2026-12-21T21:00:00Z')).toISOString(), '2026-12-22T20:00:00.000Z');
  assert.equal(ubDate(new Date('2026-12-21T17:00:00Z')), '2026-12-22');
  await queueScheduled(t.pool);
  await queueScheduled(t.pool);
  const n = (await t.pool.query("SELECT count(*)::int AS n FROM jobs WHERE type = 'rows_cleanup'")).rows[0].n;
  assert.equal(n, 1);
});

test('rows_cleanup removes old codes and closed sessions', async () => {
  const cleanup = require('../jobs/rows_cleanup');
  await t.pool.query(`INSERT INTO otps (target, channel, code_hash, expires_at) VALUES ('old@x.mn', 'email', 'h', now() - INTERVAL '2 days')`);
  const counts = await cleanup({}, { client: t.pool });
  assert.ok(counts.otps >= 1);
});

test('the database refuses listings whose way does not add up', async () => {
  // one client throughout: pool.query drops its connection after an error, and PGlite's socket server resets the
  // next one (a test-harness quirk; a real PostgreSQL does not do this)
  const db = await t.pool.connect();
  const user = (await db.query("INSERT INTO users (email) VALUES ('seller@x.mn') RETURNING id")).rows[0].id;
  const cat = (await db.query("INSERT INTO categories (slug, name) VALUES ('misc', 'Бусад') RETURNING id")).rows[0].id;
  const aimag = (await db.query("INSERT INTO regions (level, kind, name) VALUES (1, 'capital', 'Улаанбаатар') RETURNING id")).rows[0].id;
  const district = (await db.query("INSERT INTO regions (parent_id, level, kind, name) VALUES ($1, 2, 'district', 'Сүхбаатар') RETURNING id", [aimag])).rows[0].id;
  const insert = (way) => db.query(
    `INSERT INTO listings (user_id, category_id, title, region_id, point, is_free, accepts_swap, accepts_sale, accepts_offers, price)
     VALUES ($1, $2, 'Дугуй', $3, ST_MakePoint(106.9, 47.9)::geography, $4, $5, $6, $7, $8)`,
    [user, cat, district, way.free, way.swap, way.sale, way.offers, way.price],
  );
  // allowed (PLAN §4.2)
  await insert({ free: false, swap: true, sale: false, offers: false, price: null });
  await insert({ free: false, swap: false, sale: true, offers: false, price: 50000 });
  await insert({ free: false, swap: false, sale: true, offers: true, price: null });
  await insert({ free: true, swap: false, sale: false, offers: false, price: null });
  // refused
  await assert.rejects(insert({ free: true, swap: true, sale: false, offers: false, price: null }), /listings_way_ck/);
  await assert.rejects(insert({ free: false, swap: false, sale: true, offers: false, price: null }), /listings_price_ck/);
  await assert.rejects(insert({ free: false, swap: true, sale: false, offers: true, price: null }), /listings_offers_ck/);
  await assert.rejects(insert({ free: false, swap: false, sale: false, offers: false, price: null }), /listings_way_ck/);
  db.release();
});

test('small helpers', () => {
  assert.equal(normalizePhone('9911-2233'), '+97699112233');
  assert.equal(normalizePhone('+976 8811 2233'), '+97688112233');
  assert.equal(normalizePhone('0911 2233'), null);
  assert.equal(normalizeEmail(' Bat@Example.MN '), 'bat@example.mn');
  assert.equal(normalizeEmail('bat@'), null);
  assert.equal(isOlder('1.2.0', '1.10.0'), true);
  assert.equal(isOlder('2.0.0', '1.10.0'), false);
  assert.deepEqual(logger.clean({ phone: '+976', userId: '5', nested: { token: 'x', lat: 47 } }), { phone: '[hidden]', userId: '5', nested: { token: '[hidden]', lat: '[hidden]' } });
});
