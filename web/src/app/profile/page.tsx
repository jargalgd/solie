import type { Metadata } from 'next';
import MeView from '@/features/me/MeView';

export const metadata: Metadata = { title: 'Профайл', robots: { index: false } };

export default function MePage() {
  return <MeView />;
}
