import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loading } from '@/components/ui/StateView';
import ListingForm from '@/features/post/ListingForm';

export const metadata: Metadata = { title: 'Зар засах', robots: { index: false } };

async function Edit({ params }: { params: PageProps<'/item/[id]/edit'>['params'] }) {
  const { id } = await params;
  return <ListingForm id={id} />;
}

export default function EditPage({ params }: PageProps<'/item/[id]/edit'>) {
  return <Suspense fallback={<Loading />}><Edit params={params} /></Suspense>;
}
