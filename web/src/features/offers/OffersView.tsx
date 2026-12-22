'use client';
/**
 * My offers (/offers, PLAN §9): received on my listings or sent on others', open or finished.
 * The tab sits in the URL (?box=out&state=done), so «back» returns to it.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { formatAgo } from '@/lib/format';
import { listOffers } from '@/lib/offers';
import { termsLine } from '@/lib/offerText';
import { onRealtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import { OFFER_KIND_LABEL, OFFER_STATUS_LABEL, type Offer } from '@/lib/types';
import s from './Offers.module.css';

type Box = 'in' | 'out';
type State = 'open' | 'done';
type Result = { key: string; items: Offer[]; next: string | null; failed: boolean };

export default function OffersView() {
  const { status, user } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const box: Box = params.get('box') === 'out' ? 'out' : 'in';
  const state: State = params.get('state') === 'done' ? 'done' : 'open';
  const key = `${box}:${state}`;
  const [result, setResult] = useState<Result | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback((cursor: string | null) => listOffers(box, state, cursor)
    .then((p) => setResult((old) => ({ key, items: cursor && old?.key === key ? [...old.items, ...p.data] : p.data, next: p.next, failed: false })))
    .catch(() => setResult({ key, items: [], next: null, failed: true })), [box, state, key]);

  useEffect(() => {
    if (status !== 'signed-in') return;
    void load(null);
  }, [status, load, tick]);

  // an offer changed somewhere: read the list again
  useEffect(() => onRealtime((e) => { if (e.type === 'offer') setTick((n) => n + 1); }), []);

  const go = (next: { box?: Box; state?: State }) => {
    const q = new URLSearchParams({ box: next.box || box, state: next.state || state });
    router.replace(`${pathname}?${q}`);
  };

  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href="/login?next=/offers">Нэвтрэх</ButtonLink>} />;
  const shown = result?.key === key ? result : null;

  return (
    <section className={s.page}>
      <h1 className={s.heading}>Саналууд</h1>
      <div className={s.tabs} role="tablist" aria-label="Саналууд">
        <button type="button" role="tab" aria-selected={box === 'in'} onClick={() => go({ box: 'in' })}>Ирсэн</button>
        <button type="button" role="tab" aria-selected={box === 'out'} onClick={() => go({ box: 'out' })}>Явуулсан</button>
      </div>
      <div className={s.filters} role="radiogroup" aria-label="Төлөв">
        <button type="button" role="radio" aria-checked={state === 'open'} onClick={() => go({ state: 'open' })}>Нээлттэй</button>
        <button type="button" role="radio" aria-checked={state === 'done'} onClick={() => go({ state: 'done' })}>Дууссан</button>
      </div>

      {!shown ? <Loading /> : shown.failed ? <ErrorState message="Ачаалж чадсангүй" onRetry={() => load(null)} /> : shown.items.length === 0 ? (
        <Empty title={state === 'open' ? 'Нээлттэй санал алга' : 'Дууссан санал алга'}>
          {box === 'in' ? 'Таны зард ирсэн санал энд харагдана.' : 'Бусдын зард тавьсан санал тань энд харагдана.'}
        </Empty>
      ) : (
        <>
          <ul className={s.list}>
            {shown.items.map((o) => {
              const other = o.side === 'owner' ? o.buyer : o.owner;
              const waitsForMe = o.actions.includes('accept') || o.actions.includes('confirm');
              return (
                <li key={o.id}>
                  <Link href={`/offers/${o.id}`} className={s.row}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {o.listing?.image ? <img src={o.listing.image.thumb} alt="" width={64} height={64} /> : <span className={s.noImg} aria-hidden />}
                    <span className={s.rowText}>
                      <strong>{o.listing?.title || 'Зар'}</strong>
                      <span>{OFFER_KIND_LABEL[o.kind]} · {termsLine(o, user?.id, o.items.buyer.length)}</span>
                      <small>{other.displayName || 'Нэргүй'} · {formatAgo(o.updatedAt)}</small>
                    </span>
                    <span className={`${s.badge} ${s[`st_${o.status}`] || ''}`}>{waitsForMe ? 'Таны хариу' : OFFER_STATUS_LABEL[o.status]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {shown.next && <Button variant="secondary" onClick={() => load(shown.next)}>Цааш үзэх</Button>}
        </>
      )}
    </section>
  );
}
