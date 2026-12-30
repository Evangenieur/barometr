/**
 * The home page for links that hold a view (/?country=FR&domain=pmi): next.config.mjs sends them
 * here, so that their preview on social networks describes that view. The address stays the same.
 */
import type { Metadata } from 'next';
import { describeShareView, readShareView, shareImagePath } from '@/lib/share';
import type { ShareParams } from '@/lib/share';

export { default } from '../page';

const OG_LOCALES = { fr: 'fr_FR', en: 'en_US', es: 'es_ES' };

export function generateMetadata({ searchParams }: { searchParams: ShareParams }): Metadata {
  const view = readShareView(searchParams);
  const { title, description } = describeShareView(view);
  const images = [{ url: shareImagePath(view), width: 1200, height: 630, alt: title, type: 'image/png' }];
  return {
    openGraph: { title, description, type: 'website', siteName: 'Barometr', locale: OG_LOCALES[view.locale], images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
