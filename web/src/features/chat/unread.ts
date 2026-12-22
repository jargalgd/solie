'use client';
/**
 * Unread chat messages for the «Чат» menu item: read when the session starts, again on every socket signal
 * (a little later, so a burst of messages is one call), and every two minutes as a fallback.
 * RealtimeBoot keeps the socket open while signed in.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { chatUnread } from '@/lib/offers';
import { onRealtime, setRealtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';

let count = 0;
const listeners = new Set<() => void>();
const announce = (n: number) => { count = n; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

let pending: ReturnType<typeof setTimeout> | null = null;
/** Asks the API again soon (screens call it after marking a chat read). */
export const refreshChatUnread = () => {
  if (pending) return;
  pending = setTimeout(() => { pending = null; chatUnread().then(announce).catch(() => {}); }, 400);
};

/** Mounted once (AppShell): the socket and the count follow the session. */
export function RealtimeBoot() {
  const { status } = useSession();
  useEffect(() => {
    if (status !== 'signed-in') { setRealtime(false); announce(0); return undefined; }
    setRealtime(true);
    refreshChatUnread();
    const off = onRealtime((e) => { if (e.type === 'message' || e.type === 'read' || e.type === 'reconnected') refreshChatUnread(); });
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refreshChatUnread(); }, 120000);
    return () => { off(); clearInterval(timer); };
  }, [status]);
  return null;
}

export const useChatUnread = () => useSyncExternalStore(subscribe, () => count, () => 0);
