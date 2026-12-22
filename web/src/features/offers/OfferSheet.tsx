'use client';
/**
 * Making an offer or a counter offer (PLAN §4.3):
 *   swap  — 1–5 of my active listings, money on top from either side;
 *   price — any amount when the listing takes offers, else its price («Авъя»); under 30% of the price asks first;
 *   free  — a short note.
 * Solie moves no money: the screen says so.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { TextArea, formStyles as f } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { ApiError } from '@/lib/api';
import { appConfirm } from '@/lib/appDialog';
import { toastError } from '@/lib/appToast';
import { formatPrice } from '@/lib/format';
import { myListings, newKey } from '@/lib/listings';
import { counterOffer, sendOffer } from '@/lib/offers';
import type { Card, Offer, OfferKind, OfferTerms } from '@/lib/types';
import s from './Offers.module.css';

type ListingLike = Pick<Card, 'id' | 'title' | 'price' | 'isFree' | 'acceptsSwap' | 'acceptsSale' | 'acceptsOffers'>;
type Props = { listing: ListingLike; counter?: Offer; startKind?: OfferKind; onSent: (offer: Offer) => void; onClose: () => void };

const kindsOf = (l: ListingLike): OfferKind[] => (l.isFree ? ['free'] : [...(l.acceptsSwap ? ['swap' as const] : []), ...(l.acceptsSale ? ['price' as const] : [])]);
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 11);

export default function OfferSheet({ listing, counter, startKind, onSent, onClose }: Props) {
  const kinds = counter ? [counter.kind] : kindsOf(listing);
  const [kind, setKind] = useState<OfferKind>(counter?.kind || startKind || kinds[0]);
  const fixed = kind === 'price' && !listing.acceptsOffers;
  const buyerSide = !counter || counter.side === 'buyer';
  const [mine, setMine] = useState<Card[] | null>(null);
  const [picked, setPicked] = useState<string[]>(counter ? counter.items.buyer.map((c) => c.id) : []);
  const [cash, setCash] = useState(counter?.kind === 'swap' && counter.cash ? String(counter.cash) : '');
  const [payer, setPayer] = useState<'me' | 'them'>('me');
  const [amount, setAmount] = useState(String((counter?.kind === 'price' ? counter.cash : listing.price) || ''));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);   // one key for this sheet: a double tap or a retry sends one offer

  // the swap picker: my own active listings (the buyer's side only)
  useEffect(() => {
    if (kind !== 'swap' || !buyerSide) return;
    myListings('active').then((p) => setMine(p.data.filter((c) => c.id !== listing.id))).catch(() => setMine([]));
  }, [kind, buyerSide, listing.id]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 5 ? p : [...p, id]));

  const terms = (): OfferTerms => {
    const out: OfferTerms = { note: note.trim() || undefined };
    if (kind === 'swap') {
      if (buyerSide) out.itemIds = picked;
      out.cash = { amount: Number(cash || 0), payer };
    }
    if (kind === 'price') out.amount = Number(amount || 0);
    return out;
  };

  const submit = async () => {
    setErrors({});
    if (kind === 'swap' && buyerSide && !picked.length) { setErrors({ itemIds: 'Солих бараагаа сонгоно уу' }); return; }
    if (kind === 'price' && !Number(amount)) { setErrors({ amount: 'Үнийн дүнгээ оруулна уу' }); return; }
    if (kind === 'price' && listing.price && Number(amount) < listing.price * 0.3) {
      const go = await appConfirm(`Зарын үнэ ${formatPrice(listing.price)}. Таны санал үүний 30%-иас бага байна.`, { title: 'Илгээх үү?', tone: 'warning' });
      if (!go) return;
    }
    setBusy(true);
    try {
      const offer = counter ? await counterOffer(counter.id, terms(), key) : await sendOffer(listing.id, { kind, ...terms() }, key);
      onSent(offer);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) setErrors(e.fields);
      else toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const title = counter ? 'Өөр санал' : kind === 'free' ? 'Авах хүсэлт' : kind === 'swap' ? 'Солих санал' : fixed ? 'Авъя' : 'Үнэ санал болгох';
  const label = counter ? 'Илгээх' : kind === 'free' ? 'Хүсэлт илгээх' : fixed ? `${formatPrice(Number(amount))}-өөр авъя` : 'Санал илгээх';

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Болих</Button><Button loading={busy} onClick={submit}>{label}</Button></>}
    >
      <p className={s.sheetListing}>{listing.title}{listing.price && !listing.isFree ? ` · ${formatPrice(listing.price)}` : ''}</p>

      {kinds.length > 1 && (
        <div className={f.chips} role="radiogroup" aria-label="Саналын төрөл">
          {kinds.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={f.chip} onClick={() => setKind(k)}>
              {k === 'swap' ? 'Солих' : listing.acceptsOffers ? 'Үнэ санал болгох' : 'Авъя'}
            </button>
          ))}
        </div>
      )}

      {kind === 'swap' && buyerSide && (
        <fieldset className={s.group}>
          <legend className={f.label}>Юугаа өгөх вэ? (5 хүртэл)</legend>
          {mine === null ? <p className={f.hint}>Ачаалж байна…</p> : mine.length === 0 ? (
            <p className={f.hint}>Солих бараа алга. <Link href="/new">Эхлээд зар оруулна уу</Link>.</p>
          ) : (
            <ul className={s.pickList}>
              {mine.map((c) => (
                <li key={c.id}>
                  <label className={`${s.pick} ${picked.includes(c.id) ? s.pickOn : ''}`}>
                    <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.image ? <img src={c.image.thumb} alt="" width={48} height={48} /> : <span className={s.noImg} aria-hidden />}
                    <span>{c.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {errors.itemIds && <p className={f.error}>{errors.itemIds}</p>}
        </fieldset>
      )}

      {kind === 'swap' && (
        <fieldset className={s.group}>
          <legend className={f.label}>Зөрүү мөнгө (заавал биш)</legend>
          <Field label="Зөрүү дүн" prefix="₮" inputMode="numeric" value={cash} onChange={(e) => setCash(digits(e.target.value))} placeholder="0" error={errors.cash} />
          {Number(cash) > 0 && (
            <div className={f.chips} role="radiogroup" aria-label="Хэн нэмж өгөх">
              <button type="button" role="radio" aria-checked={payer === 'me'} className={f.chip} onClick={() => setPayer('me')}>Би нэмж өгнө</button>
              <button type="button" role="radio" aria-checked={payer === 'them'} className={f.chip} onClick={() => setPayer('them')}>Тэр нэмж өгнө</button>
            </div>
          )}
        </fieldset>
      )}

      {kind === 'price' && (
        <Field
          label={fixed ? 'Үнэ' : 'Таны санал'}
          prefix="₮"
          inputMode="numeric"
          value={amount}
          readOnly={fixed}
          onChange={(e) => setAmount(digits(e.target.value))}
          hint={fixed ? 'Тогтсон үнэтэй зар' : 'Дүнг зөвхөн зарын эзэн харна'}
          error={errors.amount}
        />
      )}

      <TextArea
        label={kind === 'free' ? 'Яагаад хэрэгтэй вэ? (заавал биш)' : 'Тайлбар (заавал биш)'}
        value={note}
        maxLength={500}
        rows={3}
        onChange={(e) => setNote(e.target.value)}
        error={errors.note}
      />
      <p className={s.moneyNote}>Solie мөнгө дамжуулахгүй. Уулзахдаа өөрсдөө шилжүүлнэ.</p>
    </Sheet>
  );
}
