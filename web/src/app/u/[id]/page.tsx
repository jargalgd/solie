import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Loading } from '@/components/ui/StateView';
import ListingCard from '@/components/listing/ListingCard';
import ListingGrid from '@/components/listing/ListingGrid';
import { serverGet } from '@/lib/serverApi';
import type { Card, PublicUser, Review } from '@/lib/types';
import ProfileSafety from '@/features/safety/ProfileSafety';
import ReviewList from '@/features/safety/ReviewList';
import s from './profile.module.css';

/** Someone's public profile (PLAN §9 /u/[id]): name, district, rating, deals, their listings. Never phone or e-mail. */
async function Profile({ params }: { params: PageProps<'/u/[id]'>['params'] }) {
  const { id } = await params;
  if (!/^\d{1,18}$/.test(id)) notFound();
  const [user, listings, reviews] = await Promise.all([
    serverGet<PublicUser>(`/users/${id}`), serverGet<Card[]>(`/users/${id}/listings`), serverGet<Review[]>(`/users/${id}/reviews`),
  ]);
  if (!user) notFound();
  return (
    <div className={s.page}>
      <section className={s.card}>
        <span className={s.avatar} aria-hidden>{user.displayName.slice(0, 1) || '?'}</span>
        <div>
          <h1 className={s.name}>{user.displayName || 'Нэргүй'}</h1>
          <p className={s.muted}>
            {user.region?.name ? `${user.region.name} · ` : ''}{user.dealsCount} солилцоо
            {user.rating.average ? ` · ★ ${user.rating.average.toFixed(1)} (${user.rating.count})` : ''}
          </p>
          <ProfileSafety userId={user.id} name={user.displayName} />
        </div>
      </section>
      <h2 className={s.heading}>Зарууд</h2>
      {listings && listings.length > 0
        ? <ListingGrid>{listings.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>
        : <p className={s.muted}>Идэвхтэй зар алга.</p>}
      <h2 className={s.heading}>Үнэлгээ{user.rating.count ? ` (${user.rating.count})` : ''}</h2>
      <ReviewList reviews={reviews || []} />
    </div>
  );
}

export const metadata: Metadata = { title: 'Хэрэглэгч' };

export default function ProfilePage({ params }: PageProps<'/u/[id]'>) {
  return <Suspense fallback={<Loading />}><Profile params={params} /></Suspense>;
}
