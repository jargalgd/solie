/**
 * Notification rules (PLAN §4.6): quiet hours, the daily alert limit, switched-off types, the evening digest;
 * saved places (no coordinates back), and a new want showing the listings already there.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');
const { quietUntil, dayStart } = require('../modules/notifications/service');
const { snapPoint } = require('../core/geo');
const { distanceText } = require('../modules/notifications/render');

const UB = { lat: 47.918, lng: 106.917 };
let t;
let cat;

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  const tree = (await t.get('/categories')).body.data;
  cat = Number(tree.find((r) => r.slug === 'home').children.find((c) => c.slug === 'home-furniture').id);
});
test.after(async () => { await t.stop(); });

const post = async (who, title, extra = {}) => {
  const img = await t.upload(await sharp({ create: { width: 400, height: 400, channels: 3, background: '#39c' } }).png().toBuffer(), who.token, 'a.png');
  const res = await t.post('/listings', { title, categoryId: cat, way: 'free', condition: 'used', place: UB, imageIds: [img.body.data.id], publish: true, ...extra }, { token: who.token });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};

test('quiet hours cross midnight (Ulaanbaatar clock)', () => {
  const prefs = { quiet_from: '22:00:00', quiet_to: '08:00:00' };
  // 23:30 UB = 15:30 UTC → until 08:00 UB next day = 00:00 UTC
  assert.equal(quietUntil(prefs, new Date('2026-12-22T15:30:00Z')).toISOString(), '2026-12-23T00:00:00.000Z');
  // 07:00 UB = 23:00 UTC the day before → until 08:00 UB the same morning
  assert.equal(quietUntil(prefs, new Date('2026-12-22T23:00:00Z')).toISOString(), '2026-12-23T00:00:00.000Z');
  assert.equal(quietUntil(prefs, new Date('2026-12-22T04:00:00Z')), null);   // 12:00 UB
  assert.equal(dayStart(new Date('2026-12-22T17:00:00Z')).toISOString(), '2026-12-22T16:00:00.000Z');
});

test('snapped points and distances people read', () => {
  const s = snapPoint(47.91834, 106.91752);
  assert.ok(Math.abs(s.lat - 47.91834) < 0.0014 && Math.abs(s.lng - 106.91752) < 0.0021);
  assert.deepEqual(snapPoint(47.91834, 106.91752), snapPoint(s.lat, s.lng));
  assert.deepEqual([distanceText(300), distanceText(840), distanceText(2340), distanceText(24400)], ['< 500 м', '800 м', '2.3 км', '24 км']);
});

test('saved places: snapped, district found, the snapped point to its owner only, one default', async () => {
  const me = await t.signIn('places@example.mn');
  const home = await t.post('/me/places', { label: 'Гэр', ...UB, radiusKm: 3 }, { token: me.token });
  assert.equal(home.status, 201);
  assert.equal(home.body.data.region.name, 'Сүхбаатар');
  assert.equal(home.body.data.isDefault, true);
  const work = await t.post('/me/places', { label: 'Ажил', lat: 47.92, lng: 106.88, isDefault: true }, { token: me.token });
  const list = (await t.get('/me/places', { token: me.token })).body.data;
  assert.deepEqual(list.map((p) => [p.label, p.isDefault]), [['Ажил', true], ['Гэр', false]]);
  const mine = list.find((p) => p.label === 'Гэр').point;
  assert.notEqual(mine.lat, UB.lat, 'the owner gets the snapped point back, not the exact one');
  assert.ok(Math.abs(mine.lat - UB.lat) < 0.01 && Math.abs(mine.lng - UB.lng) < 0.01);
  const saved = (await t.pool.query('SELECT ST_Y(point::geometry) AS lat FROM user_places WHERE id = $1', [home.body.data.id])).rows[0];
  assert.notEqual(saved.lat, UB.lat, 'the exact point is not stored');
  const other = await t.signIn('places-other@example.mn');
  assert.equal((await t.get('/me/places', { token: other.token })).body.data.length, 0, 'nobody else sees them');
  assert.equal((await t.call('PATCH', `/me/places/${home.body.data.id}`, { radiusKm: 5 }, { token: other.token })).status, 404);
  assert.equal((await t.del(`/me/places/${work.body.data.id}`, { token: me.token })).status, 200);
  assert.equal((await t.get('/me/places', { token: me.token })).body.data[0].isDefault, true);
  assert.equal((await t.post('/me/places', { label: 'Хол', lat: 10, lng: 10 }, { token: me.token })).status, 400);
});

test('a new want shows the listings already there, without an alert', async () => {
  const seller = await t.signIn('seller@example.mn');
  const buyer = await t.signIn('buyer@example.mn');
  const sofa = await post(seller, 'Буйдан саарал');
  await t.drainJobs();                                 // the listing's own matching is done before the want exists
  const want = await t.post('/wants', { text: 'буйдан' }, { token: buyer.token });
  await t.drainJobs();
  const found = (await t.get(`/wants/${want.body.data.id}/matches`, { token: buyer.token })).body.data;
  assert.deepEqual(found.map((l) => l.id), [sofa.id]);
  assert.equal((await t.get('/notifications', { token: buyer.token })).body.data.length, 0);
  assert.equal((await t.get('/wants', { token: buyer.token })).body.data[0].matches, 1);
  assert.equal((await t.post(`/matches/${found[0].match.id}/dismiss`, {}, { token: buyer.token })).status, 200);
  assert.equal((await t.get(`/wants/${want.body.data.id}/matches`, { token: buyer.token })).body.data.length, 0);
});

test('switched-off type and the daily limit: past it, the evening digest tells', async () => {
  const seller = await t.signIn('seller2@example.mn');
  const buyer = await t.signIn('buyer2@example.mn');
  await t.post('/me/places', { label: 'Гэр', ...UB, radiusKm: 5 }, { token: buyer.token });
  const prefs = await t.call('PUT', '/me/notification-prefs', { dailyLimit: 1 }, { token: buyer.token });
  assert.equal(prefs.body.data.dailyLimit, 1);
  await t.post('/wants', { text: 'сандал' }, { token: buyer.token });
  await t.drainJobs();
  await post(seller, 'Сандал модон');
  await post(seller, 'Сандал төмөр');
  await t.drainJobs();
  const alerts = (await t.get('/notifications', { token: buyer.token })).body.data.filter((n) => n.type === 'match_want');
  assert.equal(alerts.length, 1, 'the second waits past the limit');

  const digest = require('../jobs/nearby_digest');
  assert.equal((await digest()).sent >= 1, true);
  assert.equal((await digest()).sent, 0, 'one digest a day');
  const box = (await t.get('/notifications', { token: buyer.token })).body.data;
  const summary = box.find((n) => n.type === 'nearby_digest');
  assert.ok(summary.data.count >= 2);
  assert.equal(summary.data.wanted, 1);
  assert.match(summary.title, /ойролцоо \d+ шинэ зар/);

  await t.call('PUT', '/me/notification-prefs', { muted: ['match_want'], dailyLimit: 10 }, { token: buyer.token });
  await post(seller, 'Сандал улаан');
  await t.drainJobs();
  const after = (await t.get('/notifications', { token: buyer.token })).body.data.filter((n) => n.type === 'match_want');
  assert.equal(after.length, 1);
  assert.equal((await t.post('/notifications/read', {}, { token: buyer.token })).body.data.marked >= 2, true);
  assert.equal((await t.get('/notifications/unread', { token: buyer.token })).body.data.unread, 0);
});

test('the e-mail beside a notification waits for the morning', async () => {
  const seller = await t.signIn('seller3@example.mn');
  const buyer = await t.signIn('buyer3@example.mn');
  await t.call('PUT', '/me/notification-prefs', { quietFrom: '00:00', quietTo: '23:59' }, { token: buyer.token });
  await t.post('/wants', { text: 'шүүгээ' }, { token: buyer.token });
  await t.drainJobs();
  await post(seller, 'Шүүгээ цагаан');
  await t.drainJobs();
  const job = (await t.pool.query(
    "SELECT status, run_at > now() AS later FROM jobs WHERE type = 'notify' ORDER BY id DESC LIMIT 1",
  )).rows[0];
  assert.deepEqual([job.status, job.later], ['queued', true]);
  await t.pool.query("UPDATE jobs SET run_at = now() WHERE type = 'notify' AND status = 'queued'");
  const before = t.outbox.length;
  await t.drainJobs();
  const mail = t.outbox.slice(before).find((m) => m.to === 'buyer3@example.mn');
  assert.ok(mail);
  assert.match(mail.subject, /Шүүгээ цагаан/);
});
