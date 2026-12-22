'use client';
/**
 * Aimag / capital → sum / district (PLAN §5.2; khoroo is left out for now, the user's decision 2026-12-22), with a
 * name search. `levelTwoOnly`: a listing needs a sum / district; filters may stop at the aimag.
 * The last choice is remembered in this browser.
 */
import { useEffect, useState } from 'react';
import { getRegions, searchRegions } from '@/lib/listings';
import type { Region } from '@/lib/types';
import { formStyles as f } from '@/components/ui/Select';
import Dropdown from '@/components/ui/Dropdown';

export type PickedRegion = { id: string; name: string; level: number; parentId: string | null; parentName?: string };

const LAST_KEY = 'solie:last-region';

export const lastRegion = (): PickedRegion | null => {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
};
const remember = (r: PickedRegion | null) => {
  try { if (r) localStorage.setItem(LAST_KEY, JSON.stringify(r)); } catch { /* private mode */ }
};

type Props = {
  value: PickedRegion | null;
  onChange: (r: PickedRegion | null) => void;
  levelTwoOnly?: boolean;
  label?: string;
  error?: string;
};

export default function RegionPicker({ value, onChange, levelTwoOnly = false, label = 'Байршил', error }: Props) {
  const [tops, setTops] = useState<Region[]>([]);
  const [loaded, setLoaded] = useState<{ parent: string; list: Region[] }>({ parent: '', list: [] });
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ q: string; list: Region[] }>({ q: '', list: [] });
  const topId = value ? (value.level === 1 ? value.id : value.parentId) : '';

  useEffect(() => { getRegions().then(setTops).catch(() => setTops([])); }, []);
  useEffect(() => {
    if (!topId) return;
    getRegions(topId).then((list) => setLoaded({ parent: topId, list })).catch(() => setLoaded({ parent: topId, list: [] }));
  }, [topId]);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return undefined;
    const timer = setTimeout(() => {
      searchRegions(text).then((r) => setHits({ q: text, list: r.filter((x) => x.level <= 2) })).catch(() => setHits({ q: text, list: [] }));
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);
  const children = topId && loaded.parent === topId ? loaded.list : [];
  const found = q.trim().length >= 2 && hits.q === q.trim() ? hits.list : [];

  const pick = (r: Region | null) => {
    const picked = r ? { id: r.id, name: r.name, level: r.level, parentId: r.parentId, parentName: r.parentName } : null;
    remember(picked);
    onChange(picked);
  };

  return (
    <fieldset className={f.fieldset}>
      <legend className={f.legend}>{label}</legend>
      <div className={f.row}>
        <Dropdown
          label="Аймаг, нийслэл"
          value={topId || ''}
          options={[{ value: '', label: levelTwoOnly ? 'Сонгоно уу' : 'Бүх газар' }, ...tops.map((t) => ({ value: t.id, label: t.name }))]}
          onChange={(v) => pick(tops.find((t) => t.id === v) || null)}
          error={!topId ? error : undefined}
        />
        <Dropdown
          label="Сум, дүүрэг"
          value={value && value.level === 2 ? value.id : ''}
          disabled={!topId}
          options={[{ value: '', label: levelTwoOnly ? 'Сонгоно уу' : 'Бүгд' }, ...children.map((c) => ({ value: c.id, label: c.name }))]}
          onChange={(v) => {
            const child = children.find((c) => c.id === v);
            if (child) pick({ ...child, parentName: tops.find((t) => t.id === topId)?.name });
            else pick(tops.find((t) => t.id === topId) || null);
          }}
          error={topId && levelTwoOnly && value?.level !== 2 ? error : undefined}
        />
      </div>
      <div className={f.field}>
        <label className="visually-hidden" htmlFor="region-search">Нэрээр хайх</label>
        <input id="region-search" className={f.select} placeholder="Нэрээр хайх: Хан-Уул, Дархан…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        {found.length > 0 && (
          <div className={f.chips} role="list">
            {found.filter((r) => !levelTwoOnly || r.level === 2).slice(0, 8).map((r) => (
              <button key={r.id} type="button" role="listitem" className={f.chip} onClick={() => { pick(r); setQ(''); }}>
                {r.name}{r.parentName ? `, ${r.parentName}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}
