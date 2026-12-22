'use client';
/**
 * One line of a chat: a bubble (text or picture), an offer card, or a system line. Pictures are private: they
 * are fetched with the token and shown from memory (an <img src> could not send it).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sheet } from '@/components/ui/Sheet';
import { formatAgo } from '@/lib/format';
import { termsLine } from '@/lib/offerText';
import { authBlob } from '@/lib/session';
import { OFFER_KIND_LABEL, OFFER_STATUS_LABEL, type Message } from '@/lib/types';
import s from './Chat.module.css';

export type ChatLine = Message & { sending?: boolean; failed?: boolean };

/** A private picture by its API address; null while loading or when it could not be read. */
const usePrivateImage = (path: string | null) => {
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return undefined;
    let url: string | null = null;
    let live = true;
    authBlob(path).then((blob) => {
      url = URL.createObjectURL(blob);
      if (live) setState({ path, url }); else URL.revokeObjectURL(url);
    }).catch(() => { if (live) setState({ path, url: null }); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [path]);
  return state?.path === path ? state : null;
};

function ChatImage({ image }: { image: NonNullable<Message['image']> }) {
  const thumb = usePrivateImage(image.thumb);
  const [open, setOpen] = useState(false);
  const large = usePrivateImage(open ? image.large : null);
  const ratio = image.width && image.height ? image.width / image.height : 4 / 3;
  return (
    <>
      <button type="button" className={s.imageButton} onClick={() => setOpen(true)} aria-label="Зургийг томоор үзэх" style={{ aspectRatio: String(ratio) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb?.url ? <img src={thumb.url} alt="Чатын зураг" /> : <span className={s.imageWait}>{thumb ? 'Зургийг уншиж чадсангүй' : '…'}</span>}
      </button>
      {open && (
        <Sheet title="Зураг" onClose={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {large?.url ? <img className={s.largeImage} src={large.url} alt="Чатын зураг" /> : <p>Ачаалж байна…</p>}
        </Sheet>
      )}
    </>
  );
}

type Props = { line: ChatLine; meId: string | undefined; seen: boolean; onRetry: (line: ChatLine) => void };

export default function MessageItem({ line, meId, seen, onRetry }: Props) {
  if (line.type === 'system') return <li className={s.system}>{line.body}</li>;
  const mine = line.senderId === meId;
  if (line.type === 'offer' && line.offer) {
    const o = line.offer;
    return (
      <li className={`${s.line} ${mine ? s.mine : ''}`}>
        <Link href={`/offers/${o.id}`} className={s.offerCard}>
          <strong>{OFFER_KIND_LABEL[o.kind]}</strong>
          <span>{termsLine(o, meId)}</span>
          <small>{OFFER_STATUS_LABEL[o.status]} · дэлгэрэнгүй</small>
        </Link>
        {line.body && <p className={s.bubble}>{line.body}</p>}
      </li>
    );
  }
  return (
    <li className={`${s.line} ${mine ? s.mine : ''}`}>
      {line.type === 'image'
        ? line.image ? <ChatImage image={line.image} />
          : <p className={`${s.bubble} ${s.expired}`}>{line.sending || line.failed ? 'Зураг' : 'Зургийн хугацаа дууссан'}</p>
        : <p className={s.bubble}>{line.body}</p>}
      <span className={s.time}>
        {line.failed
          ? <button type="button" className={s.retry} onClick={() => onRetry(line)}>Илгээгдсэнгүй · дахин</button>
          : line.sending ? 'Илгээж байна…' : `${formatAgo(line.createdAt)}${mine && seen ? ' · Уншсан' : ''}`}
      </span>
    </li>
  );
}
