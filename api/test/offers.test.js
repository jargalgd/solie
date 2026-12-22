/**
 * Phase 3 done-check (PLAN §13): the three kinds of offer from start to end; of two accepts at once only one wins.
 * Also counters, cancelling a deal, expiry, the 14-day end, and who may see what.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');

const UB = { lat: 47.918, lng: 106.917 };

let t;
const u = {};
let furniture;

const photo = () => sharp({ create: { width: 400, height: 300, channels: 3, background: '#3a6' } }).jpeg().toBuffer();
const key = () => ({ 'Idempotency-Key': crypto.randomUUID() });

const listing = async (who, body) => {
  const img = await t.upload(await photo(), who.token);
  const res = await t.post('/listings', {
    title: 'Ширээ', categoryId: furniture, condition: 'used', place: UB, imageIds: [img.body.data.id], publish: true, ...body,
  }, { token: who.token });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};

const offer = (who, listingId, body) => t.post(`/listings/${listingId}/offers`, body, { token: who.token, headers: key() });
const step = (who, id, action, body) => t.post(`/offers/${id}/${action}`, body, { token: who.token });
const status = async (who, listingId) => (await t.get(`/listings/${listingId}?view=0`, { token: who.token })).body.data.status;

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  // new people each run: with TEST_DATABASE_URL the database (and its daily limits) outlives a run
  const run = crypto.randomBytes(3).toString('hex');
  for (const name of ['owner', 'buyer', 'third', 'fourth']) u[name] = await t.signIn(`${name}-${run}@offers.mn`);
  for (const root of (await t.get('/categories')).body.data) {
    for (const c of root.children) if (c.slug === 'home-furniture') furniture = Number(c.id);
  }
});
test.after(async () => { await t.stop(); });

test('swap: offer with items and money → counter → accept → both confirm → swapped', async () => {
  const { owner, buyer } = u;
  const bike = await listing(owner, { title: 'Хүүхдийн дугуй', way: 'swap' });
  const scooter = await listing(buyer, { title: 'Скүүтер', way: 'swap' });

  const wrong = await offer(buyer, bike.id, { kind: 'price', amount: 1000 });
  assert.equal(wrong.body.error.code, 'OFFER_KIND_NOT_ALLOWED');
  const notMine = await offer(buyer, bike.id, { kind: 'swap', itemIds: [bike.id] });
  assert.equal(notMine.status, 400);
  const noKey = await t.post(`/listings/${bike.id}/offers`, { kind: 'swap', itemIds: [scooter.id] }, { token: buyer.token });
  assert.equal(noKey.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');

  const sent = await offer(buyer, bike.id, { kind: 'swap', itemIds: [scooter.id], cash: { amount: 20000, payer: 'me' }, note: 'Маргааш уулзах уу?' });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  const first = sent.body.data;
  assert.deepEqual([first.status, first.side, first.cash, first.cashPayerId], ['pending', 'buyer', 20000, buyer.user.id]);
  assert.deepEqual(first.actions, ['cancel']);
  assert.equal(first.items.buyer[0].id, scooter.id);

  // the owner sees it, answers with more money
  const inbox = await t.get('/offers?box=in', { token: owner.token });
  assert.equal(inbox.body.data[0].id, first.id);
  assert.deepEqual(inbox.body.data[0].actions, ['accept', 'decline', 'counter']);
  const mine = await step(buyer, first.id, 'accept');
  assert.equal(mine.body.error.code, 'OFFER_NOT_YOURS');
  const countered = await step(owner, first.id, 'counter', { cash: { amount: 50000, payer: 'them' } });
  assert.equal(countered.status, 201, JSON.stringify(countered.body));
  const second = countered.body.data;
  assert.deepEqual([second.cash, second.cashPayerId, second.items.buyer[0].id], [50000, buyer.user.id, scooter.id]);
  assert.equal((await t.get(`/offers/${first.id}`, { token: buyer.token })).body.data.status, 'countered');
  assert.equal((await t.get(`/offers/${second.id}`, { token: buyer.token })).body.data.history[0].id, first.id);

  // the buyer accepts the owner's version: both listings are reserved
  const accepted = await step(buyer, second.id, 'accept');
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.data.status, 'accepted');
  assert.equal(await status(owner, bike.id), 'reserved');
  assert.equal(await status(buyer, scooter.id), 'reserved');
  const locked = await t.patch(`/listings/${bike.id}`, { title: 'Өөр' }, { token: owner.token });
  assert.equal(locked.body.error.code, 'LISTING_LOCKED');

  const half = await step(owner, second.id, 'confirm');
  assert.deepEqual([half.body.data.status, half.body.data.ownerConfirmed, half.body.data.actions], ['accepted', true, ['cancel']]);
  const done = await step(buyer, second.id, 'confirm');
  assert.equal(done.body.data.status, 'completed');
  assert.equal(await status(owner, bike.id), 'swapped');
  assert.equal(await status(buyer, scooter.id), 'swapped');
  const me = (await t.get('/me', { token: owner.token })).body.data;
  assert.equal(me.dealsCount, 1);

  // the chat holds the cards and the system lines, in order
  const conv = done.body.data.conversationId;
  const lines = (await t.get(`/conversations/${conv}/messages`, { token: buyer.token })).body.data.map((m) => m.type);
  assert.deepEqual(lines, ['offer', 'offer', 'system', 'system']);
  await t.drainJobs();
  const notes = (await t.get('/notifications', { token: owner.token })).body.data.filter((n) => n.type === 'offer');
  assert.ok(notes.some((n) => n.title === 'Таны зард солих санал ирлээ'));
  assert.ok(notes.some((n) => n.title === 'Солилцоо дууслаа'));
});

test('price: «Авъя» at the fixed price, offers at any amount, amounts seen only by the two sides', async () => {
  const { owner, buyer, third } = u;
  const fixed = await listing(owner, { title: 'Буйдан', way: 'sale', price: 300000 });
  const less = await offer(buyer, fixed.id, { kind: 'price', amount: 250000 });
  assert.equal(less.body.error.code, 'OFFER_PRICE_FIXED');
  const take = await offer(buyer, fixed.id, { kind: 'price', amount: 300000 });
  assert.equal(take.status, 201);

  const open = await listing(owner, { title: 'Хувцасны шүүгээ', way: 'offers' });
  const low = await offer(third, open.id, { kind: 'price', amount: 80000 });
  assert.equal(low.status, 201);
  // a second offer by the same person replaces the first
  const again = await offer(third, open.id, { kind: 'price', amount: 95000 });
  assert.equal(again.body.data.parentId, low.body.data.id);
  // others see a count, never the amount
  const seen = (await t.get(`/listings/${open.id}?view=0`, { token: buyer.token })).body.data;
  assert.deepEqual(seen.offers, { pending: 1, price: 1 });
  assert.equal(JSON.stringify(seen).includes('95000'), false);
  const stranger = await t.get(`/offers/${again.body.data.id}`, { token: buyer.token });
  assert.equal(stranger.status, 404);
  assert.equal((await t.get(`/listings/${open.id}/offers`, { token: buyer.token })).status, 404);
  assert.equal((await t.get(`/listings/${open.id}/offers`, { token: owner.token })).body.data.length, 1);
  assert.deepEqual((await t.get(`/listings/${open.id}?view=0`, { token: third.token })).body.data.myOffer.status, 'pending');

  const ok = await step(owner, again.body.data.id, 'accept');
  assert.equal(ok.body.data.status, 'accepted');
  await step(owner, again.body.data.id, 'confirm');
  const sold = await step(third, again.body.data.id, 'confirm');
  assert.equal(sold.body.data.status, 'completed');
  assert.equal(await status(owner, open.id), 'sold');
});

test('free: several ask, the owner picks one; the others are closed when it is given', async () => {
  const { owner, buyer, third, fourth } = u;
  const toy = await listing(owner, { title: 'Тоглоом', way: 'free' });
  const swap = await offer(buyer, toy.id, { kind: 'swap', itemIds: [] });
  assert.equal(swap.status, 400);
  const asks = [];
  for (const who of [buyer, third, fourth]) {
    const res = await offer(who, toy.id, { kind: 'free', note: 'Хүүдээ авъя' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    asks.push(res.body.data);
  }
  assert.deepEqual(asks[0].actions, ['cancel']);
  const counter = await step(owner, asks[0].id, 'counter', { note: 'x' });
  assert.equal(counter.body.error.code, 'OFFER_KIND_NOT_ALLOWED');
  const withdrawn = await step(fourth, asks[2].id, 'cancel');
  assert.equal(withdrawn.body.data.status, 'cancelled');

  await step(owner, asks[1].id, 'accept');
  await step(owner, asks[1].id, 'confirm');
  const given = await step(third, asks[1].id, 'confirm');
  assert.equal(given.body.data.status, 'completed');
  assert.equal(await status(owner, toy.id), 'given');
  assert.equal((await t.get(`/offers/${asks[0].id}`, { token: buyer.token })).body.data.status, 'closed');
});

test('two accepts at once: one wins, the other gets 409 (the same listing; a swap item shared)', async () => {
  const { owner, buyer, third, fourth } = u;
  const lamp = await listing(owner, { title: 'Гэрэл', way: 'offers' });
  const offers = [];
  for (const [who, amount] of [[buyer, 10000], [third, 12000], [fourth, 11000]]) {
    offers.push((await offer(who, lamp.id, { kind: 'price', amount })).body.data);
  }
  const results = await Promise.all(offers.map((o) => step(owner, o.id, 'accept')));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal(results.find((r) => r.status === 409).body.error.code, 'LISTING_NOT_AVAILABLE');

  // the buyer offered the same chair to two people; both accept at the same moment
  const chair = await listing(buyer, { title: 'Сандал', way: 'swap' });
  const ofOwner = await listing(owner, { title: 'Ном', way: 'swap' });
  const ofFourth = await listing(fourth, { title: 'Тогоо', way: 'swap' });
  const x = (await offer(buyer, ofOwner.id, { kind: 'swap', itemIds: [chair.id] })).body.data;
  const y = (await offer(buyer, ofFourth.id, { kind: 'swap', itemIds: [chair.id] })).body.data;
  const both = await Promise.all([step(owner, x.id, 'accept'), step(fourth, y.id, 'accept')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await status(buyer, chair.id), 'reserved');
  const reserved = await t.pool.query("SELECT count(*)::int AS n FROM offers WHERE status = 'accepted' AND id = ANY($1::bigint[])", [[x.id, y.id]]);
  assert.equal(reserved.rows[0].n, 1);
});

test('a deal called off frees the listings; offers expire after 7 days; a deal ends itself at 14', async () => {
  const { owner, buyer, third } = u;
  const kettle = await listing(owner, { title: 'Данх', way: 'offers' });
  const deal = (await offer(buyer, kettle.id, { kind: 'price', amount: 15000 })).body.data;
  const waiting = (await offer(third, kettle.id, { kind: 'price', amount: 14000 })).body.data;
  await step(owner, deal.id, 'accept');
  const off = await step(buyer, deal.id, 'cancel');
  assert.equal(off.body.data.status, 'cancelled');
  assert.equal(await status(owner, kettle.id), 'active');
  // the other offer waited and can be taken now
  assert.equal((await step(owner, waiting.id, 'accept')).body.data.status, 'accepted');

  // 14 days with one side confirmed → completed
  await step(third, waiting.id, 'confirm');
  await t.pool.query("UPDATE offers SET accepted_at = now() - INTERVAL '15 days' WHERE id = $1", [waiting.id]);
  await require('../jobs/deals_remind')({}, { client: t.pool });
  assert.equal((await t.get(`/offers/${waiting.id}`, { token: owner.token })).body.data.status, 'completed');

  const mug = await listing(owner, { title: 'Аяга', way: 'offers' });
  const old = (await offer(buyer, mug.id, { kind: 'price', amount: 3000 })).body.data;
  await t.pool.query("UPDATE offers SET expires_at = now() - INTERVAL '1 minute' WHERE id = $1", [old.id]);
  await require('../jobs/offers_expire')({}, { client: t.pool });
  assert.equal((await t.get(`/offers/${old.id}`, { token: buyer.token })).body.data.status, 'expired');
  const late = await step(owner, old.id, 'accept');
  assert.equal(late.status, 409);
});
