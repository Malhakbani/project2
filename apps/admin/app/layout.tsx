import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'منصة إدارة المجلس',
  description: 'Al Majlis internal admin platform',
};

/** Arabic is the default language of the platform, so the shell is RTL. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
