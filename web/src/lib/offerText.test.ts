import { describe, expect, it } from 'vitest';
import { termsLine } from './offerText';

describe('offer terms as people read them', () => {
  it('price, free and swap with money from either side', () => {
    expect(termsLine({ kind: 'price', cash: 120000, cashPayerId: '2' }, '1')).toBe('120 000₮');
    expect(termsLine({ kind: 'free', cash: 0, cashPayerId: null }, '1')).toBe('Үнэгүй хүсэлт');
    expect(termsLine({ kind: 'swap', cash: 0, cashPayerId: null }, '1', 2)).toBe('2 бараа');
    expect(termsLine({ kind: 'swap', cash: 50000, cashPayerId: '1' }, '1', 1)).toBe('1 бараа + 50 000₮ (та нэмнэ)');
    expect(termsLine({ kind: 'swap', cash: 50000, cashPayerId: '2' }, '1', 1)).toBe('1 бараа + 50 000₮ (тэр нэмнэ)');
  });
});
