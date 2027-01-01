/**
 * Where the visitor was on the map when they left for the About page, to find it again on the way back.
 * Kept for this tab only: whoever opens the site afresh starts from the address.
 */
import { isSameCompared, readCompared, writeCompared } from '@/lib/compare';
import { readMarks, MARK_SEPARATOR } from '@/lib/marks';
import type { NavState, SheetSize } from '@/lib/domains/types';
import { ANGLE_PARAM, VIEW_PARAM, currentAngle, currentView } from '@/lib/mapView';

export interface Camera {
  center: [number, number];
  zoom: number;
  bearing: number;
  padding: { top: number; bottom: number; left: number; right: number };
}

export const INFO_TABS = ['tabMap', 'tabAbout', 'tabHow', 'tabFilm', 'tabMore'] as const;

/** The long texts, read inside the panel */
export const INFO_PAGES = ['method', 'domains', 'sources', 'guide'] as const;
export type InfoPage = (typeof INFO_PAGES)[number];

export type { SheetSize };

/** The information panel as it was left */
export interface InfoMemory {
  tab: (typeof INFO_TABS)[number];
  page: InfoPage | null;
  /** How far each text was read */
  scroll: Record<string, number>;
  size: SheetSize;
}
export const freshInfo = (): InfoMemory => ({ tab: 'tabMap', page: null, scroll: {}, size: 'part' });

export interface MapMemory {
  nav: NavState;
  camera: Camera | null;
  rightPanel: 'stats' | 'country' | null;
  isStatsOpen: boolean;
  /** null: the panel was closed */
  info: InfoMemory | null;
  /** Year on the dial, the latest one included; null for a view without past years */
  year: number | null;
  isPlaying: boolean;
}

/** Renamed when its content changes, so that an older one is not read */
const KEY = 'barometr-map-3';
let kept: MapMemory | null = null;

export function keepMap(memory: MapMemory): void {
  kept = memory;
  try { sessionStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* storage refused: this page still remembers */ }
}

export function recallMap(): MapMemory | null {
  if (kept) return kept;
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as MapMemory | null; } catch { return null; }
}

export function forgetMap(): void {
  kept = null;
  try { sessionStorage.removeItem(KEY); } catch { /* nothing was stored */ }
}

export const isSameNav = (a: NavState, b: NavState): boolean =>
  a.domainId === b.domainId && a.indicatorId === b.indicatorId && a.countryCode === b.countryCode && a.year === b.year && isSameCompared(a, b);

export function readNav(search: string): NavState {
  const params = new URLSearchParams(search);
  const year = params.get('year') ?? '';
  return {
    domainId:    params.get('domain'),
    indicatorId: params.get('indicator'),
    countryCode: params.get('country'),
    compared: readCompared(params.get('with'), params.get('country')),
    year: /^\d{4}$/.test(year) ? Number(year) : null,
    marks: readMarks(params.get('mark')),
    showsValues: params.get('show') === 'value',
  };
}

/** Everything after the address of the page; French is the default language */
export function navSearch(nav: NavState | null, locale: string): string {
  const params = new URLSearchParams();
  const view = nav && currentView();
  if (view)                   params.set(VIEW_PARAM, view);
  if (view && currentAngle() !== 0) params.set(ANGLE_PARAM, String(currentAngle()));
  if (nav?.domainId)          params.set('domain',    nav.domainId);
  if (nav?.indicatorId)       params.set('indicator', nav.indicatorId);
  if (nav?.countryCode)       params.set('country',   nav.countryCode);
  if (nav && writeCompared(nav)) params.set('with',  writeCompared(nav));
  if (nav && nav.year !== null) params.set('year',    String(nav.year));
  if (nav?.countryCode && nav.marks.length > 0) {
    params.set('mark', nav.marks.join(MARK_SEPARATOR));
    if (nav.showsValues) params.set('show', 'value');
  }
  if (locale !== 'fr')        params.set('lang',      locale);
  const search = params.toString();
  return search ? `?${search}` : '';
}
