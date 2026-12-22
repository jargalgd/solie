'use client';
/** «Таалагдсан»: the listings saved with ♡ (PLAN F-14), first on the page, a page at a time. */
import { useCallback, useEffect, useState } from 'react';
import ListingCard from '@/components/listing/ListingCard';
import ListingGrid from '@/components/listing/ListingGrid';
import { Button } from '@/components/ui/Button';
import { formStyles as f } from '@/components/ui/Select';
import { ErrorState, Loading } from '@/components/ui/StateView';
import { myFavorites } from '@/lib/listings';
import type { Card } from '@/lib/types';

export default function SavedListings() {
  const [result, setResult] = useState<{ items: Card[]; next: string | null; failed: boolean } | null>(null);

  const load = useCallback((cursor: string | null) => myFavorites(cursor)
    .then((page) => setResult((old) => ({ items: cursor && old ? [...old.items, ...page.data] : page.data, next: page.next, failed: false })))
    .catch(() => setResult({ items: [], next: null, failed: true })), []);
  useEffect(() => { void load(null); }, [load]);

  if (!result) return <Loading />;
  if (result.failed) return <ErrorState message="Ачаалж чадсангүй" onRetry={() => void load(null)} />;
  if (result.items.length === 0) return <p className={f.hint}>Зар дээрх ♡-ийг дарвал энд хадгалагдана.</p>;
  return (
    <>
      <ListingGrid>{result.items.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>
      {result.next && <div><Button variant="ghost" onClick={() => void load(result.next)}>Цааш үзэх</Button></div>}
    </>
  );
}
