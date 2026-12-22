/**
 * One test API: a fresh database (migrated), the app on a random port, a fake mail outbox, and helpers to call it.
 *   const t = await startTestApi();  … t.post('/auth/otp', { email }) …  await t.stop();
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { startPgServer } = require('./pgserver');

const ORIGIN = 'http://localhost:3100';

const startTestApi = async () => {
  const pg = await startPgServer();
  const filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'solie-files-'));
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: pg.url,
    DB_POOL_MAX: process.env.TEST_DATABASE_URL ? '10' : '1',   // PGlite is one session; a real server takes many
    JWT_SECRET: 'test-secret-test-secret-test-secret-0123456789',
    APP_ORIGIN: ORIGIN,
    COOKIE_SECURE: 'true',
    MIN_APP_VERSION: '1.0.0',
    RATE_LIMIT_DISABLED: 'true',
    SMTP_HOST: '',
    SMS_API_URL: '',
    FILES_DIR: filesDir,
    // no pilot limit unless a test sets one (test/pilot.test.js)
    PILOT_REGION_CODES: '',
    PILOT_CATEGORY_SLUGS: '',
  });
  require('../../config/env').env({ reload: true });
  require('../../core/logger').setQuiet(true);

  const { getPool, closePool } = require('../../config/db');
  const { runMigrations } = require('../../core/migrations');
  const pool = getPool();
  const client = await pool.connect();
  try {
    await runMigrations(client);
    // a real test database outlives a run: start without the last run's queued jobs and sign-in codes
    // (the codes count to the per-address limits, so a few runs in an hour would be refused)
    if (process.env.TEST_DATABASE_URL) {
      await client.query("DELETE FROM jobs WHERE status IN ('queued','running')");
      await client.query('DELETE FROM otps');
    }
  } finally { client.release(); }

  const outbox = [];
  require('../../core/mailer').setTransportForTests({ sendMail: async (message) => { outbox.push(message); return {}; } });

  const { createApp } = require('../../app');
  const server = http.createServer(createApp());
  const realtime = require('../../modules/chat/realtime').attachRealtime(server);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  /** fetch → { status, body, headers, cookie } ; opts: { token, origin, cookie, headers } */
  const call = async (method, path, body, opts = {}) => {
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.origin) headers.Origin = opts.origin;
    if (opts.cookie) headers.Cookie = opts.cookie;
    const res = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    const setCookie = res.headers.getSetCookie();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers, setCookie };
  };

  const { runOnce } = require('../../core/worker');
  const handlers = require('../../jobs');
  /** Runs the worker until no job is due (codes get "sent" to the outbox). */
  const drainJobs = async () => {
    for (let i = 0; i < 10; i += 1) {
      const result = await runOnce(pool, { handlers, schedule: false });
      if (!result.claimed) return;
    }
  };

  /** Requests a code to an e-mail, lets the worker send it, and reads it from the outbox. */
  const emailCode = async (email, opts = {}) => {
    // as if a couple of minutes passed since the last code (the one-a-minute limit has its own test)
    await pool.query("UPDATE otps SET created_at = created_at - INTERVAL '2 minutes' WHERE target = $1", [email.toLowerCase()]);
    const res = await call('POST', '/auth/otp', { email }, opts);
    if (res.status !== 202) throw new Error(`otp ${res.status} ${JSON.stringify(res.body)}`);
    await drainJobs();
    const message = [...outbox].reverse().find((m) => m.to === email.toLowerCase());
    const code = /(\d{6})/.exec(message?.text || '')?.[1];
    if (!code) throw new Error(`no code mailed to ${email}`);
    return code;
  };

  /** Signs in app style (body tokens) → { accessToken, user }. */
  const signIn = async (email) => {
    const code = await emailCode(email);
    const res = await call('POST', '/auth/verify', { email, code, client: 'ios' });
    if (res.status !== 200) throw new Error(`verify ${res.status}`);
    return { token: res.body.data.accessToken, user: res.body.data.user };
  };

  /** Uploads one picture (a Buffer) → the answer. */
  const upload = async (buffer, token, name = 'photo.jpg') => {
    const form = new FormData();
    form.append('file', new Blob([buffer]), name);
    const res = await fetch(`${base}/images`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    return { status: res.status, body: await res.json() };
  };

  return {
    ORIGIN,
    base,
    wsUrl: base.replace(/^http/, 'ws') + '/ws',
    filesDir,
    signIn,
    upload,
    pool,
    outbox,
    call,
    get: (path, opts) => call('GET', path, undefined, opts),
    post: (path, body, opts) => call('POST', path, body ?? {}, opts),
    patch: (path, body, opts) => call('PATCH', path, body, opts),
    del: (path, opts) => call('DELETE', path, undefined, opts),
    drainJobs,
    emailCode,
    stop: async () => {
      realtime.close();
      await new Promise((resolve) => { server.close(resolve); });
      await closePool();
      await pg.stop();
      fs.rmSync(filesDir, { recursive: true, force: true });
    },
  };
};

/** "solie_rt=…" out of a Set-Cookie list (the value only, ready for a Cookie header); null when not set. */
const refreshCookie = (setCookie) => {
  const line = (setCookie || []).find((c) => c.startsWith('solie_rt='));
  if (!line) return null;
  const pair = line.split(';')[0];
  return pair === 'solie_rt=' ? '' : pair;
};

module.exports = { startTestApi, refreshCookie, ORIGIN };
