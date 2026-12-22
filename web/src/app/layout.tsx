import type { Metadata, Viewport } from 'next';
import AppShell from '@/components/layout/AppShell';
import AppDialogHost from '@/components/shared/AppDialogHost';
import AppToastHost from '@/components/shared/AppToastHost';
import SessionBoot from '@/components/shared/SessionBoot';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://solie.mn'),
  title: { default: 'Solie — ойр хавьдаа солилц', template: '%s · Solie' },
  description: 'Ойр хавийн хүмүүстэй бараагаа солих, зарах, үнэгүй өгөх.',
  applicationName: 'Solie',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#c8fe00',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="mn">
      <body>
        <AppShell>{children}</AppShell>
        <SessionBoot />
        <AppDialogHost />
        <AppToastHost />
      </body>
    </html>
  );
}
