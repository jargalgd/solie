'use client';
/**
 * All of a person's saved places on one map (the user, 2026-12-23): a named pin and a radius ring for each, a pin is
 * dragged to move the place, a tap on the map adds the place being added (`adding`). The points come back from the
 * API already snapped (~300 m) and only to their owner. Same map look as MapPicker. Load with next/dynamic `ssr: false`.
 */
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type * as Leaflet from 'leaflet';
import type { MapPoint } from './MapPicker';
import s from './MapPicker.module.css';

export type MapPlace = { id: string; label: string; point: MapPoint; radiusKm: number };

const UB: MapPoint = { lat: 47.9185, lng: 106.9176 };
const LIME = '#c8fe00';
const clean = (lat: number, lng: number): MapPoint => ({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 });
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Props = {
  places: MapPlace[];
  selected: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, point: MapPoint) => void;
  /** the name being added: a tap on the map (or «Миний байршил») puts it there */
  adding: string | null;
  onAdd: (point: MapPoint) => void;
  /** the name chips: drawn in one row with «Миний байршил» at its end */
  children?: ReactNode;
  /** drawn after «Миний байршил» */
  after?: ReactNode;
};

export default function PlacesMap({ places, selected, onSelect, onMove, adding, onAdd, children, after }: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const fitted = useRef(false);
  const calls = useRef({ onSelect, onMove, onAdd, adding });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState('');

  useEffect(() => { calls.current = { onSelect, onMove, onAdd, adding }; }, [onSelect, onMove, onAdd, adding]);

  useEffect(() => {
    let gone = false;
    let resize: ResizeObserver | null = null;
    import('leaflet').then((L) => {
      if (gone || !box.current) return;
      lib.current = L;
      const m = L.map(box.current, { center: [UB.lat, UB.lng], zoom: 12, scrollWheelZoom: false });
      m.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => { if (calls.current.adding) calls.current.onAdd(clean(e.latlng.lat, e.latlng.lng)); });
      layer.current = L.layerGroup().addTo(m);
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
      layer.current = null;
    };
  }, []);

  // redraw the pins and rings whenever the places or the chosen one change
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    const group = layer.current;
    if (!ready || !L || !m || !group) return;
    group.clearLayers();
    for (const p of places) {
      const on = p.id === selected;
      L.circle([p.point.lat, p.point.lng], {
        radius: p.radiusKm * 1000, color: LIME, weight: on ? 2 : 1, opacity: on ? 0.9 : 0.5, fillColor: LIME, fillOpacity: on ? 0.12 : 0.05, interactive: false,
      }).addTo(group);
      const icon = L.divIcon({
        className: `${s.namedPin} ${on ? s.namedPinOn : ''}`,
        html: `<span class="${s.pinDot}"></span><b>${escape(p.label)} | ${p.radiusKm} км</b>`,
        iconSize: undefined,
        iconAnchor: [14, 28],
      });
      const marker = L.marker([p.point.lat, p.point.lng], { icon, draggable: true, keyboard: false, title: p.label }).addTo(group);
      marker.on('click', () => calls.current.onSelect(p.id));
      marker.on('dragend', () => {
        const at = marker.getLatLng();
        calls.current.onMove(p.id, clean(at.lat, at.lng));
      });
    }
    if (!fitted.current && places.length) {
      fitted.current = true;
      // the whole of every ring in view
      const bounds = L.latLngBounds([]);
      for (const p of places) bounds.extend(L.latLng(p.point.lat, p.point.lng).toBounds(p.radiusKm * 2000));
      m.fitBounds(bounds.pad(0.1), { maxZoom: 16 });
    }
  }, [ready, places, selected]);

  // a chosen place is brought into view
  useEffect(() => {
    const p = places.find((x) => x.id === selected);
    if (p && map.current && !map.current.getBounds().contains([p.point.lat, p.point.lng])) map.current.panTo([p.point.lat, p.point.lng]);
  }, [selected, places]);

  const locate = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) { setGpsError('Энэ төхөөрөмж байршил тодорхойлж чадахгүй'); return; }
    setLocating(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = clean(pos.coords.latitude, pos.coords.longitude);
        map.current?.setView([p.lat, p.lng], 15);
        if (calls.current.adding) calls.current.onAdd(p);
      },
      (err) => {
        setLocating(false);
        setGpsError(err.code === err.PERMISSION_DENIED ? 'Байршлын зөвшөөрөл өгөөгүй. Газрын зураг дээр дарж заана уу' : 'Байршил олдсонгүй. Газрын зураг дээр дарж заана уу');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <div className={s.picker}>
      <div className={s.row}>
        {children}
        <button type="button" className={s.gps} onClick={locate} disabled={locating}>{locating ? 'Хайж байна…' : 'Миний байршил'}</button>
        {after}
      </div>
      <div ref={box} className={`${s.map} ${s.tall} ${adding ? s.adding : ''}`} role="application" aria-label="Хадгалсан газрууд: газрын зураг" />
      <small className={s.hint}>{adding ? `Газрын зураг дээр дарж «${adding}»-ийг тавина.` : 'Цэгийг чирж байрлалыг нь засах боломжтой.'}</small>
      {failed && <small className={s.error} role="alert">Газрын зураг ачаалсангүй</small>}
      {gpsError && <small className={s.error} role="alert">{gpsError}</small>}
    </div>
  );
}
