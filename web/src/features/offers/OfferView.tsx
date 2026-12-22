'use client';
/**
 * One offer (/offers/[id], PLAN §4.3, §4.4): what is offered, its state, and the buttons the API allows now
 * (`actions`). An accepted deal waits for both «Болсон». Socket signals about this offer read it again.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import ListingCard from '@/components/listing/ListingCard';
import { ApiError } from '@/lib/api';
import { appConfirm } from '@/lib/appDialog';
import { appToast, toastError } from '@/lib/appToast';
import { formatAgo } from '@/lib/format';
import { getOffer, offerStep } from '@/lib/offers';
import { termsLine } from '@/lib/offerText';
import { onRealtime } from '@/lib/realtime';
import { serverNowMs } from '@/lib/serverClock';
import { useSession } from '@/lib/session';
import { OFFER_KIND_LABEL, OFFER_STATUS_LABEL, type Offer, type OfferAction } from '@/lib/types';
import ReviewForm from '@/features/safety/ReviewForm';
import OfferSheet from './OfferSheet';
import s from './Offers.module.css';

const ASK: Partial<Record<OfferAction, [string, string, 'warning' | 'danger' | 'info']>> = {
  accept: ['Зөвшөөрөх үү?', 'Бараа таных болж «Тохирсон» төлөвт орно. Бусад санал хүлээгдэнэ.', 'info'],
  decline: ['Татгалзах уу?', 'Санал тавьсан хүнд мэдэгдэл очно.', 'warning'],
  cancel: ['Цуцлах уу?', 'Нөгөө талд мэдэгдэл очно.', 'danger'],
  confirm: ['Солилцоо болсон уу?', 'Хоёулаа «Болсон» дарснаар дуусна.', 'info'],
};
const LABEL: Record<OfferAction, string> = { accept: 'Зөвшөөрөх', decline: 'Татгалзах', counter: 'Өөр санал', cancel: 'Цуцлах', confirm: 'Болсон' };
const daysLeft = (iso: string) => Math.max(1, Math.ceil((Date.parse(iso) - serverNowMs()) / 86400000));

const DONE: Partial<Record<OfferAction, string>> = { accept: 'Тохирлоо', decline: 'Татгалзлаа', cancel: 'Цуцаллаа', confirm: 'Баталлаа' };

export default function OfferView({ id }: { id: string }) {
  const { status, user } = useSession();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [failed, setFailed] = useState<'missing' | 'error' | null>(null);
  const [busy, setBusy] = useState<OfferAction | null>(null);
  const [countering, setCountering] = useState(false);
  const router = useRouter();

  const load = useCallback(() => getOffer(id)
    .then((o) => { setOffer(o); setFailed(null); })
    .catch((e) => setFailed(e instanceof ApiError && e.status === 404 ? 'missing' : 'error')), [id]);

  useEffect(() => {
    if (status !== 'signed-in') return undefined;
    void load();
    return onRealtime((e) => { if (e.type === 'offer' && e.offerId === id) void load(); });
  }, [status, id, load]);

  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href={`/login?next=/offers/${id}`}>Нэвтрэх</ButtonLink>} />;
  if (failed === 'missing') return <Empty title="Санал олдсонгүй" action={<ButtonLink href="/offers">Миний саналууд</ButtonLink>} />;
  if (failed === 'error' && !offer) return <ErrorState message="Ачаалж чадсангүй" onRetry={load} />;
  if (!offer) return <Loading />;

  const other = offer.side === 'owner' ? offer.buyer : offer.owner;
  const madeByMe = offer.madeBy === user?.id;

  const act = async (action: OfferAction) => {
    if (action === 'counter') { setCountering(true); return; }
    const ask = ASK[action];
    if (ask && !(await appConfirm(ask[1], { title: ask[0], tone: ask[2] }))) return;
    setBusy(action);
    try {
      setOffer(await offerStep(offer.id, action));
      appToast(DONE[action] || 'Боллоо');
    } catch (e) {
      toastError(e);
      void load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={s.page}>
      <p className={s.kicker}><Link href="/offers">Саналууд</Link> · {OFFER_KIND_LABEL[offer.kind]}</p>
      <h1 className={s.heading}>{termsLine(offer, user?.id, offer.items.buyer.length)}</h1>
      <p className={`${s.badge} ${s[`st_${offer.status}`] || ''}`}>{OFFER_STATUS_LABEL[offer.status]}</p>
      <p className={s.meta}>
        {madeByMe ? 'Та' : other.displayName || 'Нөгөө тал'} {formatAgo(offer.createdAt)} илгээсэн
        {offer.status === 'pending' && ` · ${daysLeft(offer.expiresAt)} хоногт хариу өгөхгүй бол хугацаа дуусна`}
      </p>

      {offer.status === 'accepted' && (
        <p className={s.notice}>
          Тохирлоо. Уулзаж солилцоод «Болсон» дарна уу.{' '}
          {offer.ownerConfirmed !== offer.buyerConfirmed && ((offer.side === 'owner' ? offer.ownerConfirmed : offer.buyerConfirmed) ? 'Та баталсан, нөгөө талыг хүлээж байна.' : 'Нөгөө тал баталсан.')}
        </p>
      )}

      <div className={s.trade}>
        <div>
          <h2 className={s.sub}>{offer.side === 'owner' ? 'Таны бараа' : `${offer.owner.displayName || 'Эзэн'}-ийн бараа`}</h2>
          {offer.listing && <ListingCard listing={offer.listing} showStatus />}
        </div>
        {offer.kind === 'swap' && (
          <div>
            <h2 className={s.sub}>{offer.side === 'buyer' ? 'Таны өгөх' : `${offer.buyer.displayName || 'Нөгөө тал'}-ийн өгөх`}</h2>
            <div className={s.items}>{offer.items.buyer.map((c) => <ListingCard key={c.id} listing={c} showStatus />)}</div>
          </div>
        )}
      </div>
      {offer.note && <blockquote className={s.note}>{offer.note}</blockquote>}

      {offer.actions.length > 0 && (
        <div className={s.actions}>
          {offer.actions.map((a) => (
            <Button key={a} variant={a === 'accept' || a === 'confirm' ? 'primary' : a === 'cancel' || a === 'decline' ? 'ghost' : 'secondary'} loading={busy === a} onClick={() => act(a)}>
              {LABEL[a]}
            </Button>
          ))}
        </div>
      )}
      {offer.conversationId && <ButtonLink href={`/chat/${offer.conversationId}`} variant="secondary">Чат руу</ButtonLink>}
      {offer.canReview && (
        <ReviewForm offerId={offer.id} otherName={other.displayName} onDone={(rating) => setOffer({ ...offer, canReview: false, myReview: { rating } })} />
      )}
      {offer.myReview && <p className={s.moneyNote}>Таны үнэлгээ: {'★'.repeat(offer.myReview.rating)}</p>}
      <p className={s.moneyNote}>Solie мөнгө дамжуулахгүй. Уулзахдаа олон нийтийн газар сонгоорой.</p>

      {offer.history.length > 0 && (
        <details className={s.history}>
          <summary>Өмнөх санал ({offer.history.length})</summary>
          <ol>
            {offer.history.map((h) => (
              <li key={h.id}>
                {h.madeBy === user?.id ? 'Та' : other.displayName || 'Нөгөө тал'}: {termsLine({ ...h, kind: offer.kind }, user?.id)} · {formatAgo(h.createdAt)}
              </li>
            ))}
          </ol>
        </details>
      )}

      {countering && offer.listing && (
        <OfferSheet
          listing={offer.listing}
          counter={offer}
          onClose={() => setCountering(false)}
          onSent={(next) => { setCountering(false); appToast('Илгээлээ'); router.replace(`/offers/${next.id}`); }}
        />
      )}
    </section>
  );
}
