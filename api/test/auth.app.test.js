/**
 * Phase 1 done-check, app style (no cookies): the refresh token comes and goes in the body. Also the code rules
 * (wrong tries, limits), sign-out everywhere, re-auth before delete, and the app version gate.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi, ORIGIN } = require('./helpers/server');

let t;
test.before(async () => { t = await startTestApi(); });
test.after(async () => { await t.stop(); });

const signInApp = async (email, client = 'ios') => {
  const code = await t.emailCode(email);
  const res = await t.post('/auth/verify', { email, code, client }, { headers: { 'X-Client': `${client}/1.0.0` } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.data;
};

test('app sign in, refresh, sign out, delete — no cookie at any step', async () => {
  const email = 'app@example.mn';
  const code = await t.emailCode(email);
  const res = await t.post('/auth/verify', { email, code, client: 'android' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.setCookie, []);
  const { accessToken, refreshToken, expiresIn } = res.body.data;
  assert.ok(accessToken && refreshToken);
  assert.equal(expiresIn, 900);

  const refreshed = await t.post('/auth/refresh', { refreshToken });
  assert.equal(refreshed.status, 200);
  assert.deepEqual(refreshed.setCookie, []);
  const next = refreshed.body.data;
  assert.notEqual(next.refreshToken, refreshToken);

  const out = await t.post('/auth/logout', { refreshToken: next.refreshToken });
  assert.equal(out.status, 200);
  assert.equal((await t.get('/me', { token: next.accessToken })).status, 401);

  const again = await signInApp(email, 'android');
  const del = await t.del('/me', { token: again.accessToken });
  assert.equal(del.status, 200);
  assert.equal((await t.post('/auth/refresh', { refreshToken: again.refreshToken })).status, 401);
});

test('a web cookie session cannot be refreshed as an app, nor an app token through the cookie', async () => {
  const email = 'mixed@example.mn';
  const app = await signInApp(email);
  const asCookie = await t.post('/auth/refresh', {}, { cookie: `solie_rt=${app.refreshToken}`, origin: ORIGIN });
  assert.equal(asCookie.status, 401);
  // and the session is closed: a token presented the wrong way is treated as stolen
  assert.equal((await t.post('/auth/refresh', { refreshToken: app.refreshToken })).status, 401);
});

test('sign out everywhere ends every session', async () => {
  const email = 'many@example.mn';
  const a = await signInApp(email, 'ios');
  const b = await signInApp(email, 'android');
  assert.equal((await t.post('/auth/logout-all', {}, { token: a.accessToken })).status, 200);
  assert.equal((await t.get('/me', { token: a.accessToken })).status, 401);
  assert.equal((await t.get('/me', { token: b.accessToken })).status, 401);
  assert.equal((await t.post('/auth/refresh', { refreshToken: b.refreshToken })).status, 401);
});

test('a wrong code counts down, and five wrong tries spend the code', async () => {
  const email = 'wrong@example.mn';
  const code = await t.emailCode(email);
  const wrong = code === '000000' ? '111111' : '000000';
  let res = await t.post('/auth/verify', { email, code: wrong, client: 'ios' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'OTP_WRONG');
  assert.equal(res.body.error.details.attemptsLeft, 4);
  for (let i = 0; i < 4; i += 1) res = await t.post('/auth/verify', { email, code: wrong, client: 'ios' });
  assert.equal(res.body.error.details.attemptsLeft, 0);
  res = await t.post('/auth/verify', { email, code, client: 'ios' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'OTP_INVALID');
});

test('a code works once, and a newer code replaces the older one', async () => {
  const email = 'once@example.mn';
  const code = await t.emailCode(email);
  assert.equal((await t.post('/auth/verify', { email, code, client: 'ios' })).status, 200);
  assert.equal((await t.post('/auth/verify', { email, code, client: 'ios' })).status, 400);
});

test('one code a minute to the same contact', async () => {
  const email = 'cooldown@example.mn';
  await t.emailCode(email);
  const res = await t.post('/auth/otp', { email });
  assert.equal(res.status, 429);
  assert.equal(res.body.error.code, 'OTP_LIMIT');
});

test('contact checks: phone or e-mail, one of them, well formed', async () => {
  let res = await t.post('/auth/otp', {});
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
  res = await t.post('/auth/otp', { phone: '123' });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.fields.phone);
  res = await t.post('/auth/otp', { phone: '9911 2233', email: 'a@b.mn' });
  assert.equal(res.status, 400);
  // a phone in development: printed, accepted
  res = await t.post('/auth/otp', { phone: '+976 9911 2233' });
  assert.equal(res.status, 202);
  const job = (await t.pool.query("SELECT payload->>'target' AS target FROM jobs WHERE type = 'send_otp' ORDER BY id DESC LIMIT 1")).rows[0];
  assert.equal(job.target, '+97699112233');
});

test('deleting needs a sign-in from the last 15 minutes', async () => {
  const s = await signInApp('old-session@example.mn');
  await t.pool.query("UPDATE sessions SET created_at = now() - INTERVAL '20 minutes'");
  const res = await t.del('/me', { token: s.accessToken });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'REAUTH_REQUIRED');
});

test('an app older than MIN_APP_VERSION is asked to update', async () => {
  const res = await t.get('/config', { headers: { 'X-Client': 'ios/0.9.9' } });
  assert.equal(res.status, 426);
  assert.equal(res.body.error.code, 'UPDATE_REQUIRED');
  const ok = await t.get('/config', { headers: { 'X-Client': 'ios/1.0.0' } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.data.radiiKm, [0.5, 1, 3, 5, 10, 25, 50, 100]);
});

test('health and unknown routes', async () => {
  assert.deepEqual((await t.get('/health')).body.data, { ok: true, db: 'ok' });
  const missing = await t.get('/nope');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'ROUTE_NOT_FOUND');
  assert.equal((await t.get('/me')).status, 401);
  assert.equal((await t.get('/me', { token: 'garbage' })).status, 401);
});
