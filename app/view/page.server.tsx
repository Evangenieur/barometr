/**
 * The home page for links that hold a view (/?country=FR&domain=pmi): next.config.mjs sends them
 * here, so that their preview on social networks describes that view. The address stays the same.
 */
import type { Metadata } from 'next';
import { loadCatalog } from '@/lib/i18n/catalog';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { ui } from '@/lib/utils/i18n';
import { describeShareView, readShareView, shareImagePath } from '@/lib/share';
import type { ShareParams } from '@/lib/share';

export { default } from '../page';

export async function generateMetadata({ searchParams }: { searchParams: ShareParams }): Promise<Metadata> {
  const locale = readLocale(typeof searchParams.lang === 'string' ? searchParams.lang : null) ?? 'fr';
  await loadCatalog(locale);
  const view = await readShareView(searchParams);
  const { title, description } = describeShareView(view);
  const images = [{ url: shareImagePath(view), width: 1200, height: 630, alt: title, type: 'image/png' }];
  return {
    title: ui('siteTitle', locale),
    description: ui('siteDescription', locale),
    openGraph: { title, description, type: 'website', siteName: 'Barometr', locale: localeInfo(locale).og, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
