import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'Vigie Voix',
  description: 'Caméras Hikvision en direct avec annonces vocales.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Vigie Voix',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Vigie Voix',
    description: 'Caméras Hikvision en direct avec annonces vocales.',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Vigie Voix',
    description: 'Caméras Hikvision en direct avec annonces vocales.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body
        suppressHydrationWarning
        className="bg-white text-[#111111] antialiased selection:bg-[#0B3B66]/15 selection:text-[#0B3B66]"
      >
        {children}
      </body>
    </html>
  );
}
