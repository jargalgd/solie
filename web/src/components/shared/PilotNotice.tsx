'use client';
/** A short line on the listing form while the pilot runs (PLAN §13 phase 6): where (and in what) listings can go up. */
import { useEffect, useState } from 'react';
import { getConfig, pilotText, type Pilot } from '@/lib/config';

export default function PilotNotice({ className }: { className?: string }) {
  const [pilot, setPilot] = useState<Pilot>(null);
  useEffect(() => {
    let live = true;
    void getConfig().then((c) => { if (live && c) setPilot(c.pilot); });
    return () => { live = false; };
  }, []);
  const text = pilotText(pilot);
  if (!text) return null;
  const scope = [text.where, text.what].filter(Boolean).join(' · ');
  return (
    <p className={className} role="note">
      Туршилтын үед зар зөвхөн <strong>{scope}</strong>-д тавигдана{text.what ? '. Үнэгүй өгөх бол бүх ангилалд болно' : ''}.
    </p>
  );
}
