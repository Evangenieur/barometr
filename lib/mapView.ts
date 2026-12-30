/**
 * The part of the map on screen, kept in the address so that a shared link opens on the same place.
 * Written as its four edges rather than a centre and a zoom: a phone and a computer then show the
 * same countries. Absent until the visitor moves the map: every screen then has its own start.
 */
export type Bounds = [west: number, south: number, east: number, north: number];

export const VIEW_PARAM = 'view';
/** Beyond it, the map's projection has nothing to show */
const MAX_LAT = 85;
/** Safari refuses more than a hundred changes of address in thirty seconds */
const WRITE_DELAY_MS = 350;

let current: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function parseView(text: string | null): Bounds | null {
  if (!text || !/^-?\d+(\.\d+)?(_-?\d+(\.\d+)?){3}$/.test(text)) return null;
  const [west, south, east, north] = text.split('_').map(Number) as Bounds;
  const isOnMap = west < east && Math.abs(west) <= 540 && Math.abs(east) <= 540
    && south < north && south >= -MAX_LAT && north <= MAX_LAT;
  return isOnMap ? [west, south, east, north] : null;
}

const write = ([west, south, east, north]: Bounds) =>
  [west, Math.max(-MAX_LAT, south), east, Math.min(MAX_LAT, north)].map((n) => String(Number(n.toFixed(2)))).join('_');

/** What the address of the map must hold, null for the usual start */
export const currentView = (): string | null => current;

/**
 * The view a link opens on; it stays in the address until the map moves. Read by whichever comes
 * first, the map or the first writing of the address.
 */
export function openingView(): Bounds | null {
  if (current === null) {
    const bounds = parseView(new URLSearchParams(window.location.search).get(VIEW_PARAM));
    if (bounds) current = write(bounds);
  }
  return parseView(current);
}

export function keepView(bounds: Bounds): void {
  current = write(bounds);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const url = new URL(window.location.href);
    if (current === null || url.searchParams.get(VIEW_PARAM) === current) return;
    url.searchParams.set(VIEW_PARAM, current);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, WRITE_DELAY_MS);
}

/** The map is gone: its address must not be written over the next page's */
export function stopWritingView(): void {
  clearTimeout(timer);
}
