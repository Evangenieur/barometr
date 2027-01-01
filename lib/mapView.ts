/**
 * The part of the map on screen, kept in the address so that a shared link opens on the same place.
 * Written as its four edges rather than a centre and a zoom: a phone and a computer then show the
 * same countries. Absent until the visitor moves the map: every screen then has its own start.
 */
import { writeAddress } from '@/lib/address';

export type Bounds = [west: number, south: number, east: number, north: number];

export const VIEW_PARAM = 'view';
/** Bearing of the map in degrees, absent when north is up. The edges are those of the same part of the map set straight. */
export const ANGLE_PARAM = 'angle';
/** The projection draws nothing beyond 85, but the world zoomed out is less high than a phone: its edges are further */
const MAX_LAT = 89.9;
/** Safari refuses more than a hundred changes of address in thirty seconds */
const WRITE_DELAY_MS = 350;

let current: string | null = null;
let angle = 0;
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
export const currentAngle = (): number => angle;

function parseAngle(text: string | null): number {
  const value = text && /^-?\d{1,3}$/.test(text) ? Number(text) : 0;
  return Math.abs(value) <= 180 ? value : 0;
}

/**
 * The view a link opens on; it stays in the address until the map moves. Read by whichever comes
 * first, the map or the first writing of the address.
 */
export function openingView(): Bounds | null {
  if (current === null) {
    const params = new URLSearchParams(window.location.search);
    const bounds = parseView(params.get(VIEW_PARAM));
    if (bounds) {
      current = write(bounds);
      angle = parseAngle(params.get(ANGLE_PARAM));
    }
  }
  return parseView(current);
}

export function keepView(bounds: Bounds, bearing: number): void {
  current = write(bounds);
  angle = Math.round(bearing);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const url = new URL(window.location.href);
    if (current === null || (url.searchParams.get(VIEW_PARAM) === current && parseAngle(url.searchParams.get(ANGLE_PARAM)) === angle)) return;
    url.searchParams.set(VIEW_PARAM, current);
    if (angle === 0) url.searchParams.delete(ANGLE_PARAM);
    else url.searchParams.set(ANGLE_PARAM, String(angle));
    writeAddress(url.pathname + url.search);
  }, WRITE_DELAY_MS);
}

/** The map is gone: its address must not be written over the next page's */
export function stopWritingView(): void {
  clearTimeout(timer);
}
