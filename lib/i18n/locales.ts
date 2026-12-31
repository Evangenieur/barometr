/**
 * Languages of the site: the ten with the most speakers, native or not (Ethnologue 2026), and Japanese.
 * To add one: list it here, then write lib/i18n/catalogs/<id>.json (see scripts/check-translations.mts).
 */
import type { Locale } from '@/lib/domains/types';

interface LocaleInfo {
  id: Locale;
  /** In its own language, as shown in the list */
  name: string;
  /** For Intl: 0-9 digits everywhere, like the year dial and the images */
  tag: string;
  /** For the previews on social networks */
  og: string;
  dir: 'ltr' | 'rtl';
  colon: string;
  /** Between two parts of a sentence, and between two sentences */
  comma: string;
  stop: string;
}

const LATIN = { dir: 'ltr', colon: ': ', comma: ', ', stop: '. ' } as const;

export const LOCALES: readonly LocaleInfo[] = [
  { id: 'fr', name: 'Français',         tag: 'fr',            og: 'fr_FR', ...LATIN, colon: ' : ' },
  { id: 'en', name: 'English',          tag: 'en',            og: 'en_US', ...LATIN },
  { id: 'es', name: 'Español',          tag: 'es',            og: 'es_ES', ...LATIN },
  { id: 'pt', name: 'Português',        tag: 'pt-BR',         og: 'pt_BR', ...LATIN },
  { id: 'id', name: 'Bahasa Indonesia', tag: 'id',            og: 'id_ID', ...LATIN },
  { id: 'zh', name: '简体中文',          tag: 'zh-CN',         og: 'zh_CN', dir: 'ltr', colon: '：', comma: '，', stop: '。' },
  { id: 'hi', name: 'हिन्दी',             tag: 'hi-u-nu-latn',  og: 'hi_IN', ...LATIN, stop: '। ' },
  { id: 'bn', name: 'বাংলা',             tag: 'bn-u-nu-latn',  og: 'bn_BD', ...LATIN, stop: '। ' },
  { id: 'ar', name: 'العربية',           tag: 'ar-u-nu-latn',  og: 'ar_AR', dir: 'rtl', colon: ': ', comma: '، ', stop: '. ' },
  { id: 'ur', name: 'اردو',              tag: 'ur-u-nu-latn',  og: 'ur_PK', dir: 'rtl', colon: ': ', comma: '، ', stop: '۔ ' },
  { id: 'ja', name: '日本語',            tag: 'ja',            og: 'ja_JP', dir: 'ltr', colon: '：', comma: '、', stop: '。' },
];

const BY_ID = Object.fromEntries(LOCALES.map((l) => [l.id, l])) as Record<Locale, LocaleInfo>;

export const localeInfo = (locale: Locale): LocaleInfo => BY_ID[locale];

/** 'hi' → 'hi', anything the site does not speak → undefined */
export function readLocale(value: string | null | undefined): Locale | undefined {
  return LOCALES.find(({ id }) => id === value)?.id;
}
