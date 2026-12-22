'use client';
/**
 * All my chats (/chat), latest first, with what was said last and how many lines wait unread.
 * A socket signal reads the list again.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { formatAgo } from '@/lib/format';
import { listChats } from '@/lib/offers';
import { onRealtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import type { Conversation } from '@/lib/types';
import s from './Chat.module.css';

type Result = { items: Conversation[]; next: string | null; failed: boolean };

export default function ChatList() {
  const { status } = useSession();
  const [result, setResult] = useState<Result | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback((cursor: string | null) => listChats(cursor)
    .then((p) => setResult((old) => ({ items: cursor && old ? [...old.items, ...p.data] : p.data, next: p.next, failed: false })))
    .catch(() => setResult({ items: [], next: null, failed: true })), []);

  useEffect(() => { if (status === 'signed-in') void load(null); }, [status, load, tick]);
  useEffect(() => onRealtime((e) => { if (e.type === 'message' || e.type === 'read' || e.type === 'reconnected') setTick((n) => n + 1); }), []);

  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href="/login?next=/chat">Нэвтрэх</ButtonLink>}>Чат нэвтэрсэн үед харагдана.</Empty>;
  if (!result) return <Loading />;
  if (result.failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={() => load(null)} />;

  return (
    <section className={s.page}>
      <div className={s.listHead}>
        <h1 className={s.heading}>Чат</h1>
        <Link href="/notifications">Мэдэгдэл →</Link>
      </div>
      {result.items.length === 0 ? (
        <Empty title="Яриа алга" action={<ButtonLink href="/">Зар үзэх</ButtonLink>}>Зарын хуудсан дээрх «Бичих»-ээр эхэлнэ.</Empty>
      ) : (
        <>
          <ul className={s.list}>
            {result.items.map((c) => (
              <li key={c.id}>
                <Link href={`/chat/${c.id}`} className={s.row}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.listing.image ? <img src={c.listing.image} alt="" width={56} height={56} /> : <span className={s.noImg} aria-hidden />}
                  <span className={s.rowText}>
                    <strong>{c.other.displayName || 'Нэргүй'}</strong>
                    <small>{c.listing.title}</small>
                    <span className={c.unread ? s.unreadText : undefined}>
                      {c.lastMessage ? `${c.lastMessage.mine ? 'Та: ' : ''}${c.lastMessage.text}` : 'Мессеж алга'}
                    </span>
                  </span>
                  <span className={s.rowSide}>
                    <small>{formatAgo(c.lastMessageAt)}</small>
                    {c.unread > 0 && <span className={s.count} aria-label={`${c.unread} уншаагүй`}>{c.unread > 99 ? '99+' : c.unread}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {result.next && <Button variant="secondary" onClick={() => load(result.next)}>Цааш үзэх</Button>}
        </>
      )}
    </section>
  );
}
