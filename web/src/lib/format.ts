/**
 * How numbers, money and distances read on screen (PLAN §5.3, §9).
 */
import { serverNowMs } from './serverClock';

/** 120000 → "120 000₮" */
export const formatPrice = (amount: number) => `${Math.round(amount).toLocaleString('en-US').replace(/,/g, ' ')}₮`;

/** metres → "< 500 м", "800 м", "2.3 км", "24 км" (straight line) */
export const formatDistance = (metres: number) => {
  if (metres < 500) return '< 500 м';
  if (metres < 1000) return `${Math.round(metres / 100) * 100} м`;
  if (metres < 10000) return `${(Math.round(metres / 100) / 10).toFixed(1).replace(/\.0$/, '')} км`;
  return `${Math.round(metres / 1000)} км`;
};

/** "саяхан", "5 мин", "3 цаг", "2 өдөр", then the date */
export const formatAgo = (iso: string, nowMs = serverNowMs()) => {
  const seconds = Math.max(0, (nowMs - Date.parse(iso)) / 1000);
  if (seconds < 60) return 'саяхан';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} мин`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} цаг`;
  if (seconds < 30 * 86400) return `${Math.floor(seconds / 86400)} өдөр`;
  return new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '.');
};
