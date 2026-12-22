/**
 * The chat socket (PLAN §6.5), one per tab while signed in. It only carries signals; screens fetch what they need.
 * A one-use ticket opens it (the access token never goes into a URL). When it drops it comes back with growing
 * pauses (1 s … 30 s), and tells its listeners «reconnected» so an open chat fetches what it missed (?after=).
 */
import { wsTicket } from './offers';
import type { Message, OfferStatus } from './types';

export type RealtimeEvent =
  | { type: 'message'; conversationId: string; message: Message }
  | { type: 'read'; conversationId: string; readId: string; by: string }
  | { type: 'offer'; offerId: string; conversationId: string | null; status: OfferStatus }
  | { type: 'reconnected' };

type Listener = (event: RealtimeEvent) => void;

const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let wanted = false;
let attempt = 0;
let retry: ReturnType<typeof setTimeout> | null = null;
let focus: string | null = null;
let everOpened = false;

const urlOf = (ticket: string) => {
  const base = process.env.NEXT_PUBLIC_WS_URL
    || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/v1/ws`;
  return `${base}?ticket=${encodeURIComponent(ticket)}`;
};

const emit = (event: RealtimeEvent) => listeners.forEach((l) => l(event));

const sendFocus = () => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'focus', conversationId: focus }));
};

const schedule = () => {
  if (!wanted || retry) return;
  const delay = Math.min(30000, 1000 * 2 ** attempt);
  attempt += 1;
  retry = setTimeout(() => { retry = null; void open(); }, delay);
};

const open = async () => {
  if (!wanted || socket) return;
  let ticket: string;
  try {
    ticket = (await wsTicket()).ticket;
  } catch {
    schedule();
    return;
  }
  if (!wanted) return;
  const ws = new WebSocket(urlOf(ticket));
  socket = ws;
  ws.onopen = () => {
    attempt = 0;
    sendFocus();
    if (everOpened) emit({ type: 'reconnected' });
    everOpened = true;
  };
  ws.onmessage = (e) => {
    try {
      const event = JSON.parse(String(e.data));
      if (event?.type === 'message' || event?.type === 'read' || event?.type === 'offer') emit(event as RealtimeEvent);
    } catch { /* not ours */ }
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    schedule();
  };
  ws.onerror = () => ws.close();
};

/** On while signed in, off when signed out. */
export const setRealtime = (on: boolean) => {
  wanted = on;
  if (on) { void open(); return; }
  if (retry) { clearTimeout(retry); retry = null; }
  attempt = 0;
  everOpened = false;
  socket?.close();
  socket = null;
};

export const onRealtime = (listener: Listener) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** The chat shown on screen (no notification for it while open), or null. */
export const setChatFocus = (conversationId: string | null) => {
  focus = conversationId;
  sendFocus();
};
