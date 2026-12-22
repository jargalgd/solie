import type { Metadata } from 'next';
import ChatList from '@/features/chat/ChatList';

export const metadata: Metadata = { title: 'Чат', robots: { index: false } };

export default function Page() {
  return <ChatList />;
}
