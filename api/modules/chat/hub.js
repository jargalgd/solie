/**
 * Who is connected right now, and a way to signal them (PLAN §6.5: the socket only carries signals; messages are
 * written through REST first). One API process holds all sockets: the hub lives in memory. A second API process
 * would need PostgreSQL LISTEN / NOTIFY between them; one is enough for the pilot (PLAN §11).
 *
 * Events: { type: 'message', conversationId, message } · { type: 'read', conversationId, readId, by }
 *         { type: 'offer', offerId, conversationId, status }
 */
const sockets = new Map();   // userId → Set<{ ws, focus }>

const add = (userId, ws) => {
  const key = String(userId);
  const entry = { ws, focus: null };
  if (!sockets.has(key)) sockets.set(key, new Set());
  sockets.get(key).add(entry);
  return entry;
};

const remove = (userId, entry) => {
  const key = String(userId);
  const set = sockets.get(key);
  if (!set) return;
  set.delete(entry);
  if (!set.size) sockets.delete(key);
};

const send = (userId, event) => {
  const set = sockets.get(String(userId));
  if (!set) return 0;
  const text = JSON.stringify(event);
  let sent = 0;
  for (const { ws } of set) {
    if (ws.readyState === 1) { ws.send(text); sent += 1; }
  }
  return sent;
};

/** True when one of the person's open screens shows this conversation (then no notification is made). */
const isViewing = (userId, conversationId) => {
  const set = sockets.get(String(userId));
  if (!set) return false;
  for (const entry of set) if (entry.focus === String(conversationId)) return true;
  return false;
};

/** Signals collected inside a transaction, sent only after it committed. */
const later = () => {
  const queue = [];
  return {
    push: (userId, event) => queue.push([userId, event]),
    flush: () => { for (const [userId, event] of queue.splice(0)) send(userId, event); },
  };
};

const count = () => [...sockets.values()].reduce((n, set) => n + set.size, 0);

const closeAll = () => {
  for (const set of sockets.values()) for (const { ws } of set) ws.close(1001, 'server closing');
  sockets.clear();
};

module.exports = { add, remove, send, isViewing, later, count, closeAll };
