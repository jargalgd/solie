'use client';
/**
 * One chat (/chat/[id], PLAN §6.5). Messages go through REST with a clientId (a retry is the same message), the
 * socket brings the other side's lines and read marks; after a reconnect the missed ones come with ?after=.
 * While this screen is open the API makes no notification for it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ImagePlus, SendHorizontal } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { appToast, toastError } from '@/lib/appToast';
import { STATUS_LABEL } from '@/lib/listingText';
import { newKey } from '@/lib/listings';
import { getChat, markChatRead, messagesAfter, olderMessages, sendChatImage, sendMessage } from '@/lib/offers';
import { onRealtime, setChatFocus } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import type { Conversation } from '@/lib/types';
import OfferSheet from '@/features/offers/OfferSheet';
import SafetyActions from '@/features/safety/SafetyActions';
import { refreshChatUnread } from './unread';
import MessageItem, { type ChatLine } from './MessageItem';
import s from './Chat.module.css';

/** Adds or replaces lines by id (or by clientId for one being sent), keeping id order. */
const merge = (lines: ChatLine[], incoming: ChatLine[]) => {
  const out = [...lines];
  for (const m of incoming) {
    const at = out.findIndex((l) => l.id === m.id || (m.clientId && l.clientId === m.clientId && l.senderId === m.senderId));
    if (at >= 0) out[at] = m; else out.push(m);
  }
  const real = (l: ChatLine) => (l.sending || l.failed ? Number.MAX_SAFE_INTEGER : Number(l.id));
  return out.sort((a, b) => real(a) - real(b));
};

const lastRealId = (lines: ChatLine[]) => [...lines].reverse().find((l) => !l.sending && !l.failed)?.id || '0';

export default function ChatRoom({ id }: { id: string }) {
  const { status, user } = useSession();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [lines, setLines] = useState<ChatLine[] | null>(null);
  const [older, setOlder] = useState<string | null>(null);
  const [failed, setFailed] = useState<'missing' | 'error' | null>(null);
  const [text, setText] = useState('');
  const [offering, setOffering] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const linesRef = useRef<ChatLine[]>([]);
  useEffect(() => { linesRef.current = lines || []; }, [lines]);

  const load = useCallback(() => Promise.all([getChat(id), olderMessages(id)])
    .then(([c, p]) => { setConv(c); setLines((old) => merge(old || [], p.data)); setOlder(p.next); setFailed(null); })
    .catch((e) => setFailed(e instanceof ApiError && e.status === 404 ? 'missing' : 'error')), [id]);

  useEffect(() => {
    if (status !== 'signed-in') return undefined;
    void load();
    setChatFocus(id);
    const onVisible = () => setChatFocus(document.visibilityState === 'visible' ? id : null);
    document.addEventListener('visibilitychange', onVisible);
    const off = onRealtime((e) => {
      if (e.type === 'message' && e.conversationId === id) setLines((old) => merge(old || [], [e.message]));
      if (e.type === 'read' && e.conversationId === id && e.by !== user?.id) setConv((c) => (c ? { ...c, otherReadId: e.readId } : c));
      if (e.type === 'reconnected') {
        messagesAfter(id, lastRealId(linesRef.current)).then((p) => setLines((old) => merge(old || [], p.data))).catch(() => {});
      }
      if (e.type === 'offer' && e.conversationId === id) void load();
    });
    return () => { off(); setChatFocus(null); document.removeEventListener('visibilitychange', onVisible); };
  }, [status, id, load, user?.id]);

  // the newest line in view; the other side's lines are marked read
  const lastId = lines ? lastRealId(lines) : '0';
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
    if (!conv || lastId === '0' || Number(lastId) <= Number(conv.myReadId)) return;
    markChatRead(id, lastId).then(() => refreshChatUnread()).catch(() => {});
  }, [id, lastId, conv]);

  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href={`/login?next=/chat/${id}`}>Нэвтрэх</ButtonLink>} />;
  if (failed === 'missing') return <Empty title="Яриа олдсонгүй" action={<ButtonLink href="/chat">Бүх яриа</ButtonLink>} />;
  if (failed === 'error' && !conv) return <ErrorState message="Ачаалж чадсангүй" onRetry={load} />;
  if (!conv || !lines || !user) return <Loading />;

  const deliver = async (line: ChatLine, file?: File) => {
    setLines((old) => merge(old || [], [{ ...line, sending: true, failed: false }]));
    try {
      const saved = file ? await sendChatImage(id, file, line.clientId!) : await sendMessage(id, line.body, line.clientId!);
      setLines((old) => merge((old || []).filter((l) => l.clientId !== line.clientId || l.id === saved.id), [saved]));
    } catch (e) {
      if (file || (e instanceof ApiError && e.status >= 400 && e.status < 500)) {
        toastError(e);
        setLines((old) => (old || []).filter((l) => l.clientId !== line.clientId));
        if (!file) setText(line.body);
      } else {
        setLines((old) => merge(old || [], [{ ...line, sending: false, failed: true }]));
      }
    }
  };

  const draft = (type: 'text' | 'image', body: string): ChatLine => ({
    id: `local-${newKey()}`, conversationId: id, senderId: user.id, clientId: newKey(), type, body,
    offer: null, image: null, imageExpired: false, createdAt: new Date().toISOString(), sending: true,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    void deliver(draft('text', body));
  };

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void deliver({ ...draft('image', ''), body: '' }, file);
  };

  const loadOlder = () => olderMessages(id, older)
    .then((p) => { setLines((old) => merge(old || [], p.data)); setOlder(p.next); })
    .catch(toastError);

  const other = conv.other;
  const lastMine = [...lines].reverse().find((l) => l.senderId === user.id && !l.sending && !l.failed);
  const canOffer = conv.role === 'buyer' && conv.listing.status === 'active' && !conv.openOffer && !conv.blocked;

  return (
    <section className={s.room}>
      <header className={s.roomHead}>
        <Link href="/chat" className={s.back} aria-label="Бүх яриа">←</Link>
        <div className={s.roomWho}>
          <strong>{other.displayName || 'Нэргүй'}</strong>
          <Link href={`/item/${conv.listing.id}`}>
            {conv.listing.title}{conv.listing.status !== 'active' ? ` · ${STATUS_LABEL[conv.listing.status]}` : ''}
          </Link>
        </div>
        {conv.openOffer
          ? <ButtonLink href={`/offers/${conv.openOffer.id}`} variant="secondary">Санал</ButtonLink>
          : canOffer && <Button variant="secondary" onClick={() => setOffering(true)}>Санал тавих</Button>}
      </header>
      {!other.deleted && (
        <SafetyActions
          userId={other.id}
          name={other.displayName}
          isBlocked={Boolean(conv.iBlocked)}
          report={{ type: 'conversation', id: conv.id }}
          onBlockedChange={() => void load()}
        />
      )}

      <ol className={s.lines} aria-live="polite">
        {older && <li className={s.system}><button type="button" className={s.retry} onClick={loadOlder}>Өмнөх мессеж</button></li>}
        {lines.length === 0 && <li className={s.system}>Эхний мессежээ бичээрэй. Утас, хаягаа бүү бичээрэй: уулзах газраа энд тохиролцоорой.</li>}
        {lines.map((line) => (
          <MessageItem
            key={line.clientId && line.senderId === user.id ? line.clientId : line.id}
            line={line}
            meId={user.id}
            seen={line === lastMine && Number(conv.otherReadId) >= Number(line.id)}
            onRetry={(l) => void deliver(l)}
          />
        ))}
        <div ref={endRef} />
      </ol>

      {other.deleted ? <p className={s.closed}>Энэ хүн бүртгэлээ устгасан.</p> : conv.blocked ? (
        <p className={s.closed}>{conv.iBlocked ? 'Та энэ хүнийг блоклосон. Бичихийн тулд блокоо цуцална уу.' : 'Энэ хүнтэй бичих боломжгүй.'}</p>
      ) : (
        <form className={s.composer} onSubmit={submit}>
          <button type="button" className={s.iconButton} onClick={() => fileRef.current?.click()} aria-label="Зураг илгээх">
            <ImagePlus size={22} aria-hidden />
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pickImage} />
          <label className="visually-hidden" htmlFor="chat-text">Мессеж</label>
          <textarea
            id="chat-text"
            className={s.input}
            rows={1}
            maxLength={2000}
            value={text}
            placeholder="Мессеж бичих"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          />
          <button type="submit" className={s.send} disabled={!text.trim()} aria-label="Илгээх"><SendHorizontal size={22} aria-hidden /></button>
        </form>
      )}
      <p className={s.retention}>Чатын зураг 30 хоногийн дараа устна.</p>

      {offering && (
        <OfferSheet
          listing={{ id: conv.listing.id, title: conv.listing.title, price: conv.listing.price, isFree: conv.listing.isFree, acceptsSwap: conv.listing.acceptsSwap, acceptsSale: conv.listing.acceptsSale, acceptsOffers: conv.listing.acceptsOffers }}
          onClose={() => setOffering(false)}
          onSent={() => { setOffering(false); appToast('Санал илгээлээ'); void load(); }}
        />
      )}
    </section>
  );
}
