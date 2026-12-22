'use client';
/**
 * The home page without a search: listings in groups (new, price dropped, free, swap, sale, then the first
 * categories), each two rows with «Цааш үзэх» under it. A group with nothing in it is left out.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import ListingCard from '@/components/listing/ListingCard';
import { Loading } from '@/components/ui/StateView';
import { getCategories, listListings, type ListFilters } from '@/lib/listings';
import type { Card } from '@/lib/types';
import s from './HomeSections.module.css';

type Group = { key: string; title: string; filters: ListFilters; more: string };

/** Two rows at 8 columns (fewer columns show fewer: the CSS hides the rest). */
const PER_GROUP = 16;
const CATEGORY_GROUPS = 3;

const FIXED: Group[] = [
  { key: 'new', title: 'Шинэ', filters: {}, more: '/?sort=new' },
  { key: 'dropped', title: 'Хямдарсан', filters: { dropped: true }, more: '/?dropped=1' },
  { key: 'free', title: 'Үнэгүй', filters: { way: ['free'] }, more: '/free' },
  { key: 'swap', title: 'Солино', filters: { way: ['swap'] }, more: '/?way=swap' },
  { key: 'sale', title: 'Зарна', filters: { way: ['sale'] }, more: '/?way=sale' },
];

export default function HomeSections() {
  const [groups, setGroups] = useState<{ group: Group; items: Card[] }[] | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const roots = await getCategories().catch(() => []);
      const all: Group[] = [
        ...FIXED,
        ...roots.slice(0, CATEGORY_GROUPS).map((c) => ({ key: `c${c.id}`, title: c.name, filters: { category: c.id }, more: `/c/${c.slug}` })),
      ];
      const pages = await Promise.all(all.map((g) => listListings({ ...g.filters, limit: PER_GROUP }).then((p) => p.data).catch(() => [])));
      return all.map((group, i) => ({ group, items: pages[i] })).filter((g) => g.items.length > 0);
    };
    void load().then((result) => { if (live) setGroups(result); });
    return () => { live = false; };
  }, []);

  if (!groups) return <Loading />;
  return (
    <div className={s.groups}>
      {groups.map(({ group, items }) => (
        <section key={group.key} className={s.group} aria-labelledby={`g-${group.key}`}>
          <h2 id={`g-${group.key}`} className={s.title}>{group.title}</h2>
          <div className={s.grid}>{items.map((l) => <ListingCard key={l.id} listing={l} />)}</div>
          <Link href={group.more} className={s.more}>Цааш үзэх<ChevronRight size={18} aria-hidden /></Link>
        </section>
      ))}
    </div>
  );
}
