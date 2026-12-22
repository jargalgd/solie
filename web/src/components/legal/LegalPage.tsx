import type { ReactNode } from 'react';
import Link from 'next/link';
import s from './Legal.module.css';

/**
 * Terms, privacy and the rules (PLAN §10). DRAFTS: a lawyer reviews them before launch; the banner says so until
 * `reviewed` is set.
 */
export default function LegalPage({ title, updated, children, reviewed = false }: { title: string; updated: string; children: ReactNode; reviewed?: boolean }) {
  return (
    <article className={s.page}>
      <nav className={s.nav} aria-label="Дүрэм, нөхцөл">
        <Link href="/terms">Үйлчилгээний нөхцөл</Link>
        <Link href="/privacy">Нууцлал</Link>
        <Link href="/rules">Хориотой бараа</Link>
      </nav>
      <h1 className={s.title}>{title}</h1>
      <p className={s.updated}>Шинэчилсэн: {updated}</p>
      {!reviewed && <p className={s.draft}>Ноорог. Хуульчаар хянуулсны дараа эцэслэнэ.</p>}
      <div className={s.body}>{children}</div>
    </article>
  );
}
