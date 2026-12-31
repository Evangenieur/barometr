import type { Locale } from '@/lib/domains/types';
import { readLocale } from '@/lib/i18n/locales';

const KEY = 'barometr.lang';

/** Opened from its icon, without the browser around it */
export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** The icon always opens the same address, which holds no language: the app keeps the last one */
export function keptLocale(): Locale | undefined {
  try {
    return isInstalled() ? readLocale(localStorage.getItem(KEY)) : undefined;
  } catch {
    return undefined; // storage blocked
  }
}

export function keepLocale(locale: Locale): void {
  try {
    if (isInstalled()) localStorage.setItem(KEY, locale);
  } catch { /* storage blocked: the next opening is in the first language */ }
}
