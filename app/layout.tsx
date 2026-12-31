import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Vigie Voix — IA vocale pour caméras Hik-Connect',
  description:
    'Analysez les captures et flux de vos caméras Hik-Connect depuis votre téléphone. Identifiez qui est là, détectez les comportements suspects et recevez une alerte vocale claire en français.',
  openGraph: {
    title: 'Vigie Voix — IA vocale pour caméras Hik-Connect',
    description:
      'Analysez les captures et flux de vos caméras Hik-Connect depuis votre téléphone avec alertes vocales intelligentes en français.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vigie Voix — IA vocale pour caméras Hik-Connect',
    description:
      'Assistant vocal IA pour vos caméras Hik-Connect directement sur téléphone.',
  },
};

export const viewport: Viewport = {
  themeColor: '#F5F6F8',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fr"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#F5F6F8] text-[#111827] selection:bg-[#0F4C81]/15 selection:text-[#0F4C81]"
      >
        {children}
      </body>
    </html>
  );
}
