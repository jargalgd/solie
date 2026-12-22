import Link from 'next/link';
import { Images, ImageOff } from 'lucide-react';
import { formatAgo, formatDistance, formatPrice } from '@/lib/format';
import { priceLine, wayTags, STATUS_LABEL } from '@/lib/listingText';
import type { Card } from '@/lib/types';
import s from './ListingCard.module.css';

/** A listing in a grid (PLAN §9): picture, title, price or way, district, distance, when. */
export default function ListingCard({ listing, showStatus = false, extra }: { listing: Card; showStatus?: boolean; extra?: React.ReactNode }) {
  const tags = wayTags(listing);
  const when = listing.bumpedAt || listing.publishedAt;
  return (
    <article className={s.card}>
      <Link href={`/item/${listing.id}`} className={s.link}>
        <div className={s.photo}>
          {listing.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- already sized WebP from the API
            <img src={listing.image.medium} alt="" loading="lazy" width={listing.image.width} height={listing.image.height} />
          ) : <span className={s.noPhoto} aria-hidden><ImageOff size={28} strokeWidth={1.5} /></span>}
          {listing.match?.kind === 'mutual' && <span className={s.badge}>Таарлаа!</span>}
          {(listing.imageCount ?? 0) > 1 && (
            <span className={s.count} aria-label={`${listing.imageCount} зураг`}><Images size={12} aria-hidden />{listing.imageCount}</span>
          )}
          {showStatus && listing.status !== 'active' && <span className={s.status}>{STATUS_LABEL[listing.status] || listing.status}</span>}
        </div>
        <div className={s.body}>
          <h3 className={s.title}>{listing.title}</h3>
          <p className={`${s.price} ${listing.isFree ? s.free : ''}`}>
            {priceLine(listing)}
            {listing.priceBefore ? <s className={s.before}><span className="visually-hidden">Өмнө нь </span>{formatPrice(listing.priceBefore)}</s> : null}
          </p>
          {tags.length > 0 && <p className={s.tags}>{tags.join(' · ')}</p>}
          <p className={s.meta}>
            <span>{listing.region.name}</span>
            {listing.distanceM !== null && <span>{formatDistance(listing.distanceM)}</span>}
            {when && <span>{formatAgo(when)}</span>}
          </p>
        </div>
      </Link>
      {extra}
    </article>
  );
}
