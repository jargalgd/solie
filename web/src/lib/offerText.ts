/** How an offer reads (PLAN §4.3): «120 000₮», «2 бараа + 50 000₮ (та нэмнэ)», «Үнэгүй хүсэлт». */
import { formatPrice } from './format';
import type { OfferKind } from './types';

type Terms = { kind: OfferKind; cash: number; cashPayerId: string | null };

export const termsLine = (o: Terms, viewerId: string | null | undefined, itemCount = 0) => {
  if (o.kind === 'price') return formatPrice(o.cash);
  if (o.kind === 'free') return 'Үнэгүй хүсэлт';
  const items = itemCount ? `${itemCount} бараа` : 'Солих';
  if (!o.cash) return items;
  const who = o.cashPayerId && viewerId && o.cashPayerId === viewerId ? 'та нэмнэ' : 'тэр нэмнэ';
  return `${items} + ${formatPrice(o.cash)} (${who})`;
};
