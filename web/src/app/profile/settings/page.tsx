import type { Metadata } from 'next';
import SettingsView from '@/features/me/SettingsView';

export const metadata: Metadata = { title: 'Тохиргоо', robots: { index: false } };

export default function SettingsPage() {
  return <SettingsView />;
}
