#!/usr/bin/env node
/**
 * Phase 6 measurements (PLAN §2.2) against the local database, on a separate API process:
 *   N-04  --sockets N (default 1000) people connected to the chat socket at once
 *   N-02  while they are connected: --messages M chat messages, time until the other side's socket has them (< 1 s)
 *   N-03  a want, then a matching listing: time until the alert exists (< 1 min; needs `npm run worker` running)
 *
 *   node scripts/load-test.js [--sockets 1000] [--messages 200] [--alerts 3]
 *   node scripts/load-test.js --reset        removes the load people, their chats and sessions
 *
 * Load people have «@load.solie.mn» addresses. The API under test runs with rate limits off, on :4199.
 */
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const sharp = require('sharp');
const { env } = require('../config/env');
const { getPool, closePool } = require('../config/db');
const { startSession } = require('../modules/auth/service');
const usersRepo = require('../modules/users/repo');

const DOMAIN = 'load.solie.mn';
const PORT = 4199;
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? Number(args[i + 1]) : fallback; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : NaN; };
const ms = (n) => `${Math.round(n)} ms`;

const call = async (method, url, body, token) => {
  const res = await fetch(BASE + url, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

/** A signed-in session for a user row (straight in the database: no mail, no code limits). */
const tokenFor = async (db, id) => (await startSession(db, await usersRepo.findById(db, id), { clientType: 'ios', ip: '127.0.0.1', userAgent: 'solie-load' })).accessToken;

const loadPeople = async (db, count) => {
  await db.query(
    `INSERT INTO users (email, display_name, verified_at)
     SELECT 'load-' || n || '@${DOMAIN}', 'Ачаалал ' || n, now() FROM generate_series(1, $1) n
     ON CONFLICT DO NOTHING`, [count],
  );
  return (await db.query(`SELECT id FROM users WHERE email LIKE '%@${DOMAIN}' AND status = 'active' ORDER BY id LIMIT $1`, [count])).rows.map((r) => String(r.id));
};

const reset = async (db) => {
  const ids = `SELECT id FROM users WHERE email LIKE '%@${DOMAIN}'`;
  await db.query(`DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE buyer_id IN (${ids}) OR owner_id IN (${ids}))`);
  await db.query(`DELETE FROM conversations WHERE buyer_id IN (${ids}) OR owner_id IN (${ids})`);
  await db.query(`DELETE FROM notifications WHERE user_id IN (${ids})`);
  await db.query(`DELETE FROM matches WHERE user_id IN (${ids})`);
  await db.query(`DELETE FROM wants WHERE user_id IN (${ids})`);
  await db.query(`DELETE FROM listing_images WHERE user_id IN (${ids})`);
  await db.query(`DELETE FROM listings WHERE user_id IN (${ids})`);
  await db.query("DELETE FROM sessions WHERE user_agent = 'solie-load'");
  const gone = await db.query(`DELETE FROM users WHERE email LIKE '%@${DOMAIN}'`);
  console.log(`load data removed (${gone.rowCount} people)`);
};

const startApi = async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env: { ...process.env, API_PORT: String(PORT), RATE_LIMIT_DISABLED: 'true', DB_POOL_MAX: '20', INLINE_WORKER: 'false' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 60; i += 1) {
    await sleep(250);
    if ((await fetch(`${BASE}/health`).then((r) => r.status).catch(() => 0)) === 200) return child;
  }
  child.kill();
  throw new Error('the API under test did not start');
};

/** Opens one socket for `token`; resolves after «hello». Events go to `onEvent`. */
const connect = async (token, onEvent) => {
  const { ticket } = (await call('POST', '/ws-ticket', {}, token)).body.data;
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/v1/ws?ticket=${ticket}`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no hello')), 10000);
    ws.on('message', (raw) => {
      const event = JSON.parse(String(raw));
      if (event.type === 'hello') { clearTimeout(timer); resolve(ws); } else onEvent(event);
    });
    ws.on('error', reject);
  });
};

const sockets = async (db, people, tokens) => {
  const started = Date.now();
  const open = [];
  let failed = 0;
  for (let i = 0; i < people.length; i += 50) {   // 50 at a time, like people arriving
    const batch = await Promise.allSettled(people.slice(i, i + 50).map((id) => connect(tokens.get(id), () => {})));
    for (const r of batch) if (r.status === 'fulfilled') open.push(r.value); else failed += 1;
  }
  console.log(`N-04  ${open.length}/${people.length} connected in ${((Date.now() - started) / 1000).toFixed(1)} s, ${failed} failed → ${open.length >= 1000 ? 'PASS' : open.length === people.length ? 'all connected (fewer than 1000 asked)' : 'FAIL'}`);
  return open;
};

const chat = async (db, people, tokens, count) => {
  // receivers: owners of active listings (they need a listing to be written about)
  const owners = (await db.query(
    `SELECT DISTINCT ON (l.user_id) l.id, l.user_id FROM listings l JOIN users u ON u.id = l.user_id
     WHERE l.status = 'active' AND u.status = 'active' AND u.email NOT LIKE '%@${DOMAIN}' LIMIT 20`,
  )).rows;
  if (owners.length === 0) { console.log('N-02  skipped: no active listings'); return; }
  const waiting = new Map();          // clientId → sent at
  const times = [];
  const sockets2 = [];
  for (const o of owners) {
    const token = await tokenFor(db, o.user_id);
    sockets2.push(await connect(token, (e) => {
      if (e.type !== 'message' || !e.message?.clientId) return;
      const sent = waiting.get(e.message.clientId);
      if (sent) { times.push(performance.now() - sent); waiting.delete(e.message.clientId); }
    }));
  }
  const convs = [];
  for (let i = 0; i < owners.length; i += 1) {
    const buyer = people[i];
    const conv = await call('POST', `/listings/${owners[i].id}/conversation`, {}, tokens.get(buyer));
    if (conv.status < 300) convs.push({ id: conv.body.data.id, token: tokens.get(buyer) });
  }
  for (let i = 0; i < count; i += 1) {
    const c = convs[i % convs.length];
    const clientId = crypto.randomUUID();
    waiting.set(clientId, performance.now());
    await call('POST', `/conversations/${c.id}/messages`, { clientId, body: `ачааллын мессеж ${i}` }, c.token);
    await sleep(20);
  }
  await sleep(2000);
  for (const ws of sockets2) ws.close();
  const p95 = pct(times, 95);
  console.log(`N-02  ${times.length}/${count} delivered · p50 ${ms(pct(times, 50))} · p95 ${ms(p95)} · max ${ms(Math.max(...times))} → ${p95 < 1000 && times.length === count ? 'PASS' : 'FAIL'}`);
};

const alerts = async (db, people, tokens, count) => {
  const [wanter, poster] = [people[people.length - 1], people[people.length - 2]];
  const cats = (await call('GET', '/categories')).body.data;
  const categoryId = Number(cats.flatMap((c) => c.children).find((c) => c.slug === 'home-furniture').id);
  const delays = [];
  for (let i = 0; i < count; i += 1) {
    const word = `ачааллынширээ${crypto.randomBytes(3).toString('hex')}`;
    await call('POST', '/wants', { text: word }, tokens.get(wanter));
    const form = new FormData();
    form.append('file', new Blob([await sharp({ create: { width: 300, height: 300, channels: 3, background: '#777' } }).jpeg().toBuffer()]), 'x.jpg');
    const img = await (await fetch(`${BASE}/images`, { method: 'POST', headers: { Authorization: `Bearer ${tokens.get(poster)}` }, body: form })).json();
    const posted = Date.now();
    const listing = await call('POST', '/listings', {
      title: `Ширээ ${word}`, categoryId, condition: 'used', way: 'free', place: { lat: 47.918, lng: 106.917 }, imageIds: [img.data.id], publish: true,
    }, tokens.get(poster));
    if (listing.status !== 201) { console.log('N-03  listing refused', JSON.stringify(listing.body)); return; }
    let at = null;
    for (let s = 0; s < 120 && !at; s += 1) {
      await sleep(1000);
      at = (await db.query(
        "SELECT created_at FROM notifications WHERE user_id = $1 AND type IN ('match_want','match_mutual') AND data->>'listingId' = $2",
        [wanter, String(listing.body.data.id)],
      )).rows[0]?.created_at;
    }
    delays.push(at ? new Date(at) - posted : Infinity);
  }
  const worst = Math.max(...delays);
  console.log(`N-03  ${delays.filter(Number.isFinite).length}/${count} alerts · ${delays.map((d) => (Number.isFinite(d) ? `${(d / 1000).toFixed(1)} s` : 'none')).join(', ')} → ${worst < 60000 ? 'PASS' : 'FAIL (is the worker running?)'}`);
};

const run = async () => {
  if (env().isProduction) throw new Error('load tests are for local databases only');
  const db = getPool();
  if (args.includes('--reset')) return reset(db);
  const count = arg('sockets', 1000);
  const people = await loadPeople(db, Math.max(count, 3));
  const tokens = new Map();
  for (const id of people) tokens.set(id, await tokenFor(db, id));
  const child = await startApi();
  try {
    const open = await sockets(db, people.slice(0, count), tokens);
    await chat(db, people, tokens, arg('messages', 200));
    for (const ws of open) ws.close();
    await alerts(db, people, tokens, arg('alerts', 3));
  } finally {
    child.kill();
  }
};

run().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => closePool());
