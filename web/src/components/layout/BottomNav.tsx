'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Heart, Plus, MessageCircle, User } from 'lucide-react';
import { useChatUnread } from '@/features/chat/unread';
import { useSession } from '@/lib/session';
import s from './AppShell.module.css';

const ITEMS = [
  { href: '/', label: 'Нүүр', icon: Home },
  { href: '/wants', label: 'Таалагдсан', icon: Heart },
  { href: '/new', label: 'Зар нэмэх', icon: Plus, primary: true },
  { href: '/chat', label: 'Чат', icon: MessageCircle },
  { href: '/profile', label: 'Профайл', icon: User },
];

const MEMBERS_ONLY = ['/chat'];

const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

/** The same five places: as a bar at the bottom on phones, as links in the header on wider screens. */
export default function BottomNav({ variant, pathname: fixed }: { variant: 'top' | 'bottom'; pathname?: string }) {
  return fixed === undefined ? <LiveNav variant={variant} /> : <Nav variant={variant} pathname={fixed} />;
}

function LiveNav({ variant }: { variant: 'top' | 'bottom' }) {
  return <Nav variant={variant} pathname={usePathname() || '/'} />;
}

function Nav({ variant, pathname }: { variant: 'top' | 'bottom'; pathname: string }) {
  const unread = useChatUnread();
  // in the header «Чат» only once signed in (before that it leads to signing in, as «Нэвтрэх» beside it does);
  // «Профайл» never: the name button at the right of the header is the way there (the user, 2026-12-23)
  const signedIn = useSession().status === 'signed-in';
  return (
    <nav className={variant === 'bottom' ? s.bottomNav : s.topNav} aria-label="Үндсэн цэс">
      {/* on wide screens «Зар нэмэх» is its own button at the right of the header (AppShell) */}
      {ITEMS.filter((i) => variant === 'bottom' || (!i.primary && i.href !== '/' && i.href !== '/profile' && (signedIn || !MEMBERS_ONLY.includes(i.href)))).map(({ href, label, icon: Icon, primary }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={`${s.navItem} ${primary ? s.navPrimary : ''} ${active ? s.active : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <span className={s.navIcon}>
              <Icon size={primary && variant === 'bottom' ? 24 : 20} aria-hidden />
              {href === '/chat' && unread > 0 && <span className={s.navCount} aria-hidden>{unread > 99 ? '99+' : unread}</span>}
            </span>
            <span className={primary && variant === 'bottom' ? 'visually-hidden' : s.navLabel}>
              {label}{href === '/chat' && unread > 0 && <span className="visually-hidden">, {unread} уншаагүй</span>}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
