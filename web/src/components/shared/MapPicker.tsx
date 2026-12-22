'use client';
/**
 * A point on the map (PLAN §5.2, §6.2): OpenStreetMap through Leaflet, no key. A tap puts the pin, the pin can be
 * dragged, «Миний байршил» asks the browser once, only when pressed (PLAN §5.3). The API snaps the point to ~300 m
 * before saving and fills in the sum / district by its boundary. Load with next/dynamic `ssr: false`.
 * Adapted from Webmix src/components/shared/DeliveryMapPicker.tsx (no shop colours, no Google link).
 */
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import s from './MapPicker.module.css';

export type MapPoint = { lat: number; lng: number };

const UB: MapPoint = { lat: 47.9185, lng: 106.9176 };
const clean = (lat: number, lng: number): MapPoint => ({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 });

type Props = { value: MapPoint | null; onChange: (p: MapPoint | null) => void; label?: string; center?: MapPoint };

export default function MapPicker({ value, onChange, label = 'Газрын зураг дээр', center = UB }: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const pin = useRef<Leaflet.Marker | null>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const change = useRef(onChange);
  const first = useRef(value);
  const start = useRef(center);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState('');

  useEffect(() => { change.current = onChange; }, [onChange]);

  useEffect(() => {
    let gone = false;
    let resize: ResizeObserver | null = null;
    import('leaflet').then((L) => {
      if (gone || !box.current) return;
      lib.current = L;
      const at = first.current || start.current;
      const m = L.map(box.current, { center: [at.lat, at.lng], zoom: first.current ? 15 : 12, scrollWheelZoom: false });
      m.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => change.current(clean(e.latlng.lat, e.latlng.lng)));
      map.current = m;
      resize = new ResizeObserver(() => m.invalidateSize());
      resize.observe(box.current);
      setReady(true);
    }).catch(() => setFailed(true));
    return () => {
      gone = true;
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
      pin.current = null;
    };
  }, []);

  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    if (!ready || !L || !m) return;
    if (!value) {
      pin.current?.remove();
      pin.current = null;
      return;
    }
    if (!pin.current) {
      const icon = L.divIcon({ className: s.pin, html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
      pin.current = L.marker([value.lat, value.lng], { icon, draggable: true, keyboard: false }).addTo(m);
      pin.current.on('dragend', () => {
        const p = pin.current?.getLatLng();
        if (p) change.current(clean(p.lat, p.lng));
      });
    } else {
      pin.current.setLatLng([value.lat, value.lng]);
    }
  }, [ready, value]);

  const locate = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) { setGpsError('Энэ төхөөрөмж байршил тодорхойлж чадахгүй'); return; }
    setLocating(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = clean(pos.coords.latitude, pos.coords.longitude);
        change.current(p);
        map.current?.setView([p.lat, p.lng], 15);
      },
      (err) => {
        setLocating(false);
        setGpsError(err.code === err.PERMISSION_DENIED
          ? 'Байршлын зөвшөөрөл өгөөгүй. Газрын зураг дээр дарж заана уу'
          : 'Байршил олдсонгүй. Газрын зураг дээр дарж заана уу');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <div className={s.picker}>
      <div className={s.head}>
        <span>{label}</span>
        <button type="button" className={s.gps} onClick={locate} disabled={locating}>{locating ? 'Хайж байна…' : 'Миний байршил'}</button>
      </div>
      <div ref={box} className={s.map} role="application" aria-label={`${label}: газрын зураг дээр дарж цэг тавина`} />
      {failed && <small className={s.error} role="alert">Газрын зураг ачаалсангүй. Дүүргээ жагсаалтаас сонгоно уу</small>}
      {gpsError && <small className={s.error} role="alert">{gpsError}</small>}
      {value
        ? <small className={s.hint}>✓ Цэг тавигдсан. Ойролцоогоор 300 м-ийн нарийвчлалтай хадгална, яг хаяг тань хэнд ч харагдахгүй. <button type="button" className={s.clear} onClick={() => change.current(null)}>Арилгах</button></small>
        : <small className={s.hint}>Газрын зураг дээр дарж цэг тавина. Цэгийг чирж засна.</small>}
    </div>
  );
}
