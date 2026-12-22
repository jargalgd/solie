import type { Metadata } from 'next';
import { Suspense } from 'react';
import LoginForm from '@/features/auth/LoginForm';
import { Loading } from '@/components/ui/StateView';

export const metadata: Metadata = { title: 'Нэвтрэх', robots: { index: false } };

export default function LoginPage() {
  return (
    <Suspense fallback={<Loading />}>
      <LoginForm />
    </Suspense>
  );
}
