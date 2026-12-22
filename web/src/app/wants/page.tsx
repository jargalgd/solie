import type { Metadata } from 'next';
import WantsView from '@/features/wants/WantsView';

export const metadata: Metadata = { title: 'Таалагдсан', robots: { index: false } };

export default function WantsPage() {
  return <WantsView />;
}
