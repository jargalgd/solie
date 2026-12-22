'use client';
/**
 * A listing's pictures (up to 10): one large at a time. Swipe on a phone (scroll snap), arrows and ←/→ on a computer,
 * a counter, and small pictures under it. Tapping the large one opens it full screen.
 */
import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import type { Image } from '@/lib/types';
import s from './Gallery.module.css';

export default function Gallery({ images, title }: { images: Image[]; title: string }) {
  const [shown, setShown] = useState(0);
  const [full, setFull] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  if (!images.length) {
    return <div className={s.empty}><ImageOff size={40} strokeWidth={1.5} aria-hidden /><span>Зураггүй</span></div>;
  }

  const go = (i: number) => {
    const next = Math.max(0, Math.min(images.length - 1, i));
    setShown(next);
    const el = track.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== shown) setShown(i);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(shown + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(shown - 1); }
    if (e.key === 'Escape') setFull(false);
  };
  const many = images.length > 1;

  return (
    <div className={`${s.gallery} ${full ? s.full : ''}`} onKeyDown={onKey}>
      <div className={s.stage}>
        <div ref={track} className={s.track} onScroll={onScroll} tabIndex={0} aria-label={`${title}: ${images.length} зураг`} aria-roledescription="зургийн цомог">
          {images.map((img, i) => (
            <button key={img.id} type="button" className={s.slide} onClick={() => setFull(!full)} aria-label={full ? 'Хаах' : 'Томоор харах'} tabIndex={-1}>
              {/* eslint-disable-next-line @next/next/no-img-element -- sized WebP from the API */}
              <img className={s.picture} src={img.large} alt={i === 0 ? title : ''} width={img.width} height={img.height} loading={i === 0 ? 'eager' : 'lazy'} draggable={false} />
            </button>
          ))}
        </div>
        {many && (
          <>
            <button type="button" className={`${s.arrow} ${s.prev}`} onClick={() => go(shown - 1)} disabled={shown === 0} aria-label="Өмнөх зураг"><ChevronLeft size={22} /></button>
            <button type="button" className={`${s.arrow} ${s.next}`} onClick={() => go(shown + 1)} disabled={shown === images.length - 1} aria-label="Дараах зураг"><ChevronRight size={22} /></button>
            <span className={s.counter} aria-live="polite">{shown + 1} / {images.length}</span>
            <span className={s.dots} aria-hidden>{images.map((img, i) => <i key={img.id} className={i === shown ? s.dotOn : ''} />)}</span>
          </>
        )}
        {full && <button type="button" className={s.close} onClick={() => setFull(false)} aria-label="Хаах"><X size={22} /></button>}
      </div>
      {many && (
        <div className={s.thumbs} aria-label="Зургууд">
          {images.map((img, i) => (
            <button key={img.id} type="button" className={s.thumb} aria-pressed={i === shown} onClick={() => go(i)} aria-label={`${i + 1}-р зураг`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.thumb} alt="" width={72} height={72} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
