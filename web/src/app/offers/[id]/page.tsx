import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/ui/StateView';
import OfferView from '@/features/offers/OfferView';

export const metadata: Metadata = { title: 'Санал', robots: { index: false } };

async function Offer({ params }: { params: PageProps<'/offers/[id]'>['params'] }) {
  const { id } = await params;
  return <OfferView id={id} key={id} />;
}

export default function OfferPage({ params }: PageProps<'/offers/[id]'>) {
  return <Suspense fallback={<Loading />}><Offer params={params} /></Suspense>;
}
