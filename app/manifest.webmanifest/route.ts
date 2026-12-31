import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** What a phone or a computer needs to install the site as an app. Icons: node scripts/build-icons.mjs */
const MANIFEST: MetadataRoute.Manifest = {
  id: `${BASE_PATH}/`,
  start_url: `${BASE_PATH}/`,
  scope: `${BASE_PATH}/`,
  name: 'Barometr',
  short_name: 'Barometr',
  description: 'Les pays du monde comparés sur des dimensions sociales, économiques et environnementales.',
  lang: 'fr',
  display: 'standalone',
  background_color: '#0B1219',
  theme_color: '#0B1219',
  categories: ['education', 'news'],
  icons: [
    { src: `${BASE_PATH}/icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${BASE_PATH}/icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `${BASE_PATH}/icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

/** A route rather than Next's app/manifest.ts, whose link forgets the base path of GitHub Pages */
export function GET() {
  return new Response(JSON.stringify(MANIFEST), { headers: { 'Content-Type': 'application/manifest+json' } });
}
