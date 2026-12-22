'use client';
/**
 * Browse and search listings (PLAN §5.3, §9): the filter row
 *   📍 where (all · aimag / district · «Ойролцоо» · a saved place) · radius · category · way · price · sort
 * kept in the URL (never the point: «Ойролцоо» asks the browser when pressed, keeps the rounded point in memory
 * only, and the API gets it in a POST body). Pages by cursor («Цааш үзэх»). An empty radius offers the next one.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import ListingCard from '@/components/listing/ListingCard';
import ListingGrid from '@/components/listing/ListingGrid';
import RegionPicker, { type PickedRegion } from '@/components/shared/RegionPicker';
import { Button } from '@/components/ui/Button';
import { Select, formStyles as f } from '@/components/ui/Select';
import Dropdown from '@/components/ui/Dropdown';
import { Empty, ErrorState, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { getCategories, getPlaces, listListings, nearbyListings, type ListFilters } from '@/lib/listings';
import { useSession } from '@/lib/session';
import { RADII_KM, type Card, type CategoryRoot, type Place } from '@/lib/types';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import HomeSections from './HomeSections';
import SearchHero, { type WhereOption } from './SearchHero';
import s from './Browser.module.css';
import h from './SearchHero.module.css';
import WherePicker from './WherePicker';

/** hero: the home page draws the search large, with popular searches (SearchHero). */
type Hero = { title: string; lead: string; suggestions: string[]; actions?: ReactNode; below?: ReactNode };
type Props = { categoryId?: string; categoryName?: string; freeOnly?: boolean; heading?: string; hero?: Hero };

const NEAR_KM = [0.5, 1, 3, 5, 10, 25];

const WAY_CHIPS = [['swap', 'Солино'], ['sale', 'Зарна'], ['offers', 'Үнэ санал'], ['free', 'Үнэгүй']] as const;
/** 1234567 → «1,234,567»: the price boxes group digits as they are typed */
const groupDigits = (text: string) => text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const SORTS = [['near', 'Ойроос'], ['new', 'Шинэ'], ['price_asc', 'Хямдаас'], ['price_desc', 'Үнэтэйгээс']] as const;

type Origin = { kind: 'gps'; lat: number; lng: number } | { kind: 'place'; place: Place } | null;
type Result = { key: string; items: Card[]; next: string | null; error: string };

export default function Browser({ categoryId, categoryName, freeOnly, heading, hero }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { status } = useSession();
  const [tree, setTree] = useState<CategoryRoot[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [region, setRegion] = useState<PickedRegion | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState('');
  const [locating, setLocating] = useState(false);
  const [qInput, setQInput] = useState(params.get('q') || '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const run = useRef(0);

  const filters: ListFilters = useMemo(() => ({
    q: params.get('q') || undefined,
    category: categoryId || params.get('category') || undefined,
    region: params.get('region') || undefined,
    way: freeOnly ? ['free'] : (params.get('way') || '').split(',').filter(Boolean),
    priceMin: Number(params.get('pmin')) || undefined,
    priceMax: Number(params.get('pmax')) || undefined,
    sort: (params.get('sort') as ListFilters['sort']) || undefined,
    radiusKm: Number(params.get('r')) || undefined,
    dropped: params.get('dropped') === '1' || undefined,
  }), [params, categoryId, freeOnly]);
  const placeId = params.get('place');

  const setParam = useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  }, [params, pathname, router]);

  useEffect(() => { getCategories().then(setTree).catch(() => setTree([])); }, []);
  useEffect(() => {
    if (status === 'signed-in') getPlaces().then(setPlaces).catch(() => setPlaces([]));
  }, [status]);
  // a saved place in the URL wins; otherwise the browser's point, kept in memory only
  const placeOrigin = placeId ? places.find((p) => p.id === placeId) : undefined;
  const origin: Origin = placeOrigin ? { kind: 'place', place: placeOrigin } : !placeId && gps ? { kind: 'gps', ...gps } : null;
  const waitingForPlace = Boolean(placeId && !placeOrigin && status !== 'guest');
  const from = useMemo(() => (origin?.kind === 'gps' ? { lat: origin.lat, lng: origin.lng } : origin?.kind === 'place' ? { placeId: origin.place.id } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by value
    [origin?.kind === 'gps' ? `${origin.lat},${origin.lng}` : origin?.kind === 'place' ? origin.place.id : '']);
  const key = JSON.stringify([filters, from]);
  // the home page with nothing chosen shows groups (HomeSections) instead of one long list
  const grouped = Boolean(hero) && !from && !placeId
    && ['q', 'category', 'region', 'way', 'pmin', 'pmax', 'sort', 'dropped', 'r'].every((k) => !params.get(k));

  const fetchPage = useCallback((cursor: string | null) => {
    const sort = filters.sort || (from ? 'near' : 'new');
    return from
      ? nearbyListings({ ...filters, sort }, from, cursor)
      : listListings({ ...filters, sort: sort === 'near' ? 'new' : sort }, cursor);
  }, [filters, from]);

  useEffect(() => {
    if (waitingForPlace || grouped) return undefined;
    const mine = ++run.current;
    fetchPage(null)
      .then((answer) => { if (mine === run.current) setResult({ key, items: answer.data, next: answer.next, error: '' }); })
      .catch((e) => { if (mine === run.current) setResult({ key, items: [], next: null, error: e instanceof ApiError ? e.message : 'Алдаа гарлаа' }); });
    return undefined;
  }, [fetchPage, key, waitingForPlace, grouped]);

  const current = result?.key === key ? result : null;
  const items = current?.items || [];
  const next = current?.next || null;
  const state: 'loading' | 'ready' | 'error' = !current ? 'loading' : current.error ? 'error' : 'ready';
  const error = current?.error || '';

  const more = async () => {
    if (!next || !current) return;
    setLoadingMore(true);
    try {
      const answer = await fetchPage(next);
      setResult({ ...current, items: [...current.items, ...answer.data], next: answer.next });
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
    } finally {
      setLoadingMore(false);
    }
  };
  const retry = () => { setResult(null); run.current += 1; const mine = run.current; fetchPage(null).then((a) => { if (mine === run.current) setResult({ key, items: a.data, next: a.next, error: '' }); }).catch(() => {}); };

  const locateMe = (km?: string) => {
    if (!('geolocation' in navigator)) { setNotice('Энэ төхөөрөмж байршил тодорхойлж чадахгүй'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setGps({ lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000 });
        setNotice('');
        setParam({ place: null, r: km || params.get('r') || '3' });
      },
      () => { setLocating(false); setNotice('Байршлын зөвшөөрөл өгөөгүй. Дүүргээ сонгоно уу'); },
      { timeout: 15000, maximumAge: 300000 },
    );
  };

  const radius = filters.radiusKm;
  const nextRadius = radius ? RADII_KM.find((r) => r > radius) : undefined;

  // «where» in the large search box: everywhere, near me at a distance, or a saved place
  const whereOptions: WhereOption[] = [
    { value: 'all', label: region?.name || 'Бүх газар', short: region ? undefined : 'Байршил' },
    ...NEAR_KM.map((km) => ({ value: `gps:${km}`, label: `${km} км зайд` })),
    ...places.map((p) => ({ value: `place:${p.id}`, label: `${p.label} · ${radius || p.radiusKm} км` })),
  ];
  const where = origin?.kind === 'gps' ? `gps:${radius || 3}` : origin?.kind === 'place' ? `place:${origin.place.id}` : 'all';
  if (where.startsWith('gps:') && !whereOptions.some((o) => o.value === where)) whereOptions.push({ value: where, label: `${radius} км зайд` });
  const onWhere = (value: string) => {
    if (value === 'all') { setGps(null); setParam({ place: null, r: null, sort: null }); return; }
    const [kind, arg] = value.split(':');
    if (kind === 'gps') { if (gps) setParam({ place: null, r: arg }); else locateMe(arg); return; }
    const place = places.find((p) => p.id === arg);
    if (place) setParam({ place: place.id, r: String(place.radiusKm) });
  };

  const activeFilters = ['region', 'category', 'way', 'pmin', 'pmax'].filter((k) => params.get(k)).length;

  return (
    <div className={s.wrap}>
      {hero ? (
        <SearchHero
          title={hero.title}
          lead={hero.lead}
          suggestions={hero.suggestions}
          q={qInput}
          onQ={setQInput}
          onSearch={(q) => setParam({ q: q || null })}
          where={where}
          whereOptions={whereOptions}
          onWhere={onWhere}
          locating={locating}
        >
          {notice && <p className={s.heroNotice} role="alert">{notice}</p>}
          {hero.actions}
        </SearchHero>
      ) : null}
      {hero?.below}
      {hero ? null : (
        /* category, free and search pages: a smaller band in the home search's colours */
        <section className={s.band}>
          {heading && <h1 className={s.bandTitle}>{heading}</h1>}
          {/* the same box as the home page's search: where | what | go */}
          <form className={`${h.box} ${s.bandBox}`} role="search" onSubmit={(e) => { e.preventDefault(); setParam({ q: qInput.trim() || null }); }}>
            <WherePicker value={where} options={whereOptions} onChange={onWhere} busy={locating} />
            <span className={h.divider} aria-hidden />
            <label htmlFor="q" className="visually-hidden">Хайх</label>
            <input id="q" className={h.input} type="search" placeholder={categoryName ? `${categoryName} дотроос хайх` : 'Юу хайх вэ?'} value={qInput} onChange={(e) => setQInput(e.target.value)} maxLength={60} />
            <button type="submit" className={h.go} aria-label="Хайх"><Search size={20} aria-hidden /></button>
          </form>
          {notice && <p className={s.heroNotice} role="alert">{notice}</p>}
        </section>
      )}

      {grouped ? <HomeSections /> : (
        <>
      <div className={s.filters}>
        <div className={s.toolbar}>
          {hero && <h2 className={s.sectionTitle}>{params.get('q') ? `«${params.get('q')}»` : origin ? 'Ойролцоох зар' : filters.dropped ? 'Хямдарсан' : WAY_CHIPS.find(([w]) => params.get('way') === w)?.[1] || 'Шинэ'}</h2>}
          <button
            type="button"
            className={s.filterButton}
            aria-expanded={filtersOpen}
            aria-controls="filters"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            {filtersOpen ? <X size={16} aria-hidden /> : <SlidersHorizontal size={16} aria-hidden />}
            Шүүлт
            {activeFilters > 0 && <span className={s.filterCount}>{activeFilters}</span>}
          </button>
        </div>
        {filtersOpen && (
          <div id="filters" className={s.moreBody}>
            <RegionPicker label="Шүүлтүүртэй хайлт" value={region} onChange={(r) => { setRegion(r); setParam({ region: r?.id || null }); }} />
            {!categoryId && (
              <Select label="Ангилал" value={filters.category || ''} onChange={(e) => setParam({ category: e.target.value || null })}>
                <option value="">Бүх ангилал</option>
                {tree.map((root) => (
                  <optgroup key={root.id} label={root.name}>
                    <option value={root.id}>{root.name} (бүгд)</option>
                    {root.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </Select>
            )}
            {!freeOnly && (
              <fieldset className={f.fieldset}>
                <legend className={f.legend}>Арга</legend>
                <div className={f.chips}>
                  {WAY_CHIPS.filter(([key]) => key !== 'free').map(([key, label]) => {
                    const on = filters.way?.includes(key);
                    return (
                      <button key={key} type="button" className={f.chip} aria-pressed={on} onClick={() => {
                        const list = new Set(filters.way);
                        if (on) list.delete(key); else list.add(key);
                        setParam({ way: [...list].join(',') || null });
                      }}>{label}</button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {!freeOnly && (
              <fieldset className={f.fieldset}>
                <legend className={f.legend}>Үнэ</legend>
                {/* one round box: from | to */}
                <div className={s.range}>
                  <label htmlFor="pmin" className="visually-hidden">Үнэ, доод</label>
                  <input id="pmin" inputMode="numeric" defaultValue={groupDigits(params.get('pmin') || '')} onInput={(e) => { e.currentTarget.value = groupDigits(e.currentTarget.value); }} onBlur={(e) => setParam({ pmin: e.target.value.replace(/\D/g, '') || null })} placeholder="Доод" />
                  <span className={s.rangeBar} aria-hidden />
                  <label htmlFor="pmax" className="visually-hidden">Үнэ, дээд</label>
                  <input id="pmax" inputMode="numeric" defaultValue={groupDigits(params.get('pmax') || '')} onInput={(e) => { e.currentTarget.value = groupDigits(e.currentTarget.value); }} onBlur={(e) => setParam({ pmax: e.target.value.replace(/\D/g, '') || null })} placeholder="Дээд" />
                </div>
              </fieldset>
            )}
            <Dropdown
              label="Эрэмбэ"
              value={filters.sort || (origin ? 'near' : 'new')}
              options={SORTS.filter(([k]) => origin || k !== 'near').map(([k, label]) => ({ value: k, label }))}
              onChange={(v) => setParam({ sort: v })}
            />
          </div>
        )}
      </div>

      {state === 'loading' && <Loading />}
      {state === 'error' && <ErrorState message={error} onRetry={retry} />}
      {state === 'ready' && items.length === 0 && (
        <Empty
          title={origin && radius ? `${radius} км-т алга` : 'Зар олдсонгүй'}
          action={origin && nextRadius ? <Button variant="ghost" onClick={() => setParam({ r: String(nextRadius) })}>{nextRadius} км-ээр үзэх</Button> : undefined}
        >
          {!origin && 'Шүүлтээ өөрчилж үзнэ үү.'}
        </Empty>
      )}
      {items.length > 0 && state !== 'loading' && (
        <ListingGrid>{items.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>
      )}
      {next && state === 'ready' && (
        <div className={s.moreButton}><Button variant="ghost" loading={loadingMore} onClick={() => void more()}>Цааш үзэх</Button></div>
      )}
        </>
      )}
    </div>
  );
}
