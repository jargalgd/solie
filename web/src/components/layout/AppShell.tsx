import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import BottomNav from './BottomNav';
import HeaderUser from './HeaderUser';
import { RealtimeBoot } from '@/features/chat/unread';
import s from './AppShell.module.css';

/** Header: logo (home) left, Таалагдсан · Чат · «Зар +» · Профайл right; on phones the bottom menu (PLAN §9): Нүүр · Таалагдсан · + · Чат · Би. */
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className={s.skip}>Үндсэн хэсэг рүү</a>
      <RealtimeBoot />
      <header className={s.header}>
        <div className={s.headerInner}>
          <Link href="/" className={s.logo} aria-label="Solie.mn нүүр">Solie<span className={s.logoTld}>.mn</span></Link>
          {/* the active item reads the URL: streamed, so every page can still be prerendered */}
          <Suspense fallback={<BottomNav variant="top" pathname="" />}><BottomNav variant="top" /></Suspense>
          <Link href="/new" className={s.post} aria-label="Зар нэмэх">Зар +</Link>
          <Suspense fallback={<HeaderUser pathname="" />}><HeaderUser /></Suspense>
        </div>
      </header>
      <main id="main" className={s.main}>{children}</main>
      <footer className={s.footer}>
        <p className={s.footerLinks}>
          <span>© Solie · solie.mn</span>
          <Link href="/terms">Үйлчилгээний нөхцөл</Link>
          <Link href="/privacy">Нууцлал</Link>
          <Link href="/rules">Хориотой бараа</Link>
        </p>
        <p>
          Засаг захиргааны хил: Үндэсний статистикийн хороо,{' '}
          <a href="https://data.humdata.org/dataset/cod-ab-mng" target="_blank" rel="noopener noreferrer">HDX COD-AB</a> (CC BY-IGO).
          Газрын зураг: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>.
        </p>
      </footer>
      <Suspense fallback={<BottomNav variant="bottom" pathname="" />}><BottomNav variant="bottom" /></Suspense>
    </>
  );
}
