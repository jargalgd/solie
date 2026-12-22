'use client';
/** Restores the session once per page load (a refresh call only when this browser was signed in). */
import { useEffect } from 'react';
import { restoreSession } from '@/lib/session';

export default function SessionBoot() {
  useEffect(() => { void restoreSession(); }, []);
  return null;
}
