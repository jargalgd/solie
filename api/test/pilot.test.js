/**
 * Phase 6 pilot (PLAN §13): listings only in the pilot area (and categories, free ones excepted); the limit is
 * in the config, and GET /config tells the screens.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');
const { env } = require('../config/env');

const UB = { lat: 47.918, lng: 106.917 };          // Сүхбаатар, Улаанбаатар
const DARKHAN = { lat: 49.4867, lng: 105.9228 };   // Дархан-Уул

let t;
let a;
const cat = {};

const post = async (body) => {
  const img = await t.upload(await sharp({ create: { width: 300, height: 300, channels: 3, background: '#555' } }).jpeg().toBuffer(), a.token);
  return t.post('/listings', { condition: 'used', imageIds: [img.body.data.id], publish: true, ...body }, { token: a.token });
};

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  a = await t.signIn('pilot@example.mn');
  for (const root of (await t.get('/categories')).body.data) for (const c of root.children) cat[c.slug] = Number(c.id);
});
test.after(async () => {
  process.env.PILOT_REGION_CODES = '';
  process.env.PILOT_CATEGORY_SLUGS = '';
  env({ reload: true });
  await t.stop();
});

test('no limit when the config is empty', async () => {
  assert.equal((await t.get('/config')).body.data.pilot, null);
  const far = await post({ title: 'Ширээ', categoryId: cat['home-furniture'], way: 'swap', place: DARKHAN });
  assert.equal(far.status, 201, JSON.stringify(far.body));
});

test('the pilot area and categories: outside is refused, free goes anywhere in the area', async () => {
  process.env.PILOT_REGION_CODES = 'MNG.001';
  process.env.PILOT_CATEGORY_SLUGS = 'kids';
  env({ reload: true });

  const config = (await t.get('/config')).body.data.pilot;
  assert.deepEqual(config.regions.map((r) => r.name), ['Улаанбаатар']);
  assert.deepEqual(config.categories.map((c) => c.slug), ['kids']);

  const outside = await post({ title: 'Хүүхдийн тэрэг', categoryId: cat['kids-stroller'], way: 'swap', place: DARKHAN });
  assert.equal(outside.status, 422);
  assert.equal(outside.body.error.code, 'PILOT_AREA_ONLY');
  assert.match(outside.body.error.message, /Улаанбаатар/);

  const inside = await post({ title: 'Хүүхдийн тэрэг', categoryId: cat['kids-stroller'], way: 'swap', place: UB });
  assert.equal(inside.status, 201, JSON.stringify(inside.body));

  const otherCat = await post({ title: 'Ширээ', categoryId: cat['home-furniture'], way: 'sale', price: 50000, place: UB });
  assert.equal(otherCat.body.error.code, 'PILOT_CATEGORY_ONLY');
  const freeOther = await post({ title: 'Ширээ', categoryId: cat['home-furniture'], way: 'free', place: UB });
  assert.equal(freeOther.status, 201, 'free listings are open in every category');

  // a listing already up stays editable; moving it out of the area is refused
  const edit = await t.patch(`/listings/${inside.body.data.id}`, { title: 'Хүүхдийн тэрэг, шинэ' }, { token: a.token });
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  const move = await t.patch(`/listings/${inside.body.data.id}`, { place: DARKHAN }, { token: a.token });
  assert.equal(move.body.error.code, 'PILOT_AREA_ONLY');
});
