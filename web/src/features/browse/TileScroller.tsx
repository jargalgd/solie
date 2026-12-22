'use client';
/** One row that scrolls sideways, with a brand-colour arrow at each end, an outline once that end is reached. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import s from './CategoryTiles.module.css';

export default function TileScroller({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    setEnds({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const move = (dir: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    // a whole view of tiles at a time: the row's width plus one gap
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: dir * (el.clientWidth + gap), behavior: 'smooth' });
  };

  return (
    <div className={s.scroller}>
      <button type="button" className={`${s.arrow} ${s.prev}`} onClick={() => move(-1)} disabled={ends.start} aria-label="Өмнөх ангилал"><ChevronLeft size={22} /></button>
      <nav ref={row} aria-label={label} className={s.tiles} onScroll={measure}>{children}</nav>
      <button type="button" className={`${s.arrow} ${s.next}`} onClick={() => move(1)} disabled={ends.end} aria-label="Дараах ангилал"><ChevronRight size={22} /></button>
    </div>
  );
}
