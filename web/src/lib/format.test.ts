import { describe, expect, it } from 'vitest';
import { formatAgo, formatDistance, formatPrice } from './format';
import { safeNext } from './nav';

describe('format', () => {
  it('reads distances the PLAN §5.3 way', () => {
    expect(formatDistance(120)).toBe('< 500 м');
    expect(formatDistance(780)).toBe('800 м');
    expect(formatDistance(2300)).toBe('2.3 км');
    expect(formatDistance(3000)).toBe('3 км');
    expect(formatDistance(24400)).toBe('24 км');
  });
  it('money with spaces and ₮', () => {
    expect(formatPrice(120000)).toBe('120 000₮');
  });
  it('time ago', () => {
    const now = Date.parse('2026-12-22T10:00:00Z');
    expect(formatAgo('2026-12-22T09:59:30Z', now)).toBe('саяхан');
    expect(formatAgo('2026-12-22T07:00:00Z', now)).toBe('3 цаг');
    expect(formatAgo('2026-10-01T00:00:00Z', now)).toBe('2026.10.01');
  });
});

describe('safeNext', () => {
  it('keeps site paths only', () => {
    expect(safeNext('/me')).toBe('/me');
    expect(safeNext('/item/5?x=1')).toBe('/item/5?x=1');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
});
