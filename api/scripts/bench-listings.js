#!/usr/bin/env node
/**
 * N-01 check (PLAN §2.2): list answers, 95% under 300 ms, with 100 000 active listings. Starts the API in this
 * process (rate limits off), sends a mix of list and «from me» requests through HTTP, and prints p50 / p95 / max
 * per kind and over all, then EXPLAIN ANALYZE of the main queries. Exit code 1 when p95 is 300 ms or more.
 *
 *   node scripts/demo-listings.js --count 100000      (first)
 *   node scripts/bench-listings.js [--rounds 40]
 */
process.env.RATE_LIMIT_DISABLED = 'true';
const http = require('http');
const { env } = require('../config/env');
const { getPool, closePool } = require('../config/db');
const { setQuiet } = require('../core/logger');
const searchRepo = require('../modules/listings/searchRepo');

const LIMIT_MS = 300;
const rounds = Number(process.argv[process.argv.indexOf('--rounds') + 1]) || 40;

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

const run = async () => {
  if (env().isProduction) throw new Error('not on the live server');
  setQuiet(true);
  const pool = getPool();
  const active = await searchRepo.countActive(pool);
  const cats = (await pool.query('SELECT id, parent_id FROM categories WHERE is_active ORDER BY random() LIMIT 12')).rows;
  const ub = (await pool.query("SELECT id FROM regions WHERE kind = 'capital'")).rows[0].id;
  const districts = (await pool.query('SELECT id FROM regions WHERE parent_id = $1', [ub])).rows.map((r) => r.id);

  const server = http.createServer(require('../app').createApp());
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  const pickCat = (i) => cats[i % cats.length].id;
  const jitter = (i) => ((i * 7919) % 100) / 1000;
  const kinds = {
    'feed (new)': (i) => ['GET', i % 2 ? '/listings' : '/listings?way=free'],
    category: (i) => ['GET', `/listings?category=${pickCat(i)}`],
    'category + price sort': (i) => ['GET', `/listings?category=${pickCat(i)}&sort=price_asc&price_max=500000`],
    region: (i) => ['GET', `/listings?region=${districts[i % districts.length]}`],
    'aimag / capital': () => ['GET', `/listings?region=${ub}`],
    'search q': (i) => ['GET', `/listings?q=${encodeURIComponent(['дугуй', 'iphone', 'буйдан', 'gutal', 'ширээ', 'guitar'][i % 6])}`],
    'nearby 3 km': (i) => ['POST', '/listings/nearby', { lat: 47.918 + jitter(i), lng: 106.917 - jitter(i), radiusKm: 3 }],
    'nearby 10 km + category': (i) => ['POST', '/listings/nearby', { lat: 47.92, lng: 106.9 + jitter(i), radiusKm: 10, category: String(pickCat(i)) }],
    'nearby all, newest': (i) => ['POST', '/listings/nearby', { lat: 47.91 + jitter(i), lng: 106.92, sort: 'new' }],
    'next page': () => ['NEXT'],
  };

  let lastNext = null;
  const one = async ([method, path, body]) => {
    if (method === 'NEXT') {
      if (!lastNext) return null;
      [method, path] = ['GET', `/listings?cursor=${lastNext}`];
    }
    const started = process.hrtime.bigint();
    const res = await fetch(`${base}${path}`, {
      method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (res.status !== 200) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json).slice(0, 200)}`);
    if (path === '/listings') lastNext = json.next;
    return ms;
  };

  for (const make of Object.values(kinds)) await one(make(0));   // warm up
  const times = {};
  const all = [];
  for (let i = 1; i <= rounds; i += 1) {
    for (const [name, make] of Object.entries(kinds)) {
      const ms = await one(make(i));
      if (ms === null) continue;
      (times[name] ||= []).push(ms);
      all.push(ms);
    }
  }

  console.log(`active listings: ${active.toLocaleString('en')}, requests: ${all.length}\n`);
  console.log('kind'.padEnd(26), 'p50'.padStart(7), 'p95'.padStart(7), 'max'.padStart(7));
  for (const [name, list] of Object.entries(times)) {
    const s = [...list].sort((a, b) => a - b);
    console.log(name.padEnd(26), pct(s, 50).toFixed(1).padStart(7), pct(s, 95).toFixed(1).padStart(7), s[s.length - 1].toFixed(1).padStart(7));
  }
  const sorted = [...all].sort((a, b) => a - b);
  const p95 = pct(sorted, 95);
  console.log('ALL'.padEnd(26), pct(sorted, 50).toFixed(1).padStart(7), p95.toFixed(1).padStart(7), sorted[sorted.length - 1].toFixed(1).padStart(7));
  console.log(`\nN-01: p95 ${p95.toFixed(1)} ms ${p95 < LIMIT_MS ? '<' : '≥'} ${LIMIT_MS} ms → ${p95 < LIMIT_MS ? 'PASS' : 'FAIL'}`);

  // the plans of the main queries
  const plans = {
    'feed (new)': { sort: 'new' },
    'nearby 3 km': { sort: 'near', near: { lat: 47.918, lng: 106.917, radiusM: 3000 } },
    'search q': { sort: 'new', terms: ['dugui'] },
  };
  for (const [name, f] of Object.entries(plans)) {
    let captured;
    await searchRepo.search({ query: async (sql, params) => { captured = { sql, params }; return { rows: [] }; } }, f);
    const plan = (await pool.query(`EXPLAIN (ANALYZE, BUFFERS) ${captured.sql}`, captured.params)).rows.map((r) => r['QUERY PLAN']);
    const exec = plan.find((l) => l.startsWith('Execution Time'));
    const scans = plan.filter((l) => /Index|Seq Scan|Bitmap/.test(l)).map((l) => l.trim().replace(/\s+\(cost.*$/, '')).slice(0, 3);
    console.log(`\n${name}: ${exec}\n  ${scans.join('\n  ')}`);
  }

  await new Promise((resolve) => { server.close(resolve); });
  if (p95 >= LIMIT_MS) process.exitCode = 1;
};

run()
  .catch((error) => { console.error(`bench failed: ${error.message}`); process.exitCode = 1; })
  .finally(() => closePool());
