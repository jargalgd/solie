import Link from 'next/link';
import { serverCategories } from '@/lib/serverApi';
import CategoryIcon from './CategoryIcon';
import TileScroller from './TileScroller';
import s from './CategoryTiles.module.css';

/** The root categories, then «Үнэгүй» last (the user, 2026-12-22; PLAN §4.2: free looks like a category, it is a state). */
export default async function CategoryTiles() {
  const tree = (await serverCategories()) || [];
  return (
    <TileScroller label="Ангилал">
      {tree.map((c) => (
        <Link key={c.id} href={`/c/${c.slug}`} className={s.tile}>
          <span className={s.icon}><CategoryIcon name={c.icon} /></span>
          <span className={s.name}>{c.name}</span>
        </Link>
      ))}
      <Link href="/free" className={`${s.tile} ${s.free}`}>
        <span className={s.icon}><CategoryIcon name="gift" /></span>
        <span className={s.name}>Үнэгүй</span>
      </Link>
    </TileScroller>
  );
}

export function CategoryTilesFallback() {
  return <div className={`${s.tiles} ${s.ghost}`} aria-hidden>{Array.from({ length: 8 }, (_, i) => <span key={i} className={s.tile}><span className={s.icon} /></span>)}</div>;
}
