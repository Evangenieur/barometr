import type { Locale } from '@/lib/domains/types';

/** Raw indicator value, with as many decimals as its magnitude calls for */
export function formatValue(value: number, locale: Locale): string {
  const abs = Math.abs(value);
  const maximumFractionDigits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
  return value.toLocaleString(locale, { maximumFractionDigits });
}

/** Ordinal suffix for a rank: 1er, 2e · 1st, 2nd · 1.º */
export function ordinalSuffix(n: number, locale: Locale): string {
  if (locale === 'fr') return n === 1 ? 'er' : 'e';
  if (locale === 'es') return '.º';
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}
