'use client';
/**
 * A listing (PLAN §9 /item/[id]): pictures, price or way, details, the owner, where (district, never a point), and
 * the buttons its way allows — «Солих санал» · «Үнэ санал болгох» · «Авъя» · «Бичих» (PLAN §4.3, §6.5). A signed-out
 * person is sent to sign in and back. The owner sees the status steps and the offers that wait instead.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Flag, Heart, MapPin } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Empty, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { appConfirm } from '@/lib/appDialog';
import { appToast, toastError } from '@/lib/appToast';
import { startChat } from '@/lib/offers';
import { formatAgo, formatDistance, formatPrice } from '@/lib/format';
import { getListing, listingStep, setFavorite, deleteListing } from '@/lib/listings';
import { priceLine, STATUS_LABEL, wayOf } from '@/lib/listingText';
import { useSession } from '@/lib/session';
import { CONDITION_LABEL, OFFER_STATUS_LABEL, WAY_LABEL, type CategoryField, type Listing, type OfferKind } from '@/lib/types';
import OfferSheet from '@/features/offers/OfferSheet';
import ReportSheet from '@/features/safety/ReportSheet';
import Gallery from './Gallery';
import s from './ItemView.module.css';

type Props = { initial: Listing | null; id: string; fields: CategoryField[] };

export default function ItemView({ initial, id, fields }: Props) {
  const { status } = useSession();
  const [listing, setListing] = useState<Listing | null>(initial);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState('');
  const [offering, setOffering] = useState<OfferKind | null>(null);
  const [reporting, setReporting] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // signed in: read again with the token (favourite, distance from Home, own drafts)
  useEffect(() => {
    if (status === 'unknown') return;
    if (status === 'guest' && initial) return;
    getListing(id, Boolean(initial)).then(setListing).catch((e) => {
      if (e instanceof ApiError && e.status === 404) setMissing(true);
    });
  }, [id, status, initial]);

  if (missing && !listing) return <Empty title="Зар олдсонгүй" action={<ButtonLink href="/">Нүүр рүү</ButtonLink>}>Устсан, нуугдсан эсвэл хаагдсан байж магадгүй.</Empty>;
  if (!listing) return <Loading />;

  const way = wayOf(listing);
  const needSignIn = () => router.push(`/login?next=${encodeURIComponent(pathname)}`);
  const offer = (kind: OfferKind) => (status === 'signed-in' ? setOffering(kind) : needSignIn());

  const write = async () => {
    if (status !== 'signed-in') { needSignIn(); return; }
    if (listing.conversationId) { router.push(`/chat/${listing.conversationId}`); return; }
    setBusy('chat');
    try { router.push(`/chat/${(await startChat(listing.id)).id}`); } catch (e) { toastError(e); } finally { setBusy(''); }
  };

  const toggleFavorite = async () => {
    if (status !== 'signed-in') { needSignIn(); return; }
    const on = !listing.isFavorite;
    setListing({ ...listing, isFavorite: on, favorites: listing.favorites + (on ? 1 : -1) });
    try { await setFavorite(listing.id, on); } catch (e) { toastError(e); setListing(listing); }
  };

  const step = async (name: 'publish' | 'hide' | 'bump' | 'close') => {
    if (name === 'close' && !(await appConfirm('Хаасан зарыг дахин нээхгүй.', { title: 'Зарыг хаах уу?', tone: 'warning' }))) return;
    setBusy(name);
    try {
      setListing(await listingStep(listing.id, name));
      appToast({ publish: 'Нийтлэгдлээ', hide: 'Нуулаа', bump: 'Дээш гарлаа', close: 'Хаагдлаа' }[name]);
    } catch (e) { toastError(e); } finally { setBusy(''); }
  };

  const remove = async () => {
    if (!(await appConfirm('Ноорог бүр мөсөн устна.', { title: 'Устгах уу?', tone: 'danger' }))) return;
    try { await deleteListing(listing.id); router.replace('/profile'); } catch (e) { toastError(e); }
  };

  const attrs = fields.filter((f) => listing.attrs[f.key] !== undefined && listing.attrs[f.key] !== '');

  return (
    <article className={s.page}>
      <Gallery images={listing.images} title={listing.title} />

      <div className={s.info}>
        {listing.status !== 'active' && <p className={s.status}>{STATUS_LABEL[listing.status]}</p>}
        <p className={s.cat}><Link href={`/c/${listing.category.slug}`}>{listing.category.name}</Link></p>
        <h1 className={s.title}>{listing.title}</h1>
        <p className={`${s.price} ${listing.isFree ? s.free : ''}`}>{priceLine(listing)}</p>
        <p className={s.way}>
          {WAY_LABEL[way]}
          {way === 'swap' && listing.price ? ` · баримжаа ${formatPrice(listing.price)}` : ''}
          {way === 'swap_sale' && listing.acceptsOffers ? ' · үнэ ярина' : ''}
        </p>
        <p className={s.where}>
          <MapPin size={15} aria-hidden className={s.pin} />{listing.region.name}{listing.region.parentName && listing.region.parentName !== listing.region.name ? `, ${listing.region.parentName}` : ''}
          {listing.approximate ? ' (ойролцоогоор)' : ''}
          {listing.distanceFrom && ` · ${listing.distanceFrom.label}-ээс ${formatDistance(listing.distanceFrom.distanceM)}`}
        </p>
        <p className={s.meta}>
          {listing.publishedAt ? formatAgo(listing.bumpedAt || listing.publishedAt) : 'Нийтлээгүй'} · {listing.views} үзсэн · ♡ {listing.favorites}
        </p>

        {listing.isMine ? (
          <div className={s.actions}>
            <ButtonLink href={`/item/${listing.id}/edit`} variant="secondary">Засах</ButtonLink>
            {['draft', 'hidden'].includes(listing.status) && <Button loading={busy === 'publish'} onClick={() => step('publish')}>Нийтлэх</Button>}
            {listing.status === 'active' && <Button variant="ghost" loading={busy === 'bump'} onClick={() => step('bump')}>Дээш гаргах</Button>}
            {listing.status === 'active' && <Button variant="ghost" loading={busy === 'hide'} onClick={() => step('hide')}>Түр нуух</Button>}
            {['active', 'hidden'].includes(listing.status) && <Button variant="danger" loading={busy === 'close'} onClick={() => step('close')}>Хаах</Button>}
            {listing.status === 'draft' && <Button variant="danger" onClick={remove}>Устгах</Button>}
            {listing.offers.pending > 0 && <ButtonLink href="/offers?box=in">Ирсэн санал ({listing.offers.pending})</ButtonLink>}
            {listing.status === 'reserved' && <ButtonLink href="/offers?box=in" variant="secondary">Тохирсон санал</ButtonLink>}
            {listing.wantedBy && <p className={s.wanted}>Ойролцоо {listing.wantedBy} хүн үүнийг хайж байна</p>}
          </div>
        ) : listing.myOffer ? (
          <div className={s.actions}>
            <ButtonLink href={`/offers/${listing.myOffer.id}`}>Миний санал · {OFFER_STATUS_LABEL[listing.myOffer.status]}</ButtonLink>
            <Button variant="ghost" loading={busy === 'chat'} onClick={write}>Бичих</Button>
          </div>
        ) : listing.status === 'active' ? (
          <div className={s.actions}>
            {listing.acceptsSwap && <Button onClick={() => offer('swap')}>Солих санал</Button>}
            {listing.acceptsSale && <Button variant={listing.acceptsSwap ? 'secondary' : 'primary'} onClick={() => offer('price')}>{listing.acceptsOffers ? 'Үнэ санал болгох' : 'Авъя'}</Button>}
            {listing.isFree && <Button onClick={() => offer('free')}>Авъя</Button>}
            <Button variant="ghost" loading={busy === 'chat'} onClick={write}>Бичих</Button>
            <button type="button" className={s.heart} aria-pressed={listing.isFavorite} onClick={toggleFavorite} aria-label={listing.isFavorite ? 'Хадгалснаас хасах' : 'Хадгалах'}>
              <Heart size={22} fill={listing.isFavorite ? 'currentColor' : 'none'} aria-hidden />
            </button>
          </div>
        ) : null}

        {!listing.isMine && listing.offers.price > 0 && <p className={s.wanted}>{listing.offers.price} үнийн санал ирсэн</p>}

        {(listing.condition || attrs.length > 0) && (
          <dl className={s.attrs}>
            {listing.condition && <><dt>Байдал</dt><dd>{CONDITION_LABEL[listing.condition]}</dd></>}
            {attrs.map((f) => <div key={f.key} className={s.attr}><dt>{f.label}</dt><dd>{String(listing.attrs[f.key])}{f.unit ? ` ${f.unit}` : ''}</dd></div>)}
          </dl>
        )}
        {listing.body && <p className={s.body}>{listing.body}</p>}

        <Link href={`/u/${listing.owner.id}`} className={s.owner}>
          <span className={s.avatar} aria-hidden>{listing.owner.displayName.slice(0, 1) || '?'}</span>
          <span>
            <strong>{listing.owner.displayName || 'Нэргүй'}</strong>
            <small>{listing.owner.dealsCount} солилцоо{listing.owner.rating.average ? ` · ★ ${listing.owner.rating.average.toFixed(1)}` : ''}</small>
          </span>
        </Link>
        <p className={s.safety}>Уулзахдаа олон нийтийн газар сонгоорой. Solie мөнгө дамжуулахгүй.</p>
        {!listing.isMine && (
          <button type="button" className={s.report} onClick={() => (status === 'signed-in' ? setReporting(true) : needSignIn())}>
            <Flag size={16} aria-hidden /> Гомдол гаргах
          </button>
        )}
      </div>
      {reporting && <ReportSheet targetType="listing" targetId={listing.id} onClose={() => setReporting(false)} />}
      {offering && (
        <OfferSheet
          listing={listing}
          startKind={offering}
          onClose={() => setOffering(null)}
          onSent={(o) => { setOffering(null); appToast('Санал илгээлээ'); setListing({ ...listing, myOffer: { id: o.id, kind: o.kind, status: o.status }, conversationId: o.conversationId }); }}
        />
      )}
    </article>
  );
}
