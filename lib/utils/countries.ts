import { localeInfo } from '@/lib/i18n/locales';
import type { Locale } from '@/lib/domains/types';

/** Their long names are administrative ('R.A.S. chinoise de Hong Kong') */
const SHORT_NAMES = new Set(['HK', 'MO', 'PS']);
/** Codes of the map that differ from the data's */
const ALIASES: Record<string, string> = { 'CN-TW': 'TW' };

/** Disputed or uninhabited areas of the map: they have no official code, so no name in the browser */
const UNLISTED: Record<string, string> = {
  XC: 'Cyprus No Mans Area', XD: 'Dhekelia Sovereign Base Area', XE: 'Serranilla Bank', XF: 'Scarborough Reef',
  XG: 'US Naval Base Guantanamo Bay', XI: 'Siachen Glacier', XJ: 'Bajo Nuevo Bank (Petrel Is.)', XL: 'Coral Sea Islands',
  XN: 'Northern Cyprus', XO: 'Indian Ocean Territories', XP: 'Southern Patagonian Ice Field', XR: 'Spratly Islands',
  XS: 'Somaliland', XT: 'Bir Tawil', XU: 'Clipperton Island', XV: 'Ashmore and Cartier Islands', XZ: 'Brazilian Island',
};

const formatters = new Map<string, Intl.DisplayNames>();

/** Name of a country in the page's language; `fallback` for the territories without a code of their own */
export function countryName(geoCode: string, fallback: string, locale: Locale): string {
  const code = ALIASES[geoCode] ?? geoCode;
  if (!/^[A-Z]{2}$/.test(code)) return fallback;
  const style = SHORT_NAMES.has(code) ? 'short' : 'long';
  const key = `${locale} ${style}`;
  let names = formatters.get(key);
  if (!names) {
    names = new Intl.DisplayNames(localeInfo(locale).tag, { type: 'region', style, fallback: 'none' });
    formatters.set(key, names);
  }
  return names.of(code) ?? UNLISTED[code] ?? fallback;
}
