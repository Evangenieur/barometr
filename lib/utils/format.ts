import { localeInfo } from '@/lib/i18n/locales';
import type { Locale } from '@/lib/domains/types';

/** Raw indicator value, with as many decimals as its magnitude calls for */
export function formatValue(value: number, locale: Locale): string {
  const abs = Math.abs(value);
  const maximumFractionDigits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
  return value.toLocaleString(localeInfo(locale).tag, { maximumFractionDigits });
}

const turning = new Map<string, Intl.NumberFormat>();

/**
 * A value on the way to `target`: as many decimals as the target may have, even zeros, for a steady width.
 * `isWhole`: the figures of this series never have any.
 */
export function formatTurning(value: number, target: number, isWhole: boolean, locale: Locale, isHeadline = false): string {
  const abs = Math.abs(target);
  const digits = isWhole ? 0 : abs >= 100 ? (isHeadline ? 1 : 0) : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
  const key = `${locale}${digits}`;
  let format = turning.get(key);
  if (!format) {
    format = new Intl.NumberFormat(localeInfo(locale).tag, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    turning.set(key, format);
  }
  return format.format(value);
}

/** '2026' → 2026, '2026-12' → déc. 2026 */
export function formatPeriod(period: string, locale: Locale): string {
  const [year, month] = period.split('-');
  if (month === undefined) return period;
  return new Date(Date.UTC(Number(year), Number(month) - 1, 1))
    .toLocaleDateString(localeInfo(locale).tag, { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** 12 → '12 %', '12%' */
export function formatPercent(percent: number, locale: Locale): string {
  return (percent / 100).toLocaleString(localeInfo(locale).tag, { style: 'percent' });
}

/** Written forms that differ from the rule: 1st to 10th */
const HINDI = ['', 'ला', 'रा', 'रा', 'था', 'वाँ', 'ठा'];
const BENGALI = ['', 'ম', 'য়', 'য়', 'র্থ', 'ম', 'ষ্ঠ', 'ম', 'ম', 'ম', 'ম'];

/** Raised letters after the number are a habit of these languages only */
export const hasRaisedOrdinals = (locale: Locale) => ['fr', 'en', 'es', 'pt'].includes(locale);

/** Ordinal suffix for a rank: 1er, 2e · 1st, 2nd · 1.º; empty where the text around the number does the job */
export function ordinalSuffix(n: number, locale: Locale): string {
  switch (locale) {
    case 'fr': return n === 1 ? 'er' : 'e';
    case 'es': return '.º';
    case 'pt': return 'º';
    case 'hi': return HINDI[n] ?? 'वाँ';
    case 'bn': return BENGALI[n] ?? 'তম';
    case 'en': {
      const tens = n % 100;
      if (tens >= 11 && tens <= 13) return 'th';
      return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
    }
    default: return '';
  }
}

/** Same, but with a decimal kept above 100: next to a change, '119' then '+1,9' would not add up to '120' */
export function formatHeadline(value: number, locale: Locale): string {
  return Math.abs(value) >= 100 ? value.toLocaleString(localeInfo(locale).tag, { maximumFractionDigits: 1 }) : formatValue(value, locale);
}

/** '+1,6', '−0,4', or null when the rounded difference is zero */
export function formatChange(change: number, locale: Locale): string | null {
  const rounded = Math.round(change * 100) / 100;
  if (rounded === 0) return null;
  // The invisible mark keeps the sign on the left of the number in right-to-left text
  const mark = localeInfo(locale).dir === 'rtl' ? '\u200e' : '';
  return `${mark}${rounded > 0 ? '+' : '−'}${formatValue(Math.abs(rounded), locale)}`;
}
