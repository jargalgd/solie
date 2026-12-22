import { formatAgo } from '@/lib/format';
import type { Review } from '@/lib/types';
import s from './Safety.module.css';

const KIND: Record<Review['kind'], string> = { swap: 'солилцсон', price: 'худалдсан', free: 'үнэгүй өгсөн' };

/** Reviews a person got (PLAN F-44): stars, a few words, who and for what. */
export default function ReviewList({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return <p className={s.lead}>Одоогоор үнэлгээ алга.</p>;
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {reviews.map((r) => (
        <li key={r.id} className={s.review}>
          <div className={s.reviewHead}>
            <span className={s.reviewStars} aria-label={`${r.rating} од`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
            <strong>{r.from.displayName || 'Нэргүй'}</strong>
          </div>
          {r.body && <p className={s.reviewBody}>{r.body}</p>}
          <span className={s.reviewMeta}>«{r.listingTitle}» · {KIND[r.kind]} · {formatAgo(r.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}
