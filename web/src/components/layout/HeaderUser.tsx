'use client';
import Link from 'next/link';
import { Bell, User } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useUnread } from '@/features/notifications/unread';
import { useSession } from '@/lib/session';
import s from './AppShell.module.css';

/** «Нэвтрэх» for a guest; the bell (with the unread count) and the name for a signed-in person. */
/** Given `pathname` it draws without reading the URL (the Suspense fallback), as BottomNav does. */
export default function HeaderUser({ pathname }: { pathname?: string }) {
  return pathname === undefined ? <LiveHeaderUser /> : <Box pathname={pathname} />;
}

function LiveHeaderUser() {
  return <Box pathname={usePathname() || ''} />;
}

function Box({ pathname }: { pathname: string }) {
  const { status, user } = useSession();
  const unread = useUnread();
  const onMe = pathname.startsWith('/profile');
  if (status === 'unknown') return <span className={s.userSlot} />;
  if (!user) return <Link href="/login" className={s.signIn}>Нэвтрэх</Link>;
  return (
    <span className={s.userBox}>
      <Link href="/notifications" className={s.bell} aria-label={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'}>
        <Bell size={20} aria-hidden />
        {unread > 0 && <span className={s.bellCount} aria-hidden>{unread > 99 ? '99+' : unread}</span>}
      </Link>
      <Link href="/profile" className={`${s.userName} ${onMe ? s.userOn : ''}`} aria-current={onMe ? 'page' : undefined}>
        <User size={18} aria-hidden />{user.displayName || 'Профайл'}
      </Link>
    </span>
  );
}
