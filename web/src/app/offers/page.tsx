import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/ui/StateView';
import OffersView from '@/features/offers/OffersView';

export const metadata: Metadata = { title: 'Саналууд', robots: { index: false } };

export default function OffersPage() {
  return <Suspense fallback={<Loading />}><OffersView /></Suspense>;
}
