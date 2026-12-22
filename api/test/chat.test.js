/**
 * Chat (PLAN §6.5, §4.7): messages through REST, signals through the socket, a retry never doubles, a reconnect
 * catches up with ?after, chat pictures are private and go after 30 days, one notification until read.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const WebSocket = require('ws');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');

let t;
const u = {};
let conv;
let listingId;

const photo = (w = 400, h = 300) => sharp({ create: { width: w, height: h, channels: 3, background: '#36a' } })
  .jpeg().withExif({ IFD0: { Copyright: 'x' } }).toBuffer();

const say = (who, id, body, clientId = crypto.randomUUID()) => t.post(`/conversations/${id}/messages`, { clientId, body }, { token: who.token });

/** A socket for `who`, with the events it receives. */
const connect = async (who, origin = t.ORIGIN) => {
  const ticket = (await t.post('/ws-ticket', {}, { token: who.token })).body.data.ticket;
  const ws = new WebSocket(`${t.wsUrl}?ticket=${ticket}`, { headers: { Origin: origin } });
  const events = [];
  ws.on('message', (raw) => events.push(JSON.parse(String(raw))));
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const waitFor = async (pred) => {
    for (let i = 0; i < 100; i += 1) {
      const hit = events.find(pred);
      if (hit) return hit;
      await new Promise((r) => { setTimeout(r, 20); });
    }
    throw new Error('no such event');
  };
  return { ws, events, waitFor, ticket };
};

test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
  const run = crypto.randomBytes(3).toString('hex');
  for (const name of ['seller', 'asker', 'other']) u[name] = await t.signIn(`${name}-${run}@chat.mn`);
  let furniture;
  for (const root of (await t.get('/categories')).body.data) for (const c of root.children) if (c.slug === 'home-furniture') furniture = Number(c.id);
  const img = await t.upload(await photo(), u.seller.token);
  const res = await t.post('/listings', {
    title: 'Ширээ', categoryId: furniture, condition: 'used', place: { lat: 47.918, lng: 106.917 },
    imageIds: [img.body.data.id], publish: true, way: 'swap',
  }, { token: u.seller.token });
  listingId = res.body.data.id;
});
test.after(async () => { await t.stop(); });

test('a buyer opens a chat; messages go both ways; a retry with the same clientId is one message', async () => {
  const own = await t.post(`/listings/${listingId}/conversation`, {}, { token: u.seller.token });
  assert.equal(own.body.error.code, 'OWN_LISTING');
  const opened = await t.post(`/listings/${listingId}/conversation`, {}, { token: u.asker.token });
  assert.equal(opened.status, 200);
  conv = opened.body.data;
  assert.equal(conv.role, 'buyer');
  assert.equal(conv.listing.title, 'Ширээ');
  assert.equal((await t.post(`/listings/${listingId}/conversation`, {}, { token: u.asker.token })).body.data.id, conv.id);

  const clientId = crypto.randomUUID();
  const first = await say(u.asker, conv.id, 'Сайн байна уу?', clientId);
  assert.equal(first.status, 201);
  const again = await say(u.asker, conv.id, 'Сайн байна уу?', clientId);
  assert.equal(again.status, 200);
  assert.equal(again.body.data.id, first.body.data.id);
  await say(u.seller, conv.id, 'Сайн, байгаа шүү');

  const page = (await t.get(`/conversations/${conv.id}/messages`, { token: u.seller.token })).body.data;
  assert.deepEqual(page.map((m) => m.body), ['Сайн байна уу?', 'Сайн, байгаа шүү']);
  const stranger = await t.get(`/conversations/${conv.id}/messages`, { token: u.other.token });
  assert.equal(stranger.status, 404);
  assert.equal((await say(u.other, conv.id, 'hi')).status, 404);
});

test('unread counts, the read mark, and one notification per chat until it is read', async () => {
  // replying counts as having read: the seller has nothing unread, the asker has the reply
  const sellers = (await t.get('/conversations', { token: u.seller.token })).body.data;
  assert.deepEqual([sellers[0].id, sellers[0].unread, sellers[0].lastMessage.mine], [conv.id, 0, true]);
  const askers = (await t.get('/conversations', { token: u.asker.token })).body.data;
  assert.deepEqual([askers[0].unread, askers[0].lastMessage.mine], [1, false]);
  assert.equal((await t.get('/conversations/unread', { token: u.asker.token })).body.data.unread, 1);

  const messageNotes = async () => (await t.get('/notifications', { token: u.seller.token })).body.data.filter((n) => n.type === 'message');
  const start = (await messageNotes()).length;   // the first «Сайн байна уу?» made one
  await say(u.asker, conv.id, 'Хэзээ уулзах вэ?');
  await say(u.asker, conv.id, 'Маргааш болох уу?');
  assert.equal((await t.get('/conversations/unread', { token: u.seller.token })).body.data.unread, 2);
  const notes = await messageNotes();
  assert.equal(notes.length, start + 1, 'one notification while unread');
  assert.match(notes[0].title, /Хэзээ уулзах вэ\?/);
  assert.equal(notes[0].link, `/chat/${conv.id}`);

  const last = (await t.get(`/conversations/${conv.id}/messages`, { token: u.seller.token })).body.data.at(-1);
  const read = await t.post(`/conversations/${conv.id}/read`, { upTo: last.id }, { token: u.seller.token });
  assert.equal(read.body.data.readId, last.id);
  assert.equal((await t.get('/conversations/unread', { token: u.seller.token })).body.data.unread, 0);
  // read past the end is held at the last message
  const far = await t.post(`/conversations/${conv.id}/read`, { upTo: String(Number(last.id) + 1000) }, { token: u.seller.token });
  assert.equal(far.body.data.readId, last.id);
  await say(u.asker, conv.id, 'Хариу хүлээж байна');
  assert.equal((await messageNotes()).length, start + 2, 'a new notification after reading');
});

test('the socket: a ticket once, the site origin only; signals for messages and reads; catch-up with ?after', async () => {
  const seller = await connect(u.seller);
  await seller.waitFor((e) => e.type === 'hello');
  // the ticket is spent
  const reuse = new WebSocket(`${t.wsUrl}?ticket=${seller.ticket}`, { headers: { Origin: t.ORIGIN } });
  const refused = await new Promise((resolve) => { reuse.on('unexpected-response', (_req, res) => resolve(res.statusCode)); reuse.on('error', () => {}); });
  assert.equal(refused, 401);
  const ticket = (await t.post('/ws-ticket', {}, { token: u.seller.token })).body.data.ticket;
  const foreign = new WebSocket(`${t.wsUrl}?ticket=${ticket}`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(await new Promise((resolve) => { foreign.on('unexpected-response', (_req, res) => resolve(res.statusCode)); foreign.on('error', () => {}); }), 403);

  const sent = await say(u.asker, conv.id, 'Сокетоор ирэх үү?');
  const signal = await seller.waitFor((e) => e.type === 'message' && e.message.id === sent.body.data.id);
  assert.equal(signal.conversationId, conv.id);
  assert.equal(signal.message.body, 'Сокетоор ирэх үү?');

  const asker = await connect(u.asker);
  await t.post(`/conversations/${conv.id}/read`, { upTo: sent.body.data.id }, { token: u.seller.token });
  const read = await asker.waitFor((e) => e.type === 'read');
  assert.equal(read.readId, sent.body.data.id);

  // the seller looks at this chat: no notification for the next message
  seller.ws.send(JSON.stringify({ type: 'focus', conversationId: conv.id }));
  await new Promise((r) => { setTimeout(r, 50); });
  const before = (await t.get('/notifications', { token: u.seller.token })).body.data.length;
  await say(u.asker, conv.id, 'Харж байна уу?');
  assert.equal((await t.get('/notifications', { token: u.seller.token })).body.data.length, before);

  // away and back: what was missed comes with ?after
  seller.ws.close();
  const missed = await say(u.asker, conv.id, 'Байхгүй үед');
  const caught = (await t.get(`/conversations/${conv.id}/messages?after=${sent.body.data.id}`, { token: u.seller.token })).body.data;
  assert.equal(caught.at(-1).id, missed.body.data.id);
  assert.ok(caught.every((m) => Number(m.id) > Number(sent.body.data.id)));
  asker.ws.close();
});

test('a chat picture: no metadata, only the two people see it, gone after 30 days', async () => {
  const form = new FormData();
  form.append('clientId', crypto.randomUUID());
  form.append('file', new Blob([await photo(1600, 900)]), 'a.jpg');
  const res = await fetch(`${t.base}/conversations/${conv.id}/images`, { method: 'POST', headers: { Authorization: `Bearer ${u.asker.token}` }, body: form });
  const body = await res.json();
  assert.equal(res.status, 201, JSON.stringify(body));
  const msg = body.data;
  assert.equal(msg.type, 'image');
  assert.equal(msg.image.width, 1280);
  assert.ok(!msg.image.large.startsWith('/files'), 'not a public address');

  const fetchAs = (who, url) => fetch(`${t.base.replace('/api/v1', '')}${url}`, { headers: who ? { Authorization: `Bearer ${who.token}` } : {} });
  const seen = await fetchAs(u.seller, msg.image.large);
  assert.equal(seen.status, 200);
  const meta = await sharp(Buffer.from(await seen.arrayBuffer())).metadata();
  assert.deepEqual([meta.format, meta.exif], ['webp', undefined]);
  assert.equal((await fetchAs(u.other, msg.image.large)).status, 404);
  assert.equal((await fetchAs(null, msg.image.large)).status, 401);
  const publicDir = path.join(t.filesDir, 'public', 'chat');
  assert.equal(fs.existsSync(publicDir), false, 'nothing under the public folder');

  await t.pool.query("UPDATE messages SET created_at = now() - INTERVAL '31 days' WHERE id = $1", [msg.id]);
  const removed = await require('../jobs/chat_images_cleanup')({}, { client: t.pool });
  assert.equal(removed.removed, 1);
  const gone = await fetchAs(u.seller, msg.image.large);
  assert.equal(gone.status, 410);
  const row = (await t.get(`/conversations/${conv.id}/messages`, { token: u.seller.token })).body.data.find((m) => m.id === msg.id);
  assert.deepEqual([row.image, row.imageExpired], [null, true]);
});
