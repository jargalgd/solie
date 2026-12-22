/**
 * Phase 5 done-check (PLAN §13): a report gets resolved; a block works in chat, offers, search and matching.
 * Also reviews after a deal, the staff second step (TOTP) and the audit log.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const sharp = require('sharp');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');
const totp = require('../core/totp');

const UB = { lat: 47.918, lng: 106.917 };

let t;
const u = {};
const cat = {};
let run;

const photo = () => sharp({ create: { width: 400, height: 300, channels: 3, background: '#36a' } }).jpeg().toBuffer();
const key = () => ({ 'Idempotency-Key': crypto.randomUUID() });
const put = (path, body, opts) => t.call('PUT', path, body ?? {}, opts);

const listing = async (who, body) => {
  const img = await t.upload(await photo(), who.token);
  const res = await t.post('/listings', {
    categoryId: cat['home-furniture'], condition: 'used', place: UB, imageIds: [img.body.data.id], publish: true, ...body,
  }, { token: who.token });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};

const offer = (who, listingId, body) => t.post(`/listings/${listingId}/offers`, body, { token: who.token, headers: key() });
const step = (who, id, action, body) => t.post(`/offers/${id}/${action}`, body, { token: who.token });
const searchIds = async (who, q) => (await t.get(`/listings?q=${encodeURIComponent(q)}`, { token: who?.token })).body.data.map((l) => l.id);
const code = (secret) => totp.codeAt(secret, Math.floor(Date.now() / 1000 / totp.STEP));

/** A staff member through the whole second step; returns the person with a fresh token. */
const makeStaff = async (who, role) => {
  await t.pool.query('UPDATE users SET role = $2 WHERE id = $1', [who.user.id, role]);
  const before = await t.get('/admin/stats', { token: who.token });
  assert.equal(before.body.error.code, 'ADMIN_2FA_SETUP_REQUIRED');
  const setup = await t.post('/admin/2fa/setup', {}, { token: who.token });
  assert.match(setup.body.data.uri, /^otpauth:\/\/totp\/Solie/);
  const wrong = await t.post('/admin/2fa/enable', { code: '000000' }, { token: who.token });
  assert.equal(wrong.body.error.code, 'ADMIN_2FA_WRONG');
  const on = await t.post('/admin/2fa/enable', { code: code(setup.body.data.secret) }, { token: who.token });
  assert.equal(on.status, 200, JSON.stringify(on.body));
  assert.equal(on.body.data.verified, true);
  return { ...who, secret: setup.body.data.secret };
};

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  run = crypto.randomBytes(3).toString('hex');
  for (const name of ['owner', 'buyer', 'rep1', 'rep2', 'mod', 'admin', 'plain']) u[name] = await t.signIn(`${name}-${run}@trust.mn`);
  for (const root of (await t.get('/categories')).body.data) {
    for (const c of root.children) cat[c.slug] = Number(c.id);
  }
});
test.after(async () => { await t.stop(); });

test('a block: offers end, and chat, offers, search, profile and matching stop between the two', async () => {
  const { owner, buyer } = u;
  const word = `буйдан${run}`;
  const sofa = await listing(owner, { title: `Буйдан ${word}`, way: 'offers' });
  const sent = await offer(buyer, sofa.id, { kind: 'price', amount: 50000 });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  const conv = (await t.post(`/listings/${sofa.id}/conversation`, {}, { token: buyer.token })).body.data;
  assert.ok((await searchIds(buyer, word)).includes(sofa.id));

  assert.equal((await put(`/blocks/${owner.user.id}`, {}, { token: owner.token })).body.error.code, 'BLOCK_SELF');
  const blocked = await put(`/blocks/${buyer.user.id}`, {}, { token: owner.token });
  assert.equal(blocked.status, 200, JSON.stringify(blocked.body));
  assert.equal(blocked.body.data.offersEnded, 1);
  assert.equal((await t.get(`/offers/${sent.body.data.id}`, { token: buyer.token })).body.data.status, 'cancelled');

  // offers and chat
  const again = await offer(buyer, sofa.id, { kind: 'price', amount: 60000 });
  assert.equal(again.body.error.code, 'BLOCKED');
  const said = await t.post(`/conversations/${conv.id}/messages`, { clientId: crypto.randomUUID(), body: 'Сайн уу' }, { token: buyer.token });
  assert.equal(said.body.error.code, 'BLOCKED');
  const seenByBuyer = (await t.get(`/conversations/${conv.id}`, { token: buyer.token })).body.data;
  assert.deepEqual([seenByBuyer.blocked, seenByBuyer.iBlocked], [true, false]);
  const seenByOwner = (await t.get(`/conversations/${conv.id}`, { token: owner.token })).body.data;
  assert.deepEqual([seenByOwner.blocked, seenByOwner.iBlocked], [true, true]);

  // search, the listing, the profile and its listings
  assert.equal((await searchIds(buyer, word)).includes(sofa.id), false);
  assert.ok((await searchIds(null, word)).includes(sofa.id), 'others still see it');
  assert.equal((await t.get(`/listings/${sofa.id}`, { token: buyer.token })).status, 404);
  assert.equal((await t.get(`/users/${owner.user.id}`, { token: buyer.token })).status, 404);
  assert.equal((await t.get(`/users/${buyer.user.id}`, { token: owner.token })).body.data.isBlocked, true);
  assert.equal((await t.get(`/users/${owner.user.id}/listings`, { token: buyer.token })).body.data.length, 0);

  // matching: what the blocked person wants is not matched with the blocker's new listing
  const want = await t.post('/wants', { text: `ширээ ${word}` }, { token: buyer.token });
  assert.equal(want.status, 201, JSON.stringify(want.body));
  const table = await listing(owner, { title: `Ширээ ${word}`, way: 'swap' });
  await t.drainJobs();
  const box = (await t.get('/notifications', { token: buyer.token })).body.data;
  assert.equal(box.some((n) => n.type === 'match_want' && n.data.listingId === table.id), false);
  assert.equal((await t.get(`/wants/${want.body.data.id}/matches`, { token: buyer.token })).body.data.length, 0);

  // my list, and lifting it
  const list = (await t.get('/blocks', { token: owner.token })).body.data;
  assert.deepEqual(list.map((b) => b.user.id), [buyer.user.id]);
  assert.equal((await t.del(`/blocks/${buyer.user.id}`, { token: owner.token })).body.data.blocked, false);
  assert.ok((await searchIds(buyer, word)).includes(sofa.id));
  assert.equal((await t.get(`/listings/${sofa.id}`, { token: buyer.token })).status, 200);
});

test('reports: one open per person, staff need the second step, resolving removes the listing and tells everyone', async () => {
  const { owner, rep1, rep2, plain } = u;
  const bad = await listing(owner, { title: 'Хориотой зүйл', way: 'sale', price: 10000 });

  const own = await t.post('/reports', { targetType: 'listing', targetId: bad.id, reason: 'prohibited' }, { token: owner.token });
  assert.equal(own.body.error.code, 'REPORT_OWN');
  const noWords = await t.post('/reports', { targetType: 'listing', targetId: bad.id, reason: 'other' }, { token: rep1.token });
  assert.equal(noWords.status, 400);
  const first = await t.post('/reports', { targetType: 'listing', targetId: bad.id, reason: 'prohibited' }, { token: rep1.token });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const twice = await t.post('/reports', { targetType: 'listing', targetId: bad.id, reason: 'fraud' }, { token: rep1.token });
  assert.deepEqual([twice.status, twice.body.data.id], [200, first.body.data.id]);
  await t.post('/reports', { targetType: 'listing', targetId: bad.id, reason: 'fake', body: 'Хуурамч зураг' }, { token: rep2.token });
  const missing = await t.post('/reports', { targetType: 'listing', targetId: '999999999', reason: 'spam' }, { token: rep1.token });
  assert.equal(missing.status, 404);

  // not staff; staff without the step
  assert.equal((await t.get('/admin/reports', { token: plain.token })).body.error.code, 'FORBIDDEN');
  assert.equal((await t.get('/admin/reports')).status, 401);
  const mod = await makeStaff(u.mod, 'moderator');

  const queue = (await t.get('/admin/reports', { token: mod.token })).body.data;
  const mine = queue.find((r) => r.id === first.body.data.id);
  assert.ok(mine, JSON.stringify(queue));
  assert.equal(mine.openOnTarget, 2);
  const detail = (await t.get(`/admin/reports/${mine.id}`, { token: mod.token })).body.data;
  assert.equal(detail.target.title, 'Хориотой зүйл');
  assert.equal(JSON.stringify(detail).includes('@'), false, 'no e-mail on staff screens');

  const wrongAction = await t.post(`/admin/reports/${mine.id}`, { decision: 'resolve', action: 'remove_review' }, { token: mod.token });
  assert.equal(wrongAction.body.error.code, 'REPORT_ACTION_INVALID');
  const done = await t.post(`/admin/reports/${mine.id}`, { decision: 'resolve', action: 'remove_listing', note: 'Хориотой бараа' }, { token: mod.token });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.deepEqual([done.body.data.status, done.body.data.closed], ['resolved', 2]);
  const again = await t.post(`/admin/reports/${mine.id}`, { decision: 'reject' }, { token: mod.token });
  assert.equal(again.body.error.code, 'REPORT_HANDLED');

  // the listing is gone for others, the owner sees it removed and is told; both reporters are told
  assert.equal((await t.get(`/listings/${bad.id}`, { token: rep1.token })).status, 404);
  assert.equal((await t.get(`/listings/${bad.id}?view=0`, { token: owner.token })).body.data.status, 'removed');
  const ownerBox = (await t.get('/notifications', { token: owner.token })).body.data;
  assert.ok(ownerBox.some((n) => n.type === 'moderation'));
  for (const who of [rep1, rep2]) {
    const box = (await t.get('/notifications', { token: who.token })).body.data;
    assert.ok(box.some((n) => n.type === 'report'), JSON.stringify(box));
  }

  // the audit log has both steps
  const log = (await t.get(`/admin/audit?targetType=listing&targetId=${bad.id}`, { token: mod.token })).body.data.map((a) => a.action);
  assert.ok(log.includes('listing.remove') && log.includes('report.resolve'), JSON.stringify(log));

  // restore: back to the owner as hidden
  const restored = await t.post(`/admin/listings/${bad.id}/restore`, {}, { token: mod.token });
  assert.equal(restored.body.data.status, 'hidden');
});

test('a reported chat: staff read it only through the report, and that is logged; block_user closes the account', async () => {
  const { rep1, rep2 } = u;
  const mod = u.mod;
  const thing = await listing(rep2, { title: 'Ном', categoryId: cat['hobby-books'], way: 'free' });
  const conv = (await t.post(`/listings/${thing.id}/conversation`, {}, { token: rep1.token })).body.data;
  await t.post(`/conversations/${conv.id}/messages`, { clientId: crypto.randomUUID(), body: 'Муухай үг' }, { token: rep2.token });

  const stranger = await t.post('/reports', { targetType: 'conversation', targetId: conv.id, reason: 'abuse' }, { token: u.plain.token });
  assert.equal(stranger.status, 404, 'only a member can report a chat');
  const rep = await t.post('/reports', { targetType: 'conversation', targetId: conv.id, reason: 'abuse' }, { token: rep1.token });
  assert.equal(rep.status, 201);

  const detail = (await t.get(`/admin/reports/${rep.body.data.id}`, { token: mod.token })).body.data;
  assert.ok(detail.target.messages.some((m) => m.text === 'Муухай үг'));
  const log = (await t.get(`/admin/audit?targetType=conversation&targetId=${conv.id}`, { token: mod.token })).body.data;
  assert.equal(log[0].action, 'conversation.view');

  const done = await t.post(`/admin/reports/${rep.body.data.id}`, { decision: 'resolve', action: 'block_user', note: 'Доромжилсон' }, { token: mod.token });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  // every session of theirs is closed; a new sign-in is refused as blocked
  assert.equal((await t.get('/me', { token: rep2.token })).status, 401);
  await t.pool.query('UPDATE sessions SET revoked_at = NULL WHERE user_id = $1', [rep2.user.id]);
  assert.equal((await t.get('/me', { token: rep2.token })).body.error.code, 'USER_BLOCKED');
  await t.pool.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1', [rep2.user.id]);
  assert.equal((await t.get(`/listings/${thing.id}`, { token: rep1.token })).status, 404, 'a closed account’s listings are gone');
  assert.equal((await t.get(`/users/${rep2.user.id}`)).status, 404);

  // a moderator cannot hand out roles; the admin can
  const role = await put(`/admin/users/${u.plain.user.id}/role`, { role: 'moderator' }, { token: mod.token });
  assert.equal(role.status, 403);
  const admin = await makeStaff(u.admin, 'admin');
  const unblocked = await t.post(`/admin/users/${rep2.user.id}/unblock`, {}, { token: admin.token });
  assert.equal(unblocked.body.data.status, 'active');
  const stats = (await t.get('/admin/stats', { token: admin.token })).body.data;
  assert.equal(typeof stats.reportsOpen, 'number');
  const metrics = await t.get('/admin/metrics?days=7', { token: admin.token });
  assert.equal(metrics.status, 200, JSON.stringify(metrics.body));
  assert.deepEqual(Object.keys(metrics.body.data.byKind).sort(), ['free', 'price', 'swap']);
  assert.ok(metrics.body.data.reports >= 2);
});

test('a new session asks for the code again', async () => {
  const fresh = await t.signIn(`mod-${run}@trust.mn`);
  assert.equal((await t.get('/admin/reports', { token: fresh.token })).body.error.code, 'ADMIN_2FA_REQUIRED');
  const status = (await t.get('/admin/2fa', { token: fresh.token })).body.data;
  assert.deepEqual([status.enabled, status.verified], [true, false]);
  const sealed = (await t.pool.query('SELECT totp_secret FROM users WHERE id = $1', [fresh.user.id])).rows[0].totp_secret;
  assert.notEqual(sealed, null);
  assert.equal(sealed.includes(u.mod.secret), false, 'the secret is stored sealed');
  const secret = totp.open(sealed);
  const ok = await t.post('/admin/2fa/verify', { code: code(secret) }, { token: fresh.token });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await t.get('/admin/reports', { token: fresh.token })).status, 200);
});

test('reviews: each side once after a finished deal, the rating is recounted, staff can take one down', async () => {
  const { owner, buyer } = u;
  const chair = await listing(owner, { title: 'Сандал', way: 'offers' });
  const sent = await offer(buyer, chair.id, { kind: 'price', amount: 20000 });
  const early = await t.post(`/offers/${sent.body.data.id}/review`, { rating: 5 }, { token: buyer.token });
  assert.equal(early.body.error.code, 'OFFER_NOT_COMPLETED');
  await step(owner, sent.body.data.id, 'accept');
  await step(owner, sent.body.data.id, 'confirm');
  const done = await step(buyer, sent.body.data.id, 'confirm');
  assert.equal(done.body.data.status, 'completed');
  assert.equal(done.body.data.canReview, true);

  const r1 = await t.post(`/offers/${sent.body.data.id}/review`, { rating: 5, body: 'Сайн хүн' }, { token: buyer.token });
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  const twice = await t.post(`/offers/${sent.body.data.id}/review`, { rating: 1 }, { token: buyer.token });
  assert.equal(twice.body.error.code, 'REVIEW_EXISTS');
  const outsider = await t.post(`/offers/${sent.body.data.id}/review`, { rating: 1 }, { token: u.plain.token });
  assert.equal(outsider.status, 404);
  await t.post(`/offers/${sent.body.data.id}/review`, { rating: 4 }, { token: owner.token });

  const seen = (await t.get(`/offers/${sent.body.data.id}`, { token: buyer.token })).body.data;
  assert.deepEqual([seen.canReview, seen.myReview.rating], [false, 5]);
  const profile = (await t.get(`/users/${owner.user.id}`)).body.data;
  assert.deepEqual(profile.rating, { average: 5, count: 1 });
  const list = (await t.get(`/users/${owner.user.id}/reviews`)).body.data;
  assert.deepEqual([list[0].rating, list[0].body, list[0].from.id], [5, 'Сайн хүн', buyer.user.id]);
  assert.ok((await t.get('/notifications', { token: owner.token })).body.data.some((n) => n.type === 'review'));

  const gone = await t.del(`/admin/reviews/${r1.body.data.id}`, { token: u.admin.token });
  assert.equal(gone.status, 200, JSON.stringify(gone.body));
  assert.deepEqual((await t.get(`/users/${owner.user.id}`)).body.data.rating, { average: null, count: 0 });
});
