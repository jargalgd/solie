/** «Хямдарсан»: lowering the price keeps the higher one, raising it back ends it; dropped=1 and limit on GET /listings. */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');

let t;
let a;
let catId;
const made = async (title, price) => {
  const img = await t.upload(await sharp({ create: { width: 300, height: 300, channels: 3, background: '#468' } }).jpeg().toBuffer(), a.token);
  const res = await t.post('/listings', { title, categoryId: catId, way: 'sale', price, condition: 'used', imageIds: [img.body.data.id], publish: true, place: { lat: 47.918, lng: 106.917 } }, { token: a.token });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};
const card = async (id, extra = '') => (await t.get(`/listings?category=${catId}${extra}`)).body.data.find((c) => c.id === id);

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  a = await t.signIn('drop@example.mn');
  catId = (await t.get('/categories')).body.data[0].children[0].id;
});
test.after(async () => { await t.stop(); });

test('a lower price shows the old one; raising it back ends it', async () => {
  const chair = await made('Сандал', 50000);
  await made('Ширээ', 80000);
  assert.equal((await card(chair.id)).priceBefore, null);

  await t.patch(`/listings/${chair.id}`, { price: 40000 }, { token: a.token });
  assert.equal((await card(chair.id)).priceBefore, 50000);
  await t.patch(`/listings/${chair.id}`, { price: 35000 }, { token: a.token });
  assert.equal((await card(chair.id)).priceBefore, 50000, 'the first higher price stays through more drops');

  const dropped = (await t.get(`/listings?category=${catId}&dropped=1`)).body.data;
  assert.deepEqual(dropped.map((c) => c.title), ['Сандал']);
  assert.equal((await t.get(`/listings?category=${catId}&limit=1`)).body.data.length, 1);
  assert.equal((await t.get('/listings?limit=99')).status, 400);

  await t.patch(`/listings/${chair.id}`, { price: 50000 }, { token: a.token });
  assert.equal((await card(chair.id)).priceBefore, null);
  assert.equal((await t.get(`/listings?category=${catId}&dropped=1`)).body.data.length, 0);
});
