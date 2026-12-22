'use client';
/** In-site notifications (PLAN §4.6), newest first; opening the screen marks them read. */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { formatAgo } from '@/lib/format';
import { getNotifications, markRead } from '@/lib/listings';
import { useSession } from '@/lib/session';
import type { Notification } from '@/lib/types';
import { announceUnread } from './unread';
import s from './NotificationsView.module.css';

export default function NotificationsView() {
  const { status } = useSession();
  const [items, setItems] = useState<Notification[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback((cursor: string | null) => getNotifications(cursor)
    .then((page) => {
      setFailed(false);
      setItems((old) => (cursor && old ? [...old, ...page.data] : page.data));
      setNext(page.next);
      if (!cursor && page.data.some((n) => !n.read)) return markRead().then(() => announceUnread(0));
      return undefined;
    })
    .catch(() => setFailed(true)), []);
  useEffect(() => { if (status === 'signed-in') void load(null); }, [status, load]);

  if (status === 'unknown') return <Loading />;
  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href="/login?next=/notifications">Нэвтрэх</ButtonLink>} />;
  if (failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={() => void load(null)} />;
  if (!items) return <Loading />;

  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.heading}>Мэдэгдэл</h1>
        <span className={s.headLinks}>
          <Link href="/offers" className={s.settings}>Саналууд</Link>
          <Link href="/profile/settings" className={s.settings}>Тохиргоо</Link>
        </span>
      </div>
      {items.length === 0 ? (
        <Empty title="Мэдэгдэл алга">«Таалагдсан» хэсэгт хайж байгаа зүйлээ бичвэл тохирох зар гармагц энд мэдэгдэнэ.</Empty>
      ) : (
        <ul className={s.list}>
          {items.map((n) => (
            <li key={n.id}>
              <Link href={n.link} className={`${s.item} ${n.read ? '' : s.unread}`}>
                <strong>{n.title}</strong>
                {n.body && <span>{n.body}</span>}
                <small>{formatAgo(n.createdAt)}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {next && <Button variant="ghost" onClick={() => void load(next)}>Цааш үзэх</Button>}
    </div>
  );
}
