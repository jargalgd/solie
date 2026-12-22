'use client';
/**
 * Post or change a listing (PLAN §6.2): pictures → category (its extra fields appear) → the way (Солино first) →
 * price only when needed → where. «Нийтлэх» or «Ноорог хадгалах». The API checks everything again; its field
 * errors are shown next to the fields.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select, TextArea, formStyles as f } from '@/components/ui/Select';
import { Empty, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import PilotNotice from '@/components/shared/PilotNotice';
import { appToast, toastError } from '@/lib/appToast';
import { createListing, getCategories, getListing, getPlaces, listingStep, updateListing, type ListingInput } from '@/lib/listings';
import { wayOf } from '@/lib/listingText';
import { useSession } from '@/lib/session';
import { CONDITION_LABEL, WAY_LABEL, type CategoryRoot, type Condition, type Image, type Listing, type Place, type Way } from '@/lib/types';
import PhotoPicker from './PhotoPicker';
import PlaceChooser, { defaultPlaceOf, type PlaceValue } from './PlaceChooser';
import s from './ListingForm.module.css';

const WAYS: Way[] = ['swap', 'swap_sale', 'sale', 'offers', 'free'];
const WAY_HINT: Record<Way, string> = {
  swap: 'Бараагаар солино. Зөрүүг мөнгөөр тохирч болно.',
  swap_sale: 'Солиход ч, зарахад ч бэлэн.',
  sale: 'Тогтсон үнээр зарна.',
  offers: 'Худалдан авагчид үнэ санал болгоно. Хамгийн өндөр нь автоматаар ялахгүй.',
  free: 'Хэрэгтэй хүнд нь үнэгүй өгнө.',
};

export default function ListingForm({ id }: { id?: string }) {
  const router = useRouter();
  const { status } = useSession();
  const [tree, setTree] = useState<CategoryRoot[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [existing, setExisting] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [images, setImages] = useState<Image[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [rootId, setRootId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [condition, setCondition] = useState<Condition | ''>('');
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [way, setWay] = useState<Way>('swap');
  const [acceptsOffers, setAcceptsOffers] = useState(false);
  const [price, setPrice] = useState('');
  const [place, setPlace] = useState<PlaceValue | null | undefined>(undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'' | 'publish' | 'draft'>('');
  // one key per form: a retry after a dropped answer does not post the listing twice
  const idempotency = useRef('');

  useEffect(() => { getCategories().then(setTree).catch(() => setTree([])); }, []);
  useEffect(() => { if (status === 'signed-in') getPlaces().then(setPlaces).catch(() => setPlaces([])); }, [status]);
  useEffect(() => {
    if (!id || status !== 'signed-in') return;
    getListing(id, true).then((l) => {
      setExisting(l);
      setImages(l.images);
      setTitle(l.title);
      setBody(l.body);
      setCategoryId(l.category.id);
      setCondition(l.condition || '');
      setAttrs(Object.fromEntries(Object.entries(l.attrs).map(([k, v]) => [k, String(v)])));
      setWay(wayOf(l));
      setAcceptsOffers(l.acceptsOffers);
      setPrice(l.price ? String(l.price) : '');
    }).catch(() => setExisting(null)).finally(() => setLoading(false));
  }, [id, status]);

  const children = useMemo(() => tree.flatMap((r) => r.children.map((c) => ({ ...c, rootId: r.id }))), [tree]);
  const category = children.find((c) => c.id === categoryId);
  const shownRoot = rootId || category?.rootId || '';
  const root = tree.find((r) => r.id === shownRoot);

  if (status === 'unknown' || loading) return <Loading />;
  if (status === 'guest') {
    return <Empty title="Зар нэмэхийн тулд нэвтэрнэ үү" action={<ButtonLink href={`/login?next=${encodeURIComponent(id ? `/item/${id}/edit` : '/new')}`}>Нэвтрэх</ButtonLink>} />;
  }
  if (id && (!existing || !existing.isMine)) return <Empty title="Зар олдсонгүй" />;
  if (existing && !['draft', 'active', 'hidden'].includes(existing.status)) return <Empty title="Энэ зарыг одоо засах боломжгүй" />;

  const priceNeeded = (way === 'sale') || (way === 'swap_sale' && !acceptsOffers);
  const priceShown = way !== 'free';

  const submit = async (event: FormEvent, publish: boolean) => {
    event.preventDefault();
    const local: Record<string, string> = {};
    if (title.trim().length < 2) local.title = 'Гарчиг 2-оос дээш тэмдэгт';
    if (!category) local.categoryId = 'Ангиллаа сонгоно уу';
    if (priceNeeded && !Number(price)) local.price = 'Үнээ оруулна уу';
    // untouched: a new listing goes to the default saved place; editing keeps its place
    const fallback = defaultPlaceOf(places);
    const where = place === undefined && !existing && fallback ? { placeId: fallback.id } : place;
    if (where === null || (!existing && !where)) local.place = 'Байршлаа сонгоно уу';
    if (publish && !images.length) local.imageIds = 'Дор хаяж нэг зураг оруулна уу';
    if (publish && category?.hasCondition && !condition) local.condition = 'Барааны байдлыг сонгоно уу';
    setErrors(local);
    if (Object.keys(local).length) { appToast('Дутуу талбар байна', { tone: 'error' }); return; }

    const input: ListingInput = {
      title: title.trim(),
      body: body.trim(),
      categoryId: Number(categoryId),
      condition: category?.hasCondition ? (condition || null) : null,
      attrs: Object.fromEntries(Object.entries(attrs).filter(([, v]) => v.trim() !== '')),
      way,
      acceptsOffers: way === 'swap_sale' ? acceptsOffers : undefined,
      price: priceShown && Number(price) ? Number(price) : null,
      imageIds: images.map((i) => i.id),
      ...(where ? { place: where } : {}),
    };
    setBusy(publish ? 'publish' : 'draft');
    try {
      let saved: Listing;
      if (existing) {
        saved = await updateListing(existing.id, input);
        if (publish && saved.status !== 'active') {
          saved = await listingStep(saved.id, 'publish');
        }
      } else {
        idempotency.current ||= crypto.randomUUID();
        saved = await createListing({ ...input, publish }, idempotency.current);
      }
      appToast(saved.status === 'active' ? 'Нийтлэгдлээ' : 'Ноорог хадгалагдлаа');
      router.replace(`/item/${saved.id}`);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) {
        setErrors(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k.startsWith('place') || k === 'lat' || k === 'regionId' ? 'place' : k, v])));
      }
      toastError(e);
    } finally {
      setBusy('');
    }
  };

  return (
    <form className={s.form} onSubmit={(e) => submit(e, true)} noValidate>
      <h1 className={s.heading}>{existing ? 'Зар засах' : 'Зар нэмэх'}</h1>
      {!existing && <PilotNotice className={s.pilot} />}
      <PhotoPicker value={images} onChange={setImages} error={errors.imageIds} />
      <Field label="Гарчиг" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} error={errors.title} placeholder="Жишээ: Хүүхдийн дугуй 16 инч" />

      <div className={f.row}>
        <Select label="Ангилал" value={shownRoot} onChange={(e) => { setRootId(e.target.value); setCategoryId(''); }} error={!shownRoot ? errors.categoryId : undefined}>
          <option value="">Сонгоно уу</option>
          {tree.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
        <Select label="Дэд ангилал" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!root} error={shownRoot ? errors.categoryId : undefined}>
          <option value="">Сонгоно уу</option>
          {root?.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>

      {category?.hasCondition && (
        <fieldset className={f.fieldset}>
          <legend className={f.legend}>Барааны байдал</legend>
          <div className={f.chips} role="radiogroup">
            {(Object.keys(CONDITION_LABEL) as Condition[]).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={condition === c} className={f.chip} onClick={() => setCondition(c)}>{CONDITION_LABEL[c]}</button>
            ))}
          </div>
          {errors.condition && <p className={f.error}>{errors.condition}</p>}
        </fieldset>
      )}

      {category && category.fields.length > 0 && (
        <div className={f.row}>
          {category.fields.map((field) => (field.type === 'select' ? (
            <Select key={field.key} label={`${field.label}${field.required ? '' : ' (заавал биш)'}`} value={attrs[field.key] || ''} onChange={(e) => setAttrs({ ...attrs, [field.key]: e.target.value })} error={errors[`attrs.${field.key}`]}>
              <option value="">—</option>
              {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          ) : (
            <Field key={field.key} label={`${field.label}${field.required ? '' : ' (заавал биш)'}`} value={attrs[field.key] || ''} inputMode={field.type === 'number' ? 'numeric' : undefined} onChange={(e) => setAttrs({ ...attrs, [field.key]: e.target.value })} error={errors[`attrs.${field.key}`]} maxLength={60} />
          )))}
        </div>
      )}

      <fieldset className={f.fieldset}>
        <legend className={f.legend}>Хэрхэн өгөх вэ</legend>
        <div className={f.chips} role="radiogroup">
          {WAYS.map((w) => <button key={w} type="button" role="radio" aria-checked={way === w} className={f.chip} onClick={() => setWay(w)}>{WAY_LABEL[w]}</button>)}
        </div>
        <p className={f.hint}>{WAY_HINT[way]}</p>
        {way === 'swap_sale' && (
          <label className={s.check}><input type="checkbox" checked={acceptsOffers} onChange={(e) => setAcceptsOffers(e.target.checked)} /> Үнийн санал авна</label>
        )}
      </fieldset>

      {priceShown && (
        <Field
          label={priceNeeded ? 'Үнэ' : way === 'swap' ? 'Баримжаа үнэ (заавал биш)' : 'Үнэ (заавал биш)'}
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          prefix="₮"
          error={errors.price}
          hint={way === 'offers' ? 'Хоосон бол «Үнээ санал болгоорой» гэж харагдана' : undefined}
        />
      )}

      <TextArea label="Тайлбар (заавал биш)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={5} placeholder="Байдал, хэмжээ, хэзээ авсан…" error={errors.body} />

      <PlaceChooser places={places} current={existing ? existing.region.name : undefined} onChange={setPlace} error={errors.place} />

      <div className={s.submit}>
        <Button type="submit" loading={busy === 'publish'} disabled={Boolean(busy)}>{existing?.status === 'active' ? 'Хадгалах' : 'Нийтлэх'}</Button>
        {existing?.status !== 'active' && (
          <Button variant="ghost" loading={busy === 'draft'} disabled={Boolean(busy)} onClick={(e) => submit(e as unknown as FormEvent, false)}>Ноорог хадгалах</Button>
        )}
      </div>
    </form>
  );
}
