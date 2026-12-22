/**
 * The WebSocket (PLAN §6.5). A client first takes a 30-second, one-use ticket (POST /ws-ticket, signed in), then
 * opens /api/v1/ws?ticket=…: the access token never goes into a URL (URLs end up in logs). The socket only carries
 * signals; after a reconnect the client fetches what it missed with ?after=<last id>.
 *
 * From the client: { type: 'focus', conversationId | null } (the open chat screen) · { type: 'ping' }.
 */
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { env } = require('../../config/env');
const hub = require('./hub');

const PATH = '/api/v1/ws';
const TICKET_MS = 30 * 1000;
const HEARTBEAT_MS = 30 * 1000;

const tickets = new Map();   // ticket → { userId, expires }

const issueTicket = (userId) => {
  const nowMs = Date.now();
  for (const [key, value] of tickets) if (value.expires <= nowMs) tickets.delete(key);
  const ticket = crypto.randomBytes(24).toString('base64url');
  tickets.set(ticket, { userId: String(userId), expires: nowMs + TICKET_MS });
  return { ticket, expiresIn: TICKET_MS / 1000 };
};

/** The user of a ticket, once; null when unknown or old. */
const takeTicket = (ticket) => {
  const entry = tickets.get(String(ticket || ''));
  if (!entry) return null;
  tickets.delete(ticket);
  return entry.expires > Date.now() ? entry.userId : null;
};

const refuse = (socket, status, text) => {
  socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
};

/** Joins the socket server to an http server (index.js, and the tests). Returns { close }. */
const attachRealtime = (server) => {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== PATH) return refuse(socket, 404, 'Not Found');
    // a browser always sends Origin: only the site itself; the app sends none
    const origin = req.headers.origin;
    if (origin && origin !== env().appOrigin) return refuse(socket, 403, 'Forbidden');
    const userId = takeTicket(url.searchParams.get('ticket'));
    if (!userId) return refuse(socket, 401, 'Unauthorized');
    return wss.handleUpgrade(req, socket, head, (ws) => {
      const entry = hub.add(userId, ws);
      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });
      ws.on('message', (raw) => {
        let msg;
        try { msg = JSON.parse(String(raw)); } catch { return; }
        if (msg?.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
        if (msg?.type === 'focus') entry.focus = /^\d{1,18}$/.test(String(msg.conversationId ?? '')) ? String(msg.conversationId) : null;
      });
      ws.on('close', () => hub.remove(userId, entry));
      ws.on('error', () => hub.remove(userId, entry));
      ws.send(JSON.stringify({ type: 'hello' }));
    });
  });

  // a socket that stopped answering (a phone that went into a tunnel) is dropped
  const timer = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  timer.unref();

  return {
    close: () => {
      clearInterval(timer);
      hub.closeAll();
      wss.close();
    },
  };
};

module.exports = { attachRealtime, issueTicket, takeTicket, PATH };
