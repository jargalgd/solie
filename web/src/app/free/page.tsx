import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loading } from '@/components/ui/StateView';
import Browser from '@/features/browse/Browser';

export const metadata: Metadata = { title: 'Үнэгүй', description: 'Ойр хавийн хүмүүсийн үнэгүй өгч буй зүйлс.' };

export default function FreePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Browser freeOnly heading="Үнэгүй" />
    </Suspense>
  );
}
