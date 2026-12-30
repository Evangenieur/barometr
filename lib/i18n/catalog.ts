/**
 * French, English and Spanish sit next to the data they describe. The other languages have one
 * file each, keyed by the English text and downloaded only when that language is chosen. A text
 * that changes in English therefore falls back to English until it is translated again.
 */
import type { Locale, SourceLocale } from '@/lib/domains/types';

type Catalog = Record<string, string>;

const LOADERS: Record<Exclude<Locale, SourceLocale>, () => Promise<{ default: Catalog }>> = {
  pt: () => import('./catalogs/pt.json'),
  id: () => import('./catalogs/id.json'),
  zh: () => import('./catalogs/zh.json'),
  hi: () => import('./catalogs/hi.json'),
  bn: () => import('./catalogs/bn.json'),
  ar: () => import('./catalogs/ar.json'),
  ur: () => import('./catalogs/ur.json'),
};

const loaded: Partial<Record<Locale, Catalog>> = {};

/** To await before rendering in that language */
export async function loadCatalog(locale: Locale): Promise<void> {
  if (loaded[locale] || !(locale in LOADERS)) return;
  loaded[locale] = (await LOADERS[locale as keyof typeof LOADERS]()).default;
}

export function translate(english: string, locale: Locale): string | undefined {
  return loaded[locale]?.[english];
}
