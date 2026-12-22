'use client';
/** Starts the server clock and re-renders once it answers. Copied from Webmix src/lib/useServerClock.ts. */
import { useEffect, useSyncExternalStore } from 'react';
import { onServerClock, serverClockVersion, syncServerClock } from './serverClock';

export const useServerClock = (): number => {
  const version = useSyncExternalStore(onServerClock, serverClockVersion, () => 0);
  useEffect(() => { void syncServerClock(); }, []);
  return version;
};
