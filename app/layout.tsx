import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from './providers';
import { COUNTRIES_URL } from '@/lib/countryShapes';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// A preview deployment draws its own images
const siteUrl = process.env.VERCEL_ENV === 'preview'
  ? `https://${process.env.VERCEL_URL}`
  : process.env.NEXT_PUBLIC_SITE_URL ?? 'https://barometr.vercel.app';

const title = 'Barometr — Observatoire mondial des équilibres socio-économiques';
const description =
  'Explorez et comparez les pays du monde sur des dimensions sociales, économiques et environnementales grâce à des scores météo lisibles.';
// Links that hold a view have their own: app/view/page.server.tsx
const images = [{ url: basePath ? `${siteUrl}/og-image.png` : '/og/', width: 1200, height: 630, alt: 'Barometr' }];

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  openGraph: { title, description, type: 'website', siteName: 'Barometr', locale: 'fr_FR', images },
  twitter: { card: 'summary_large_image', title, description, images },
  manifest: `${basePath}/manifest.webmanifest`,
  // Once on the home screen of an iPhone, along with the manifest
  appleWebApp: { capable: true, title: 'Barometr', statusBarStyle: 'black' },
};

export const viewport: Viewport = { themeColor: '#0B1219' };

export default function RootLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <link
          rel="preload"
          href={COUNTRIES_URL}
          as="fetch"
          crossOrigin="anonymous"
        />
      </head>
      <body className="bg-void text-text-primary font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
