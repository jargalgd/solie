/** How a listing's way and price read on a card (PLAN §9): price, or «Солино» / «Үнэгүй» / «Үнэ санал болгоорой». */
import { formatPrice } from './format';
import type { Card, Way } from './types';

export const wayOf = (l: Pick<Card, 'isFree' | 'acceptsSwap' | 'acceptsSale' | 'acceptsOffers'>): Way => {
  if (l.isFree) return 'free';
  if (l.acceptsSwap && l.acceptsSale) return 'swap_sale';
  if (l.acceptsSwap) return 'swap';
  return l.acceptsOffers ? 'offers' : 'sale';
};

/** The big line of a card. */
export const priceLine = (l: Pick<Card, 'isFree' | 'acceptsSwap' | 'acceptsSale' | 'acceptsOffers' | 'price'>) => {
  if (l.isFree) return 'Үнэгүй';
  if (l.price && l.acceptsSale) return formatPrice(l.price);
  if (l.acceptsSale && l.acceptsOffers) return 'Үнэ санал болгоорой';
  return 'Солино';
};

/** The small tags under it. */
export const wayTags = (l: Pick<Card, 'isFree' | 'acceptsSwap' | 'acceptsSale' | 'acceptsOffers' | 'price'>) => {
  const tags: string[] = [];
  if (l.isFree) return tags;
  if (l.acceptsSwap && l.acceptsSale) tags.push('Солино');
  if (l.acceptsOffers && l.price) tags.push('Үнэ ярина');
  if (l.acceptsSwap && !l.acceptsSale && l.price) tags.push(`≈ ${formatPrice(l.price)}`);
  return tags;
};

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Ноорог', active: 'Нийтлэгдсэн', hidden: 'Нуусан', reserved: 'Тохирсон', swapped: 'Солигдсон',
  sold: 'Зарагдсан', given: 'Өгсөн', closed: 'Хаасан', removed: 'Хасагдсан',
};
