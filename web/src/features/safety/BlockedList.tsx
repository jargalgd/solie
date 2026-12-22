'use client';
/** Settings: the people I blocked, each with «Цуцлах». */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Loading } from '@/components/ui/StateView';
import { appToast, toastError } from '@/lib/appToast';
import { listBlocked, unblockUser, type Blocked } from '@/lib/safety';
import s from './Safety.module.css';

export default function BlockedList({ sectionClass, headingClass }: { sectionClass: string; headingClass: string }) {
  const [items, setItems] = useState<Blocked[] | null>(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let live = true;
    listBlocked()
      .then((p) => { if (live) setItems(p.data); })
      .catch((e: unknown) => { if (live) { setItems([]); toastError(e); } });
    return () => { live = false; };
  }, []);

  const lift = (id: string) => {
    setBusy(id);
    unblockUser(id)
      .then(() => { setItems((old) => (old || []).filter((b) => b.user.id !== id)); appToast('Блокыг цуцаллаа'); })
      .catch(toastError)
      .finally(() => setBusy(''));
  };

  return (
    <section className={sectionClass} aria-labelledby="blocked">
      <h2 id="blocked" className={headingClass}>Блоклосон хэрэглэгч</h2>
      {items === null ? <Loading /> : items.length === 0 ? <p className={s.lead}>Хоосон байна.</p> : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {items.map((b) => (
            <li key={b.user.id} className={s.blockedRow}>
              <span>{b.user.displayName || 'Нэргүй'}</span>
              <Button variant="ghost" loading={busy === b.user.id} onClick={() => lift(b.user.id)}>Цуцлах</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
