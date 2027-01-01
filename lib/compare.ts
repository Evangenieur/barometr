/**
 * Several countries side by side. The one whose panel is open is one of them; the order they were chosen in gives
 * each its colour, on the map, on the dial and in the panel. Kept in the address: &with=FR.DE.
 */
import type { NavState } from '@/lib/domains/types';

/** Off the scales of the map, which run from red to green, or in blue: the colour says who, the height how much */
export const COMPARE_COLORS = ['#FFFFFF', '#A06BFF', '#3FE0F5', '#FFA6DC'] as const;
export const MAX_COMPARED = COMPARE_COLORS.length;
/** Around the countries chosen, the others step back on the map: their colours can still be read */
export const SHADE = 0.38;
export const SHADE_MS = 350;
const SEPARATOR = '.';
/** One and the same: a new array would draw everything again */
const NONE: string[] = [];

/** In their order; none unless there are at least two */
export const comparedIn = ({ countryCode, compared }: Pick<NavState, 'countryCode' | 'compared'>): string[] =>
  (countryCode !== null && compared && compared.length > 1 && compared.includes(countryCode) ? compared : NONE);

export const isSameCompared = (a: NavState, b: NavState): boolean => comparedIn(a).join() === comparedIn(b).join();

/** With that country, or without it when it was there already. The last one makes room when there are too many. */
export function withCountry(nav: NavState, code: string): NavState {
  const { countryCode } = nav;
  if (countryCode === null) return { ...nav, countryCode: code, compared: NONE, marks: [] };
  const all = comparedIn(nav);
  if (all.includes(code)) {
    const left = all.filter((other) => other !== code);
    const next = code === countryCode ? left[0]! : countryCode;
    return { ...nav, countryCode: next, compared: left.length > 1 ? left : NONE, marks: next === countryCode ? nav.marks : [] };
  }
  if (code === countryCode) return nav;
  const before = all.length > 0 ? all : [countryCode];
  const kept = before.length < MAX_COMPARED ? before
    : before.filter((other) => other !== before.findLast((one) => one !== countryCode));
  // The gauge of the panel, and its circle, make room for the others
  return { ...nav, compared: [...kept, code], marks: nav.indicatorId === null ? nav.marks : nav.marks.filter((mark) => mark !== 'score') };
}

export const writeCompared = (nav: NavState): string => comparedIn(nav).join(SEPARATOR);
export function readCompared(text: string | null, countryCode: string | null): string[] {
  if (!text || countryCode === null) return NONE;
  const codes = [...new Set(text.split(SEPARATOR).filter((code) => /^[A-Z]{2}$/.test(code)))].slice(0, MAX_COMPARED);
  return codes.length > 1 && codes.includes(countryCode) ? codes : NONE;
}
