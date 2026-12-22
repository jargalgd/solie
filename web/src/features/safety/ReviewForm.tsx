'use client';
/** After a finished deal: 1–5 stars and a few words for the other side, once (PLAN F-44). */
import { useState } from 'react';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Select';
import { appToast, toastError } from '@/lib/appToast';
import { sendReview } from '@/lib/safety';
import s from './Safety.module.css';

const WORDS = ['', 'Муу', 'Тааруу', 'Дунд зэрэг', 'Сайн', 'Маш сайн'];

export default function ReviewForm({ offerId, otherName, onDone }: { offerId: string; otherName: string; onDone: (rating: number) => void }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = () => {
    setBusy(true);
    sendReview(offerId, rating, body.trim())
      .then(() => { appToast('Үнэлгээ өглөө. Баярлалаа!'); onDone(rating); })
      .catch(toastError)
      .finally(() => setBusy(false));
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }} aria-labelledby="review-title">
      <h2 id="review-title" style={{ fontSize: 'var(--text-lg)' }}>{otherName || 'Нөгөө тал'}-ийг үнэлэх</h2>
      <div className={s.stars} role="radiogroup" aria-label="Үнэлгээ">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} од, ${WORDS[n]}`}
            className={`${s.star} ${n <= rating ? s.lit : ''}`} onClick={() => setRating(n)}>
            <Star size={28} fill={n <= rating ? 'currentColor' : 'none'} aria-hidden />
          </button>
        ))}
        {rating > 0 && <span className={s.lead} style={{ alignSelf: 'center', margin: 0 }}>{WORDS[rating]}</span>}
      </div>
      <TextArea label="Сэтгэгдэл (заавал биш)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={3} />
      <div><Button disabled={!rating} loading={busy} onClick={submit}>Үнэлгээ өгөх</Button></div>
    </section>
  );
}
