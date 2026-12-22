'use client';
/**
 * /profile/settings (PLAN §9): saved places (Home, Work: the point is rounded to ~300 m by the API and never shown
 * back) and notifications (what, quiet hours, a daily limit).
 */
import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { ButtonLink } from '@/components/ui/Button';
import Dropdown from '@/components/ui/Dropdown';
import { Select, formStyles as f } from '@/components/ui/Select';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { appToast, toastError, toastSaved } from '@/lib/appToast';
import { addPlace, getPlaces, getPrefs, putPrefs, removePlace, updatePlace } from '@/lib/listings';
import { useSession } from '@/lib/session';
import { RADII_KM, type NotificationPrefs, type Place } from '@/lib/types';
import type { MapPoint } from '@/components/shared/MapPicker';
import BlockedList from '@/features/safety/BlockedList';
import s from './MeView.module.css';

const PlacesMap = dynamic(() => import('@/components/shared/PlacesMap'), { ssr: false, loading: () => <Loading /> });

// the names a saved place can take (one each; the API keeps at most 5 places)
const PLACE_NAMES = ['Гэр', 'Ажил', 'Сургууль', 'Цэцэрлэг'];
const MAX_PLACES = 5;

/** Saved places on one map (the user, 2026-12-23): pick a name, tap the map; drag a pin to move it. */
function Places() {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [radius, setRadius] = useState(3);

  const load = useCallback(() => { getPlaces().then((p) => { setFailed(false); setPlaces(p); }).catch(() => setFailed(true)); }, []);
  useEffect(load, [load]);

  const add = useCallback(async (point: MapPoint) => {
    if (!adding) return;
    const label = adding;
    setAdding(null);
    try {
      const made = await addPlace({ label, ...point, radiusKm: radius });
      setSelected(made.id);
      toastSaved();
    } catch (err) { toastError(err); }
    load();
  }, [adding, radius, load]);

  const move = useCallback(async (id: string, point: MapPoint) => {
    try { await updatePlace(id, point); toastSaved(); } catch (err) { toastError(err); }
    load();
  }, [load]);

  // no question first (the user, 2026-12-23): it goes at once, «Буцаах» puts it back as it was
  const remove = async (p: Place) => {
    try {
      await removePlace(p.id);
      appToast(`«${p.label}» устлаа`, {
        duration: 6000,
        action: {
          label: 'Буцаах',
          onClick: async () => {
            try { await addPlace({ label: p.label, ...p.point, radiusKm: p.radiusKm, notify: p.notify, isDefault: p.isDefault }); } catch (err) { toastError(err); }
            load();
          },
        },
      });
    } catch (err) { toastError(err); }
    load();
  };
  const setRadiusOf = async (id: string, km: number) => {
    try { await updatePlace(id, { radiusKm: km }); toastSaved(); } catch (err) { toastError(err); }
    load();
  };

  if (failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={load} />;
  if (!places) return <Loading />;
  // the ready names, then any older place saved under another name
  const names = [...PLACE_NAMES, ...places.map((p) => p.label).filter((l) => !PLACE_NAMES.includes(l))];
  // «Цэг нэмэх»: a point without a ready name is called «Цэг 1», «Цэг 2» …
  let k = 1;
  while (places.some((p) => p.label === `Цэг ${k}`)) k += 1;
  const nextPointName = `Цэг ${k}`;
  if (adding && !names.includes(adding)) names.push(adding);
  return (
    <section className={`${s.section} ${s.panel}`} aria-labelledby="places">
      <h2 id="places" className={s.heading}>Хадгалсан газар</h2>
      <p className={s.muted}>Гэр, ажил, сургуулиа газрын зураг дээр тэмдэглэ. «Ажлаас 3 км» гэж хайх, ойролцоох шинэ зарын мэдэгдэл авахад хэрэглэнэ.</p>
      <span className={f.label} id="place-name">Байршил</span>
      <PlacesMap
        places={places}
        selected={selected}
        onSelect={setSelected}
        onMove={move}
        adding={adding}
        onAdd={add}
        after={places.length < MAX_PLACES && !(adding && !PLACE_NAMES.includes(adding) && !places.some((p) => p.label === adding)) && (
          <button type="button" className={f.chip} onClick={() => setAdding(nextPointName)}>Цэг +</button>
        )}
      >
        <div className={f.chips} role="group" aria-labelledby="place-name">
          {names.map((n) => {
            const saved = places.find((p) => p.label === n);
            if (saved || adding === n) {
              // a saved place (or the one being placed): «Ажил | 3 км ▾»; a press on the name takes it off the map
              const km = saved ? saved.radiusKm : radius;
              return (
                <span key={n} className={`${f.chip} ${s.addingChip}`}>
                  <button type="button" aria-pressed onClick={() => (saved ? remove(saved) : setAdding(null))} title={saved ? 'Дарвал устгана' : 'Болих'}>{n}</button>
                  <span aria-hidden>|</span>
                  <Dropdown inline label={`${n}: радиус`} value={String(km)}
                    onChange={(v) => (saved ? setRadiusOf(saved.id, Number(v)) : setRadius(Number(v)))}
                    options={RADII_KM.map((r) => ({ value: String(r), label: `${r} км` }))} />
                </span>
              );
            }
            return places.length < MAX_PLACES
              ? <button key={n} type="button" className={f.chip} aria-pressed={false} onClick={() => setAdding(n)}>+ {n}</button>
              : null;
          })}
        </div>
      </PlacesMap>
    </section>
  );
}

/** «10:00» in 24 hours, typed: the colon comes by itself; saved on leaving, a wrong time goes back. Keyed by its value. */
function TimeInput({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  const shape = (raw: string) => {
    const d = raw.replace(/\D/g, '').slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
  };
  const done = () => {
    const d = text.replace(/\D/g, '');
    const [h, m] = d.length <= 2 ? [Number(d), 0] : [Number(d.slice(0, d.length - 2)), Number(d.slice(-2))];
    if (!d || h > 23 || m > 59) { setText(value); return; }
    const next = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    setText(next);
    if (next !== value) onSave(next);
  };
  return (
    <input aria-label={label} inputMode="numeric" placeholder="00:00" maxLength={5} value={text}
      onChange={(e) => setText(shape(e.target.value))} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

function Prefs() {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { getPrefs().then((p) => { setFailed(false); setPrefs(p); }).catch(() => setFailed(true)); }, []);
  useEffect(load, [load]);

  const save = async (change: Partial<Omit<NotificationPrefs, 'types'>>) => {
    if (!prefs) return;
    setPrefs({ ...prefs, ...change });
    try { setPrefs(await putPrefs(change)); toastSaved(); } catch (e) { toastError(e); load(); }
  };

  if (failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={load} />;
  if (!prefs) return <Loading />;
  return (
    <section className={`${s.section} ${s.panel}`} aria-labelledby="prefs">
      <h2 id="prefs" className={s.heading}>Мэдэгдэл</h2>
      <div className={s.checkGrid}>
        {prefs.types.map((t) => (
          <label key={t.type} className={s.check}>
            <input type="checkbox" checked={!prefs.muted.includes(t.type)} onChange={(e) => save({ muted: e.target.checked ? prefs.muted.filter((m) => m !== t.type) : [...prefs.muted, t.type] })} />
            {t.label}
          </label>
        ))}
      </div>
      <div className={s.prefRow}>
        {/* the hours notifications may come; outside them is the API's quiet time (quietFrom = their end, quietTo = their start) */}
        <div className={f.field}>
          <span className={f.label} id="notify-hours">Мэдэгдлийн цаг</span>
          <div className={s.timeRange} role="group" aria-labelledby="notify-hours">
            <TimeInput key={`a${prefs.quietTo}`} label="Эхлэх" value={prefs.quietTo} onSave={(v) => save({ quietTo: v })} />
            <span className={s.timeDash} aria-hidden>–</span>
            <TimeInput key={`b${prefs.quietFrom}`} label="Дуусах" value={prefs.quietFrom} onSave={(v) => save({ quietFrom: v })} />
          </div>
          <small className={f.hint}>Имэйл, мэдэгдэл хүлээж авах цаг.</small>
        </div>
        <Select label="Ажлын цагийн мэдэгдлийн тоо" value={String(prefs.dailyLimit)} onChange={(e) => save({ dailyLimit: Number(e.target.value) })} hint="Хязгаар давсан мэдэгдэл 18:00-д нэгтгэгдэн очно.">
          {[3, 5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <div className={f.field}>
          <span className={f.label} id="by-email">Имэйл</span>
          <label className={s.switchBox}>
            <input type="checkbox" checked={prefs.email} onChange={(e) => save({ email: e.target.checked })} /> Имэйл мэдэгдэл
          </label>
        </div>
      </div>
    </section>
  );
}

export default function SettingsView() {
  const { status } = useSession();
  if (status === 'unknown') return <Loading />;
  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href="/login?next=/profile/settings">Нэвтрэх</ButtonLink>} />;
  return (
    <div className={`${s.page} ${s.wide}`}>
      <h1 className={s.pageTitle}>Тохиргоо</h1>
      <Places />
      <Prefs />
      <BlockedList sectionClass={`${s.section} ${s.panel}`} headingClass={s.heading} />
    </div>
  );
}
