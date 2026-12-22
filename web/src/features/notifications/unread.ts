/**
 * The unread count for the header bell: read once when the session starts and every two minutes while the tab is
 * visible (WebSocket signals come in phase 3); the notifications screen sets it to 0.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { unreadCount } from '@/lib/listings';
import { useSession } from '@/lib/session';

let count = 0;
const listeners = new Set<() => void>();
export const announceUnread = (n: number) => { count = n; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useUnread = () => {
  const { status } = useSession();
  useEffect(() => {
    if (status !== 'signed-in') { announceUnread(0); return undefined; }
    const read = () => { if (document.visibilityState === 'visible') unreadCount().then(announceUnread).catch(() => {}); };
    read();
    const timer = setInterval(read, 120000);
    document.addEventListener('visibilitychange', read);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', read); };
  }, [status]);
  return useSyncExternalStore(subscribe, () => count, () => 0);
};
