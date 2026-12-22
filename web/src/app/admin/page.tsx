import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/ui/StateView';
import AdminView from '@/features/admin/AdminView';

export const metadata: Metadata = { title: 'Удирдлага', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Suspense fallback={<Loading />}><AdminView /></Suspense>;
}
