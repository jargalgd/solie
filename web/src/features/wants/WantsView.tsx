'use client';
/**
 * «Таалагдсан» (/wants): the listings saved with ♡ first, then, when needed, what I look for (PLAN F-30–F-32) and the
 * listings that fit. A new want shows what is already there; new listings send a notification. «Хамаагүй» hides one
 * match. The user merged «Хэрэгтэй» into «Таалагдсан» on 2026-12-23.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import ListingCard from '@/components/listing/ListingCard';
import ListingGrid from '@/components/listing/ListingGrid';
import RegionPicker, { type PickedRegion } from '@/components/shared/RegionPicker';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select, formStyles as f } from '@/components/ui/Select';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { appConfirm } from '@/lib/appDialog';
import { appToast, toastError } from '@/lib/appToast';
import { formatPrice } from '@/lib/format';
import { addWant, dismissMatch, getCategories, getPlaces, getWants, removeWant, updateWant, wantMatches } from '@/lib/listings';
import { useSession } from '@/lib/session';
import { RADII_KM, type Card, type CategoryRoot, type Place, type Want } from '@/lib/types';
import SavedListings from './SavedListings';
import s from './WantsView.module.css';

function WantForm({ tree, places, onAdded }: { tree: CategoryRoot[]; places: Place[]; onAdded: (w: Want) => void }) {
  const [text, setText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [ways, setWays] = useState({ bySwap: true, byBuy: true, byFree: true });
  const [where, setWhere] = useState<'any' | 'place' | 'region'>(places.length ? 'place' : 'any');
  const [placeId, setPlaceId] = useState(places.find((p) => p.isDefault)?.id || places[0]?.id || '');
  const [radiusKm, setRadiusKm] = useState(5);
  const [region, setRegion] = useState<PickedRegion | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length < 2) { setErrors({ text: '2-оос дээш тэмдэгт' }); return; }
    setBusy(true);
    setErrors({});
    try {
      const want = await addWant({
        text: text.trim(),
        categoryId: categoryId ? Number(categoryId) : null,
        maxPrice: Number(maxPrice) || null,
        ...ways,
        placeId: where === 'place' && placeId ? placeId : null,
        radiusKm: where === 'place' ? radiusKm : undefined,
        regionId: where === 'region' && region ? Number(region.id) : null,
      });
      onAdded(want);
      setText('');
      setMaxPrice('');
      appToast('Хадгалагдлаа. Тохирох зар гарвал мэдэгдэнэ');
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.form} onSubmit={submit} noValidate>
      <Field label="Юу хэрэгтэй вэ?" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} error={errors.text} placeholder="Жишээ: хүүхдийн дугуй, өвлийн гутал 38" />
      <div className={f.row}>
        <Select label="Ангилал (заавал биш)" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Аль ч ангилал</option>
          {tree.map((r) => (
            <optgroup key={r.id} label={r.name}>
              <option value={r.id}>{r.name} (бүгд)</option>
              {r.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </Select>
        <Field label="Дээд үнэ (заавал биш)" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value.replace(/\D/g, ''))} inputMode="numeric" prefix="₮" error={errors.maxPrice} />
      </div>
      <fieldset className={f.fieldset}>
        <legend className={f.legend}>Яаж авах вэ</legend>
        <div className={f.chips}>
          {([['bySwap', 'Солих'], ['byBuy', 'Худалдаж'], ['byFree', 'Үнэгүй']] as const).map(([k, label]) => (
            <button key={k} type="button" className={f.chip} aria-pressed={ways[k]} onClick={() => setWays({ ...ways, [k]: !ways[k] })}>{label}</button>
          ))}
        </div>
        {errors.bySwap && <p className={f.error}>{errors.bySwap}</p>}
      </fieldset>
      <fieldset className={f.fieldset}>
        <legend className={f.legend}>Хаанаас</legend>
        <div className={f.chips} role="radiogroup">
          <button type="button" role="radio" aria-checked={where === 'any'} className={f.chip} onClick={() => setWhere('any')}>Хаана ч</button>
          {places.length > 0 && <button type="button" role="radio" aria-checked={where === 'place'} className={f.chip} onClick={() => setWhere('place')}>Байршлаас км</button>}
          <button type="button" role="radio" aria-checked={where === 'region'} className={f.chip} onClick={() => setWhere('region')}>Аймаг, дүүрэг</button>
        </div>
        {where === 'place' && (
          <div className={f.row}>
            <Select label="Газар" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
              {places.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
            <Select label="Радиус" value={String(radiusKm)} onChange={(e) => setRadiusKm(Number(e.target.value))}>
              {RADII_KM.map((r) => <option key={r} value={r}>{r} км</option>)}
            </Select>
          </div>
        )}
        {where === 'region' && <RegionPicker label="Аймаг, дүүрэг" value={region} onChange={setRegion} />}
        {places.length === 0 && <p className={f.hint}>«Профайл» хэсэгт Гэр, Ажлаа хадгалбал км-ээр хайна.</p>}
      </fieldset>
      <Button type="submit" loading={busy}>Хадгалах</Button>
    </form>
  );
}

function WantRow({ want, onChange, onRemove }: { want: Want; onChange: (w: Want) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    wantMatches(want.id).then((list) => { setFailed(false); setItems(list); }).catch(() => setFailed(true));
  }, [want.id]);
  const toggle = () => {
    if (!open && items === null) load();
    setOpen(!open);
  };

  const where = want.place ? `${want.place.label}-ээс ${want.place.radiusKm} км` : want.region ? want.region.name : 'Хаана ч';
  const how = [want.bySwap && 'солиод', want.byBuy && 'худалдаж', want.byFree && 'үнэгүй'].filter(Boolean).join(', ');

  return (
    <li className={s.want}>
      <div className={s.wantHead}>
        <div>
          <strong>{want.text}</strong>
          <p className={s.wantMeta}>
            {[want.category?.name, want.maxPrice ? `≤ ${formatPrice(want.maxPrice)}` : null, how, where].filter(Boolean).join(' · ')}
            {want.status !== 'active' && ` · ${want.status === 'paused' ? 'Түр зогсоосон' : 'Олдсон'}`}
          </p>
        </div>
        <Button variant="ghost" onClick={toggle} aria-expanded={open}>{want.matches} таарсан</Button>
      </div>
      {open && (
        <div className={s.matches}>
          {failed && <ErrorState message="Ачаалж чадсангүй" onRetry={load} />}
          {!failed && items === null && <Loading />}
          {items?.length === 0 && <p className={f.hint}>Одоохондоо алга. Тохирох зар гармагц мэдэгдэнэ.</p>}
          {items && items.length > 0 && (
            <ListingGrid>
              {items.map((l) => (
                <ListingCard key={l.id} listing={l} extra={l.match && (
                  <button type="button" className={s.dismiss} onClick={async () => {
                    await dismissMatch(l.match!.id).catch(toastError);
                    setItems(items.filter((x) => x.id !== l.id));
                    onChange({ ...want, matches: Math.max(0, want.matches - 1) });
                  }}>Хамаагүй</button>
                )} />
              ))}
            </ListingGrid>
          )}
          <div className={s.wantActions}>
            {want.status === 'active'
              ? <Button variant="ghost" onClick={async () => onChange(await updateWant(want.id, { status: 'paused' }))}>Түр зогсоох</Button>
              : <Button variant="ghost" onClick={async () => onChange(await updateWant(want.id, { status: 'active' }))}>Дахин идэвхжүүлэх</Button>}
            {want.status !== 'found' && <Button variant="ghost" onClick={async () => onChange(await updateWant(want.id, { status: 'found' }))}>Олдлоо</Button>}
            <Button variant="danger" onClick={async () => {
              if (await appConfirm('Энэ хэрэгтэй зүйлийг устгах уу?', { tone: 'danger' })) { await removeWant(want.id).catch(toastError); onRemove(); }
            }}>Устгах</Button>
          </div>
        </div>
      )}
    </li>
  );
}

export default function WantsView() {
  const { status } = useSession();
  const [wants, setWants] = useState<Want[] | null>(null);
  const [tree, setTree] = useState<CategoryRoot[]>([]);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(() => {
    Promise.all([getWants(), getPlaces()]).then(([w, p]) => { setFailed(false); setWants(w); setPlaces(p); }).catch(() => setFailed(true));
  }, []);
  useEffect(() => { getCategories().then(setTree).catch(() => setTree([])); }, []);
  useEffect(() => { if (status === 'signed-in') load(); }, [status, load]);

  if (status === 'unknown') return <Loading />;
  if (status === 'guest') {
    return (
      <Empty title="Таалагдсан" action={<ButtonLink href="/login?next=/wants">Нэвтрэх</ButtonLink>}>
        Зар дээрх ♡-ийг дарж хадгална. Хайж байгаа зүйлээ бичвэл тохирох зар гармагц танд мэдэгдэнэ.
      </Empty>
    );
  }
  if (failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={load} />;
  if (!wants || !places) return <Loading />;

  return (
    <div className={s.page}>
      <h1 className={s.heading}>Таалагдсан</h1>
      <SavedListings />

      <section className={s.narrow} aria-label="Хайж байгаа">
        <h2 className={s.sub}>Хайж байгаа</h2>
        {/* the form only when wanted: «write the name of what you need, if you need to» (the user, 2026-12-23) */}
        {formOpen || wants.length === 0
          ? (
            <>
              {wants.length === 0 && <p className={f.hint}>Хэрэгтэй зүйлийнхээ нэрийг бичвэл тохирох зар гармагц танд мэдэгдэнэ.</p>}
              <WantForm tree={tree} places={places} onAdded={(w) => { setWants([w, ...wants]); setFormOpen(false); }} />
            </>
          )
          : <div><Button variant="ghost" onClick={() => setFormOpen(true)}>+ Хайж байгаа зүйл нэмэх</Button></div>}
        {wants.length > 0 && (
          <ul className={s.list}>
            {wants.map((w) => (
              <WantRow key={w.id} want={w} onChange={(next) => setWants(wants.map((x) => (x.id === next.id ? next : x)))} onRemove={() => setWants(wants.filter((x) => x.id !== w.id))} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
