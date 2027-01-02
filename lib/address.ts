/**
 * The address of the map. After the # sign comes what was recorded: that of a link, which plays when the page opens,
 * or the visitor's own work, which waits for them as they left it. The entry of the history tells them apart: a link
 * just opened has nothing there, a page loaded again finds what it wrote.
 */
import { isInstalled } from '@/lib/installed';

/** Favourites of the link: see lib/linkFavorites.ts */
export const FAVORITES_PARAM = 'f=';
const partsOf = (hash: string): string[] => hash.replace(/^#/, '').split('&').filter(Boolean);
export const recordingIn = (hash: string): string => partsOf(hash).find((part) => !part.startsWith(FAVORITES_PARAM)) ?? '';

export interface Work {
  /** As in the address; '' when nothing of it is on this map */
  recording: string;
  /** What the recorder keeps for the other maps */
  aside?: unknown;
  /** Left as it is until the visitor asks to change it */
  isLocked?: boolean;
}

let own: Work | null = null;
/** The page has just loaded: the address can be written before the map, which comes a little later, has read what it holds */
let isUnread = true;
/** Left for the About page */
let parked: Work | null = null;

const markOf = (): Work | undefined => (window.history.state as { barometr?: Work } | null)?.barometr;
export const isOwnWork = (): boolean => own !== null;
/** The entry of the history has lost it */
export const isUnmarked = (): boolean => own !== null && markOf() === undefined;

/** What the page loaded again finds of the visitor's own. `isBack`: from the About page, by a link that does not hold it. */
export function openWork(isBack: boolean): Work | null {
  reopenApp();
  isUnread = false;
  const mark = markOf();
  own = mark && mark.recording === recordingIn(window.location.hash) ? mark : isBack ? parked : null;
  parked = null;
  return own;
}
/** From now on the address follows the work of the visitor; null: there is none left */
export function setWork(work: Work | null): void {
  // Another link was just pasted over this page, which is about to load again
  if (!isFromOutside) own = work;
}
/** The map is gone */
export function parkWork(): void {
  parked = own;
  own = null;
}

/** An address typed or pasted over this one, rather than one of its own that comes back */
let isFromOutside = false;
export const cameFromOutside = (): boolean => isFromOutside;
export function noteArrival(): void {
  isFromOutside = window.history.state === null && window.location.hash !== '';
  if (isFromOutside) own = null;
}

/** `url`: without what follows the # sign, which stays or follows the recording */
export function writeAddress(url: string, { isNew = false, dropsFavorites = false } = {}): void {
  const parts = partsOf(window.location.hash);
  const favorites = dropsFavorites ? [] : parts.filter((part) => part.startsWith(FAVORITES_PARAM));
  const work = own ?? (isUnread ? markOf() : null) ?? null;
  const others = work ? [work.recording] : markOf() ? [] : parts.filter((part) => !part.startsWith(FAVORITES_PARAM));
  const hash = [...others, ...favorites].filter(Boolean).join('&');
  window.history[isNew ? 'pushState' : 'replaceState'](work && { barometr: work }, '', url + (hash && `#${hash}`));
  keepForApp();
}
/** Writes again what follows the # sign */
export const refreshAddress = (): void => writeAddress(window.location.pathname + window.location.search);

// ─── Installed app ──────────────────────────────────────────────────────────

/** It has no address to load again: closed by the phone, it opens on its first page. The work of the day is found again. */
const KEY = 'barometr.work';
const KEPT_MS = 24 * 3600 * 1000;

function keepForApp(): void {
  try {
    if (!isInstalled()) return;
    if (own) localStorage.setItem(KEY, JSON.stringify({ url: window.location.pathname + window.location.search + window.location.hash, work: own, at: Date.now() }));
    else if (parked === null) localStorage.removeItem(KEY);
  } catch { /* storage blocked: the app opens on its first page */ }
}

/** Before anything reads the address */
export function reopenApp(): void {
  try {
    if (!isInstalled() || markOf()) return;
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { url: string; work: Work; at: number } | null;
    const { pathname, search, hash } = window.location;
    if (!kept || Date.now() - kept.at > KEPT_MS) return;
    // Bare, or put back by the phone itself; any other address was asked for
    const isBare = search === '' && hash === '' && kept.url.replace(/[?#].*/, '') === pathname;
    if (isBare || kept.url === pathname + search + hash) window.history.replaceState({ ...window.history.state, barometr: kept.work }, '', kept.url);
  } catch { /* storage blocked, or not ours */ }
}
