import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/ui/StateView';
import ChatRoom from '@/features/chat/ChatRoom';

export const metadata: Metadata = { title: 'Чат', robots: { index: false } };

async function Room({ params }: { params: PageProps<'/chat/[id]'>['params'] }) {
  const { id } = await params;
  return <ChatRoom id={id} key={id} />;
}

export default function ChatPage({ params }: PageProps<'/chat/[id]'>) {
  return <Suspense fallback={<Loading />}><Room params={params} /></Suspense>;
}
