'use client';
/**
 * Where the item is (PLAN §6.2 step 4): a saved place, a point on the map (the district fills itself in), or only
 * the district (its centre, shown as «ойролцоогоор»). Editing a listing keeps its place until another is picked.
 * Until the person picks something, a new listing goes to their default saved place (`defaultPlaceOf`).
 * onChange: a value, or null when the chosen way has nothing picked yet.
 */
import { MapPin } from 'lucide-react';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import RegionPicker, { lastRegion, type PickedRegion } from '@/components/shared/RegionPicker';
import { formStyles as f } from '@/components/ui/Select';
import { locatePoint } from '@/lib/listings';
import type { Place } from '@/lib/types';
import type { MapPoint } from '@/components/shared/MapPicker';
import s from './ListingForm.module.css';

const MapPicker = dynamic(() => import('@/components/shared/MapPicker'), { ssr: false, loading: () => <p className={s.hint}>Газрын зураг ачаалж байна…</p> });

export type PlaceValue = { placeId: string } | { lat: number; lng: number } | { regionId: number };
type Mode = 'keep' | 'place' | 'map' | 'region';

export const defaultPlaceOf = (places: Place[]) => places.find((p) => p.isDefault) || places[0];

type Props = { places: Place[]; current?: string; onChange: (v: PlaceValue | null | undefined) => void; error?: string };

export default function PlaceChooser({ places, current, onChange, error }: Props) {
  const [picked, setPicked] = useState<Mode | null>(null);
  const [chosenPlace, setChosenPlace] = useState('');
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [pointName, setPointName] = useState('');
  const [region, setRegion] = useState<PickedRegion | null>(null);

  const fallback = defaultPlaceOf(places);
  const mode: Mode = picked ?? (current ? 'keep' : fallback ? 'place' : 'map');
  const placeId = chosenPlace || fallback?.id || '';

  const choose = (next: Mode) => {
    setPicked(next);
    if (next === 'keep') onChange(undefined);
    if (next === 'place') onChange(placeId ? { placeId } : null);
    if (next === 'map') onChange(point || null);
    if (next === 'region') {
      const r = region || lastRegion();
      setRegion(r);
      onChange(r?.level === 2 ? { regionId: Number(r.id) } : null);
    }
  };

  const onPoint = async (p: MapPoint | null) => {
    setPicked('map');
    setPoint(p);
    setPointName('');
    onChange(p || null);
    if (p) {
      try {
        const r = await locatePoint(p);
        setPointName(`${r.name}${r.parentName ? `, ${r.parentName}` : ''}`);
      } catch {
        setPointName('Энэ цэг сум, дүүрэгт орохгүй байна');
      }
    }
  };

  return (
    <fieldset className={f.fieldset}>
      <legend className={f.legend}>Байршил</legend>
      <div className={f.chips} role="radiogroup" aria-label="Байршлыг яаж заах">
        {current && <button type="button" role="radio" aria-checked={mode === 'keep'} className={f.chip} onClick={() => choose('keep')}>Хэвээр: {current}</button>}
        {places.length > 0 && <button type="button" role="radio" aria-checked={mode === 'place'} className={f.chip} onClick={() => choose('place')}>Хадгалсан газар</button>}
        <button type="button" role="radio" aria-checked={mode === 'map'} className={f.chip} onClick={() => choose('map')}>Газрын зураг</button>
        <button type="button" role="radio" aria-checked={mode === 'region'} className={f.chip} onClick={() => choose('region')}>Зөвхөн дүүрэг</button>
      </div>
      {mode === 'place' && (
        <div className={f.chips}>
          {places.map((p) => (
            <button key={p.id} type="button" className={f.chip} aria-pressed={placeId === p.id} onClick={() => { setPicked('place'); setChosenPlace(p.id); onChange({ placeId: p.id }); }}>
              {p.label}{p.region ? ` · ${p.region.name}` : ''}
            </button>
          ))}
        </div>
      )}
      {mode === 'map' && (
        <>
          <MapPicker value={point} onChange={(p) => void onPoint(p)} />
          {pointName && <p className={s.hint}><MapPin size={14} aria-hidden style={{ verticalAlign: '-2px', marginRight: 4, color: 'var(--brand)' }} />{pointName}</p>}
        </>
      )}
      {mode === 'region' && (
        <RegionPicker label="Сум, дүүрэг" levelTwoOnly value={region} onChange={(r) => { setRegion(r); onChange(r?.level === 2 ? { regionId: Number(r.id) } : null); }} />
      )}
      {error && <p className={f.error} role="alert">{error}</p>}
    </fieldset>
  );
}
