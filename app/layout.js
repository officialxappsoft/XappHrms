import './globals.css';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: 'HealthxMart TeamDay – Internal Company Management',
  description:
    'Internal employee management, task tracking, leave management, and reporting for HealthxMart.',
  manifest: '/manifest.webmanifest',
  applicationName: 'HealthxMart TeamDay',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'TeamDay',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/icons/icon-192.png'],
  },
};

export const viewport = {
  themeColor: '#2563eb',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
