import type { ReactNode } from 'react';
import s from './ListingGrid.module.css';

/** 2 columns on phones, 4 at 640 px, 6 at 1000 px, 8 at 1280 px: whole rows of the API's 48 a page. */
export default function ListingGrid({ children }: { children: ReactNode }) {
  return <div className={s.grid}>{children}</div>;
}
