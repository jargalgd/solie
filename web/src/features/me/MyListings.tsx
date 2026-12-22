'use client';
/** My listings by state (PLAN F-13) and the saved ones (F-14), on «Би». */
import { useCallback, useEffect, useState } from 'react';
import ListingCard from '@/components/listing/ListingCard';
import ListingGrid from '@/components/listing/ListingGrid';
import { Button } from '@/components/ui/Button';
import { formStyles as f } from '@/components/ui/Select';
import { ErrorState, Loading } from '@/components/ui/StateView';
import { myFavorites, myListings } from '@/lib/listings';
import type { Card } from '@/lib/types';
import s from './MeView.module.css';

const TABS = [['active', 'Идэвхтэй'], ['draft', 'Ноорог'], ['hidden', 'Нуусан'], ['done', 'Дууссан'], ['saved', '♡ Хадгалсан']] as const;
type Tab = (typeof TABS)[number][0];

export default function MyListings() {
  const [tab, setTab] = useState<Tab>('active');
  const [result, setResult] = useState<{ tab: Tab; items: Card[]; next: string | null; failed: boolean } | null>(null);

  const load = useCallback((cursor: string | null) => (tab === 'saved' ? myFavorites(cursor) : myListings(tab, cursor))
    .then((page) => setResult((old) => ({ tab, items: cursor && old?.tab === tab ? [...old.items, ...page.data] : page.data, next: page.next, failed: false })))
    .catch(() => setResult({ tab, items: [], next: null, failed: true })), [tab]);
  useEffect(() => { void load(null); }, [load]);
  const current = result?.tab === tab ? result : null;
  const items = current && !current.failed ? current.items : null;
  const failed = Boolean(current?.failed);
  const next = current?.next ?? null;

  return (
    <section className={s.section} aria-labelledby="my-listings">
      <h2 id="my-listings" className={s.heading}>Миний зар</h2>
      <div className={f.chips}>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} className={f.chip} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {failed && <ErrorState message="Ачаалж чадсангүй" onRetry={() => void load(null)} />}
      {!failed && items === null && <Loading />}
      {items?.length === 0 && <p className={s.muted}>Энд зар алга.</p>}
      {items && items.length > 0 && <ListingGrid>{items.map((l) => <ListingCard key={l.id} listing={l} showStatus={tab !== 'saved'} />)}</ListingGrid>}
      {next && <div><Button variant="ghost" onClick={() => void load(next)}>Цааш үзэх</Button></div>}
    </section>
  );
}
