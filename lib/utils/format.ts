import type { Locale } from '@/lib/domains/types';

/** Raw indicator value, with as many decimals as its magnitude calls for */
export function formatValue(value: number, locale: Locale): string {
  const abs = Math.abs(value);
  const maximumFractionDigits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
  return value.toLocaleString(locale, { maximumFractionDigits });
}

/** '2026' → 2026, '2026-12' → déc. 2026 */
export function formatPeriod(period: string, locale: Locale): string {
  const [year, month] = period.split('-');
  if (month === undefined) return period;
  return new Date(Date.UTC(Number(year), Number(month) - 1, 1))
    .toLocaleDateString(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Ordinal suffix for a rank: 1er, 2e · 1st, 2nd · 1.º */
export function ordinalSuffix(n: number, locale: Locale): string {
  if (locale === 'fr') return n === 1 ? 'er' : 'e';
  if (locale === 'es') return '.º';
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}

/** Same, but with a decimal kept above 100: next to a change, '119' then '+1,9' would not add up to '120' */
export function formatHeadline(value: number, locale: Locale): string {
  return Math.abs(value) >= 100 ? value.toLocaleString(locale, { maximumFractionDigits: 1 }) : formatValue(value, locale);
}

/** '+1,6', '−0,4', or null when the rounded difference is zero */
export function formatChange(change: number, locale: Locale): string | null {
  const rounded = Math.round(change * 100) / 100;
  if (rounded === 0) return null;
  return `${rounded > 0 ? '+' : '−'}${formatValue(Math.abs(rounded), locale)}`;
}
