/**
 * Room kept around the countries for what is written over the map: the year at the top, the legend
 * at the bottom. The library stops the map where the world ends, so the northernmost countries could
 * never come out from under the year. Here it stops where the land meets the edge of that text.
 */
import type { Bounds } from '@/lib/mapView';

export interface Margins { top: number; bottom: number; left: number; right: number }
interface Size { width: number; height: number }

const TILE_SIZE = 512;
/** Opened further out, the map has countries too small to be touched; the visitor can still go there */
const MIN_OPENING_ZOOM = 0.4;
/** For the library; lowestZoom sets the real limit */
export const MIN_ZOOM = -1;
/** Share of the world's width that must stay visible at start: the Americas to Japan */
const VISIBLE_WORLD = 0.86;

/** From the pole (0) to the other (1), as drawn on the map */
export const yOfLat = (lat: number): number =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
export const latOfY = (y: number): number =>
  (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90;

/** North of Greenland, and Cape Horn: Antarctica is not drawn */
const NORTH = yOfLat(83.7);
const SOUTH = yOfLat(-56);

const freeWidth = (size: Size, { left, right }: Margins): number => Math.max(1, size.width - left - right);
const freeHeight = (size: Size, { top, bottom }: Margins): number => Math.max(1, size.height - top - bottom);

/** What the interface leaves to the map */
export const freeSize = (size: Size, margins: Margins): Size => ({ width: freeWidth(size, margins), height: freeHeight(size, margins) });

/** Zoom at which the land fills the height between the margins, without showing any country twice */
function zoomOfWholeLand(size: Size, margins: Margins): number {
  const world = Math.max(size.width, freeHeight(size, margins) / (SOUTH - NORTH));
  return Math.max(MIN_OPENING_ZOOM, Math.log2(world / TILE_SIZE));
}

/** The whole height of the land, unless the Americas to Japan already fill the width */
export function initialZoom(size: Size, margins: Margins): number {
  const byWidth = Math.log2(size.width / (TILE_SIZE * VISIBLE_WORLD));
  // On a phone the width never holds the world: the height decides
  return size.width < size.height * 0.75
    ? zoomOfWholeLand(size, margins)
    : Math.max(MIN_OPENING_ZOOM, Math.min(byWidth, zoomOfWholeLand(size, margins)));
}

/**
 * The map can be zoomed out until every country shows at once: the whole width of the world on a screen
 * held upright, the whole height of the land on a wide one. The world is then repeated at its sides,
 * twice at most: a view in the address could not hold more.
 */
export function lowestZoom(size: Size, margins: Margins): number {
  const width = freeWidth(size, margins);
  const world = Math.min(width, Math.max(width / 2, freeHeight(size, margins) / (SOUTH - NORTH)));
  return Math.max(MIN_ZOOM, Math.log2(world / TILE_SIZE));
}

/**
 * Nearest latitude the map can be centred on, between the margins. Zoomed in, neither end of the land
 * goes further than its margin; zoomed out, the land stays between the two.
 */
export function constrainLat(lat: number, zoom: number, size: Size, margins: Margins): number {
  const half = freeHeight(size, margins) / 2 / (TILE_SIZE * 2 ** zoom);
  const northAtMargin = NORTH + half;
  const southAtMargin = SOUTH - half;
  const y = yOfLat(lat);
  const held = Math.min(Math.max(y, Math.min(northAtMargin, southAtMargin)), Math.max(northAtMargin, southAtMargin));
  return held === y ? lat : latOfY(held);
}

/** Edges of what shows between the margins, as they would be with the map set straight around its centre */
export function boundsAround({ lng, lat }: { lng: number; lat: number }, zoom: number, size: Size, margins: Margins): Bounds {
  const world = TILE_SIZE * 2 ** zoom;
  const halfLng = (freeWidth(size, margins) / 2 / world) * 360;
  const halfY = freeHeight(size, margins) / 2 / world;
  return [lng - halfLng, latOfY(yOfLat(lat) + halfY), lng + halfLng, latOfY(yOfLat(lat) - halfY)];
}

/** The way back: the centre and zoom that show these edges whole */
export function cameraOf([west, south, east, north]: Bounds, size: Size, margins: Margins): { center: [number, number]; zoom: number } {
  const [top, bottom] = [yOfLat(north), yOfLat(south)];
  const world = Math.min(freeWidth(size, margins) / ((east - west) / 360), freeHeight(size, margins) / (bottom - top));
  return { center: [(west + east) / 2, latOfY((top + bottom) / 2)], zoom: Math.log2(world / TILE_SIZE) };
}
