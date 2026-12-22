import { describe, expect, it } from 'vitest';
import { priceLine, wayOf, wayTags } from './listingText';

const base = { isFree: false, acceptsSwap: false, acceptsSale: false, acceptsOffers: false, price: null as number | null };

describe('how a listing reads (PLAN §4.2, §9)', () => {
  it('the five ways', () => {
    expect(wayOf({ ...base, acceptsSwap: true })).toBe('swap');
    expect(wayOf({ ...base, acceptsSwap: true, acceptsSale: true })).toBe('swap_sale');
    expect(wayOf({ ...base, acceptsSale: true })).toBe('sale');
    expect(wayOf({ ...base, acceptsSale: true, acceptsOffers: true })).toBe('offers');
    expect(wayOf({ ...base, isFree: true })).toBe('free');
  });
  it('the big line: price, «Солино», «Үнэгүй», «Үнэ санал болгоорой»', () => {
    expect(priceLine({ ...base, acceptsSale: true, price: 120000 })).toBe('120 000₮');
    expect(priceLine({ ...base, acceptsSwap: true, price: 50000 })).toBe('Солино');
    expect(priceLine({ ...base, isFree: true })).toBe('Үнэгүй');
    expect(priceLine({ ...base, acceptsSale: true, acceptsOffers: true })).toBe('Үнэ санал болгоорой');
  });
  it('a swap with a rough price shows it as a hint', () => {
    expect(wayTags({ ...base, acceptsSwap: true, price: 50000 })).toEqual(['≈ 50 000₮']);
    expect(wayTags({ ...base, acceptsSwap: true, acceptsSale: true, price: 50000 })).toEqual(['Солино']);
  });
});
