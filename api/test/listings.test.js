/**
 * Phase 2 done-check (PLAN §13): when A posts something B wants, B gets a notification; «3 км» filters right;
 * no coordinate in any answer. Also pictures (EXIF / GPS gone), the ways of giving, status steps, favourites.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');

const UB = { lat: 47.918, lng: 106.917 };          // Сүхбаатар дүүрэг
const KM = 1 / 111;                                // ~1 km of latitude
const at = (km) => ({ lat: UB.lat + km * KM, lng: UB.lng });

let t;
let a;
let b;
const cat = {};
const answers = [];                                // every answer body, checked for coordinates at the end

const keep = (res) => { answers.push(JSON.stringify(res.body)); return res; };

const photo = (color = '#c33') => sharp({ create: { width: 800, height: 600, channels: 3, background: color } })
  .jpeg()
  .withExif({ IFD0: { Copyright: 'test' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '47/1 55/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '106/1 55/1 0/1' } })
  .toBuffer();

const newListing = async (who, body) => {
  const img = keep(await t.upload(await photo(), who.token));
  assert.equal(img.status, 201, JSON.stringify(img.body));
  const res = keep(await t.post('/listings', { imageIds: [img.body.data.id], publish: true, ...body }, { token: who.token }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  a = await t.signIn('a@example.mn');
  b = await t.signIn('b@example.mn');
  for (const root of (await t.get('/categories')).body.data) {
    for (const c of root.children) cat[c.slug] = Number(c.id);
  }
});
test.after(async () => { await t.stop(); });

test('a picture is re-encoded: WebP in three sizes, no EXIF or GPS left; a renamed file is refused', async () => {
  const res = keep(await t.upload(await photo(), a.token));
  assert.equal(res.status, 201);
  const { large, thumb, width, height } = res.body.data;
  assert.deepEqual([width, height], [800, 600]);
  const file = path.join(t.filesDir, 'public', large.replace('/files/', ''));
  const meta = await sharp(fs.readFileSync(file)).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.exif, undefined);
  const served = await fetch(`${t.base.replace('/api/v1', '')}${thumb}`);
  assert.equal(served.status, 200);
  const fake = keep(await t.upload(Buffer.from('<?php echo 1; ?>'.padEnd(500, ' ')), a.token, 'x.jpg'));
  assert.equal(fake.status, 400);
  assert.equal(fake.body.error.code, 'IMAGE_INVALID');
});

test('the ways of giving follow the table (PLAN §4.2)', async () => {
  const base = { title: 'Ширээ', categoryId: cat['home-furniture'], place: at(0) };
  const sale = await t.post('/listings', { ...base, way: 'sale' }, { token: a.token });
  assert.equal(sale.status, 400);
  assert.ok(sale.body.error.fields.price);
  const offers = keep(await t.post('/listings', { ...base, way: 'offers' }, { token: a.token }));
  assert.equal(offers.status, 201);
  assert.deepEqual([offers.body.data.acceptsSale, offers.body.data.acceptsOffers, offers.body.data.price], [true, true, null]);
  const free = keep(await t.post('/listings', { ...base, way: 'free', price: 5000 }, { token: a.token }));
  assert.deepEqual([free.body.data.isFree, free.body.data.price, free.body.data.status], [true, null, 'draft']);
  const noPicture = await t.post(`/listings/${free.body.data.id}/publish`, {}, { token: a.token });
  assert.equal(noPicture.status, 400);
  assert.ok(noPicture.body.error.fields.imageIds);
  const off = await t.post('/listings', { ...base, categoryId: cat['realestate-apartment'] || 999999 }, { token: a.token });
  assert.equal(off.status, 400);
});

test('«3 км» keeps what is near, sorted by distance; «Бүгд» and the district filter', async () => {
  const near = await newListing(a, { title: 'Ном 3 ширхэг', categoryId: cat['hobby-books'], way: 'free', place: at(1), condition: 'used' });
  const far = await newListing(a, { title: 'Ном цуглуулга', categoryId: cat['hobby-books'], way: 'free', place: at(5), condition: 'used' });
  assert.equal(near.region.name, 'Сүхбаатар');
  assert.equal(near.approximate, false);

  const three = keep(await t.post('/listings/nearby', { ...UB, radiusKm: 3, category: String(cat['hobby-books']) }, { token: b.token }));
  assert.equal(three.status, 200);
  assert.deepEqual(three.body.data.map((l) => l.id), [near.id]);
  const d = three.body.data[0].distanceM;
  assert.ok(d > 600 && d < 1400, `distance ${d}`);

  const ten = keep(await t.post('/listings/nearby', { ...UB, radiusKm: 10, category: String(cat['hobby-books']) }));
  assert.deepEqual(ten.body.data.map((l) => l.id), [near.id, far.id]);
  const all = keep(await t.post('/listings/nearby', { ...UB, category: String(cat['hobby-books']) }));
  assert.equal(all.body.data.length, 2);

  const free = keep(await t.get('/listings?way=free'));
  assert.ok(free.body.data.every((l) => l.isFree));
  const byText = keep(await t.get(`/listings?q=${encodeURIComponent('nom')}`));
  assert.ok(byText.body.data.some((l) => l.id === near.id), 'Latin «nom» finds «Ном»');
});

test('B wants it, A posts it: B gets a notification (and only once)', async () => {
  const want = keep(await t.post('/wants', { text: 'хүүхдийн дугуй', maxPrice: 200000 }, { token: b.token }));
  assert.equal(want.status, 201);
  const listing = await newListing(a, {
    title: 'Хүүхдийн дугуй 16 инч', categoryId: cat['vehicles-bicycle'], way: 'swap_sale', price: 150000, place: at(0.5), condition: 'used',
  });
  await t.drainJobs();
  const box = keep(await t.get('/notifications', { token: b.token }));
  const alert = box.body.data.find((n) => n.type === 'match_want');
  assert.ok(alert, JSON.stringify(box.body.data));
  assert.equal(alert.data.listingId, listing.id);
  assert.match(alert.title, /Хүүхдийн дугуй/);
  assert.equal((await t.get('/notifications/unread', { token: b.token })).body.data.unread >= 1, true);

  const matches = keep(await t.get(`/wants/${want.body.data.id}/matches`, { token: b.token }));
  assert.deepEqual(matches.body.data.map((l) => l.id), [listing.id]);

  await t.patch(`/listings/${listing.id}`, { title: 'Хүүхдийн дугуй 16 инч, шинэ' }, { token: a.token });
  await t.drainJobs();
  const again = (await t.get('/notifications', { token: b.token })).body.data.filter((n) => n.type === 'match_want');
  assert.equal(again.length, 1);

  const tooDear = await t.post('/wants', { text: 'хүүхдийн дугуй', maxPrice: 1000 }, { token: a.token });
  assert.equal(tooDear.status, 201);
});

test('both want what the other has: «Таарлаа!» to both', async () => {
  const c = await t.signIn('c@example.mn');
  const d = await t.signIn('d@example.mn');
  await t.post('/wants', { text: 'гитар' }, { token: c.token });
  await t.post('/wants', { text: 'зурагт' }, { token: d.token });
  await newListing(d, { title: 'Акустик гитар', categoryId: cat['hobby-music'], way: 'swap', place: at(2), condition: 'used' });
  await t.drainJobs();
  await newListing(c, { title: 'Зурагт 43 инч', categoryId: cat['electronics-tv-audio'], way: 'swap', place: at(0), condition: 'used' });
  await t.drainJobs();
  const mutualOf = async (who) => (await t.get('/notifications', { token: who.token })).body.data.filter((n) => n.type === 'match_mutual');
  assert.equal((await mutualOf(d)).length, 1);
  assert.equal((await mutualOf(c)).length, 1);
  const plain = (await t.get('/notifications', { token: c.token })).body.data.filter((n) => n.type === 'match_want');
  assert.equal(plain.length, 1, 'c first heard of the guitar as a plain match');
});

test('status steps, bump once a day, drafts private, favourites', async () => {
  const listing = await newListing(a, { title: 'Цүнх', categoryId: cat['fashion-bags'], way: 'sale', price: 30000, place: { regionId: 0 } }).catch(() => null);
  assert.equal(listing, null, 'regionId must be a real district');
  const districts = (await t.get('/regions')).body.data;
  const capital = (await t.get(`/regions?parent=${districts[0].id}`)).body.data;
  const bag = await newListing(a, { title: 'Цүнх', categoryId: cat['fashion-bags'], way: 'sale', price: 30000, place: { regionId: Number(capital[0].id) }, condition: 'used' });
  assert.equal(bag.approximate, true);

  assert.equal((await t.post(`/listings/${bag.id}/bump`, {}, { token: a.token })).status, 429);
  assert.equal((await t.post(`/listings/${bag.id}/hide`, {}, { token: a.token })).body.data.status, 'hidden');
  assert.equal((await t.get(`/listings/${bag.id}`)).status, 404);
  assert.equal((await t.get(`/listings/${bag.id}`, { token: a.token })).status, 200);
  assert.equal((await t.post(`/listings/${bag.id}/publish`, {}, { token: a.token })).body.data.status, 'active');
  assert.equal((await t.patch(`/listings/${bag.id}`, { price: 25000 }, { token: b.token })).status, 404);

  assert.equal((await t.call('PUT', `/listings/${bag.id}/favorite`, undefined, { token: b.token })).status, 200);
  const saved = keep(await t.get('/me/favorites', { token: b.token }));
  assert.deepEqual(saved.body.data.map((l) => l.id), [bag.id]);
  const detail = keep(await t.get(`/listings/${bag.id}`, { token: b.token }));
  assert.equal(detail.body.data.isFavorite, true);
  assert.equal(detail.body.data.owner.id, a.user.id);
  assert.equal(detail.body.data.owner.email, undefined);

  assert.equal((await t.post(`/listings/${bag.id}/close`, {}, { token: a.token })).body.data.status, 'closed');
  assert.equal((await t.get(`/listings/${bag.id}`)).status, 404);
});

test('pages by cursor without repeats', async () => {
  for (let i = 0; i < 51; i += 1) {
    await t.pool.query(
      `INSERT INTO listings (user_id, category_id, title, search_text, is_free, accepts_swap, region_id, point, status, published_at, bumped_at)
       SELECT $1, $2, 'Тоглоом ' || $3::text, 'tuglum', true, false, id, center, 'active', now(), now() - ($3::int * INTERVAL '1 minute')
       FROM regions WHERE level = 2 LIMIT 1`,
      [a.user.id, cat['kids-toys'], i],
    );
  }
  const first = keep(await t.get(`/listings?category=${cat['kids-toys']}`));
  assert.equal(first.body.data.length, 48);
  assert.ok(first.body.next);
  const second = keep(await t.get(`/listings?category=${cat['kids-toys']}&cursor=${first.body.next}`));
  assert.equal(second.body.data.length, 3);
  assert.equal(second.body.next, null);
  const ids = new Set([...first.body.data, ...second.body.data].map((l) => l.id));
  assert.equal(ids.size, 51);
  assert.equal((await t.get('/listings?cursor=bad')).status, 400);
});

test('no coordinate in any answer', () => {
  assert.ok(answers.length > 20);
  for (const body of answers) {
    assert.equal(/"(lat|lng|latitude|longitude|point|center|boundary)"/.test(body), false, body.slice(0, 300));
    assert.equal(/47\.9\d{2,}|106\.9\d{2,}/.test(body), false, body.slice(0, 300));
  }
});
