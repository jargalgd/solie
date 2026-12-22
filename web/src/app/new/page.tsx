import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loading } from '@/components/ui/StateView';
import ListingForm from '@/features/post/ListingForm';

export const metadata: Metadata = { title: 'Зар нэмэх', robots: { index: false } };

export default function NewPage() {
  return <Suspense fallback={<Loading />}><ListingForm /></Suspense>;
}
