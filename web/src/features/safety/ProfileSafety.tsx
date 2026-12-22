'use client';
/** On someone else's profile, for a signed-in reader: report or block (the server page cannot know the reader). */
import { useEffect, useState } from 'react';
import { getUserAs } from '@/lib/safety';
import { useSession } from '@/lib/session';
import SafetyActions from './SafetyActions';

export default function ProfileSafety({ userId, name }: { userId: string; name: string }) {
  const { status, user } = useSession();
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const signedIn = status === 'signed-in' && user && user.id !== userId;

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    getUserAs(userId)
      .then((u) => { if (live) setBlocked(Boolean(u.isBlocked)); })
      .catch(() => { if (live) setBlocked(null); });
    return () => { live = false; };
  }, [signedIn, userId]);

  if (!signedIn || blocked === null) return null;
  return <SafetyActions userId={userId} name={name} isBlocked={blocked} report={{ type: 'user', id: userId }} onBlockedChange={setBlocked} />;
}
