/**
 * «Түгээмэл хайлт»: a first page that found something counts once a day per searcher (hashed), banned words and
 * lone numbers never; three people make a term popular; GET /search/popular lists them most first.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');
const popular = require('../modules/search/popular');

let t;
const people = [];
const settle = () => new Promise((r) => setTimeout(r, 150));

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  for (let i = 0; i < 4; i += 1) people.push(await t.signIn(`pop${i}@example.mn`));
  const cat = (await t.get('/categories')).body.data[0].children[0];
  for (const title of ['Улаан дугуй', 'Хуучин ном']) {
    const img = await t.upload(await sharp({ create: { width: 300, height: 300, channels: 3, background: '#777' } }).jpeg().toBuffer(), people[0].token);
    const made = await t.post('/listings', { title, categoryId: cat.id, way: 'free', condition: 'used', imageIds: [img.body.data.id], publish: true, place: { lat: 47.918, lng: 106.917 } }, { token: people[0].token });
    assert.equal(made.status, 201, JSON.stringify(made.body));
  }
  await t.pool.query("INSERT INTO banned_words (word, action) VALUES ('дугуйхориг', 'reject') ON CONFLICT DO NOTHING");
});
test.after(async () => { await t.stop(); });

test('counts people, not searches, and lists the most searched first', async () => {
  for (const p of people) await t.get('/listings?q=дугуй', { token: p.token });       // 4 people
  for (let i = 0; i < 5; i += 1) await t.get('/listings?q=ном', { token: people[0].token }); // 1 person, 5 times
  for (const p of people.slice(0, 3)) await t.get('/listings?q=ном', { token: p.token });  // → 3 people
  for (const p of people) await t.get('/listings?q=12345', { token: p.token });       // numbers: never
  for (const p of people) await t.get('/listings?q=байхгүйзүйл', { token: p.token }); // found nothing: never
  await settle();

  const rows = (await t.pool.query('SELECT label, count(*)::int AS n FROM search_hits GROUP BY label ORDER BY n DESC')).rows;
  assert.deepEqual(rows, [{ label: 'дугуй', n: 4 }, { label: 'ном', n: 3 }]);
  const who = (await t.pool.query('SELECT who FROM search_hits LIMIT 1')).rows[0].who;
  assert.equal(who.length, 12, 'a hash, not an id or address');

  popular.clearCache();
  const res = await t.get('/search/popular');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, ['дугуй', 'ном']);
});
