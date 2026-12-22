/**
 * Phase 1 done-check, web: sign up by e-mail code, sign in, refresh by cookie, sign out, delete the account.
 * The refresh token lives only in the httpOnly cookie; every cookie request must come from APP_ORIGIN.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi, refreshCookie, ORIGIN } = require('./helpers/server');

let t;
test.before(async () => { t = await startTestApi(); });
test.after(async () => { await t.stop(); });

const signInWeb = async (email) => {
  const code = await t.emailCode(email);
  const res = await t.post('/auth/verify', { email, code, client: 'web' }, { origin: ORIGIN });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { res, cookie: refreshCookie(res.setCookie), token: res.body.data.accessToken };
};

test('the code answer is the same for anyone, and the code is not kept in the jobs table', async () => {
  const res = await t.post('/auth/otp', { email: 'Nobody@Example.mn' });
  assert.equal(res.status, 202);
  assert.deepEqual(res.body.data, { sent: true, expiresIn: 600 });
  await t.drainJobs();
  const left = await t.pool.query("SELECT payload FROM jobs WHERE type = 'send_otp'");
  assert.ok(left.rows.length > 0);
  for (const row of left.rows) assert.equal(row.payload.code, undefined);
});

test('sign up, refresh by cookie, sign out', async () => {
  const email = 'bat@example.mn';
  const { res, cookie, token } = await signInWeb(email);

  // a new account; refresh token only as a cookie: httpOnly, Secure, SameSite=Strict, auth path
  assert.equal(res.body.data.isNew, true);
  assert.equal(res.body.data.refreshToken, undefined);
  const line = res.setCookie.find((c) => c.startsWith('solie_rt='));
  assert.match(line, /HttpOnly/i);
  assert.match(line, /Secure/i);
  assert.match(line, /SameSite=Strict/i);
  assert.match(line, /Path=\/api\/v1\/auth/i);
  assert.equal(typeof res.body.data.user.id, 'string');
  assert.equal(res.body.data.user.email, email);

  const me = await t.get('/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.email, email);

  // refresh from another site: refused
  const foreign = await t.post('/auth/refresh', {}, { cookie, origin: 'https://evil.example' });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.body.error.code, 'ORIGIN_MISMATCH');

  // refresh from the site: a new cookie, a new access token
  const refreshed = await t.post('/auth/refresh', {}, { cookie, origin: ORIGIN });
  assert.equal(refreshed.status, 200);
  const cookie2 = refreshCookie(refreshed.setCookie);
  assert.ok(cookie2 && cookie2 !== cookie);
  assert.equal(refreshed.body.data.refreshToken, undefined);
  const token2 = refreshed.body.data.accessToken;

  // sign out: the access token stops at once, the cookie is cleared
  const out = await t.post('/auth/logout', {}, { token: token2, cookie: cookie2, origin: ORIGIN });
  assert.equal(out.status, 200);
  assert.equal(refreshCookie(out.setCookie), '');
  assert.equal((await t.get('/me', { token: token2 })).status, 401);
  assert.equal((await t.post('/auth/refresh', {}, { cookie: cookie2, origin: ORIGIN })).status, 401);
});

test('sign in again to the same account', async () => {
  const email = 'bat@example.mn';
  const first = (await t.get('/me', { token: (await signInWeb(email)).token })).body.data.id;
  const { res } = await signInWeb(email);
  assert.equal(res.body.data.isNew, false);
  assert.equal(res.body.data.user.id, first);
});

test('an old refresh cookie coming back closes the session', async () => {
  const { cookie, token } = await signInWeb('reuse@example.mn');
  const first = await t.post('/auth/refresh', {}, { cookie, origin: ORIGIN });
  assert.equal(first.status, 200);
  const reused = await t.post('/auth/refresh', {}, { cookie, origin: ORIGIN });
  assert.equal(reused.status, 401);
  assert.equal(reused.body.error.code, 'REFRESH_REUSED');
  // the new cookie of the first refresh is dead too, and so is the access token
  assert.equal((await t.post('/auth/refresh', {}, { cookie: refreshCookie(first.setCookie), origin: ORIGIN })).status, 401);
  assert.equal((await t.get('/me', { token })).status, 401);
  assert.equal((await t.get('/me', { token: first.body.data.accessToken })).status, 401);
});

test('a web sign-in from another origin is refused', async () => {
  const email = 'cross@example.mn';
  const code = await t.emailCode(email);
  const res = await t.post('/auth/verify', { email, code, client: 'web' }, { origin: 'https://evil.example' });
  assert.equal(res.status, 403);
});

test('profile edit and account delete', async () => {
  const email = 'delete-me@example.mn';
  const { token, cookie } = await signInWeb(email);
  const patched = await t.patch('/me', { displayName: 'Болд' }, { token });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.displayName, 'Болд');
  const id = patched.body.data.id;

  const bad = await t.patch('/me', { displayName: 'x' }, { token });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'VALIDATION');
  assert.ok(bad.body.error.fields.displayName);

  const gone = await t.del('/me', { token, cookie });
  assert.equal(gone.status, 200);
  assert.deepEqual(gone.body.data, { deleted: true });
  assert.equal(refreshCookie(gone.setCookie), '');
  assert.equal((await t.get('/me', { token })).status, 401);
  assert.equal((await t.post('/auth/refresh', {}, { cookie, origin: ORIGIN })).status, 401);

  // the row stays, without name or contact; others see «Устгасан хэрэглэгч»
  const row = (await t.pool.query('SELECT status, email, phone, display_name FROM users WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { status: 'deleted', email: null, phone: null, display_name: '' });
  const pub = await t.get(`/users/${id}`);
  assert.equal(pub.body.data.deleted, true);
  assert.equal(pub.body.data.displayName, 'Устгасан хэрэглэгч');
  assert.equal((await t.pool.query('SELECT count(*)::int AS n FROM sessions WHERE user_id = $1', [id])).rows[0].n, 0);

  // the same e-mail may sign up again: a new account
  const again = await signInWeb(email);
  assert.equal(again.res.body.data.isNew, true);
  assert.notEqual(again.res.body.data.user.id, id);
});

test('public profile never shows contact details', async () => {
  const { token } = await signInWeb('private@example.mn');
  const id = (await t.get('/me', { token })).body.data.id;
  const pub = await t.get(`/users/${id}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.body.data.email, undefined);
  assert.equal(pub.body.data.phone, undefined);
  assert.equal((await t.get('/users/999999')).status, 404);
});
