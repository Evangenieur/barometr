import { MAP_COLOR_STOPS } from '@/lib/scoring';

export interface Position {
  rank: number;
  total: number;
  /** Countries at this rank, this one included */
  ties: number;
}

/** Other countries share its rank */
export const isTied = (position: Position | null): boolean => position !== null && position.ties > 1;

export type Place = 1 | 2 | 3 | 'last';

/** Being first of six countries, or with forty others, is nothing to point out */
const MIN_COUNTRIES = 10;
const MAX_TIES = 3;

export function placeOf(position: Position | null): Place | null {
  if (!position || position.total < MIN_COUNTRIES || position.ties > MAX_TIES) return null;
  if (position.rank <= 3) return position.rank as Place;
  return position.rank + position.ties - 1 === position.total ? 'last' : null;
}

/**
 * Places of a few countries among themselves, from their ranks in the world, null without a figure. Three cups, and the
 * last one's mark for the fourth: with two or three countries, a cup says enough. Nothing when they are all equal.
 */
export function placesAmong(ranks: (number | null)[]): (Place | null)[] {
  const known = ranks.filter((rank) => rank !== null);
  if (new Set(known).size < 2) return ranks.map(() => null);
  return ranks.map((rank) => {
    if (rank === null) return null;
    const place = 1 + known.filter((other) => other < rank).length;
    return place <= 3 ? (place as Place) : 'last';
  });
}

/** A rank on the map's scale, from 0 for the last to 100 for the first; null: too few countries to rank */
export function rankScore(position: Position | null): number | null {
  if (!position || position.total < MIN_COUNTRIES) return null;
  // Many countries tied share the middle of their places: no bright green for a first place held by forty
  const place = position.rank + (position.ties - 1) / 2;
  return (100 * (position.total - place)) / (position.total - 1);
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Colour of a rank, on the map's scale from last to first. The ends are lightened to stay readable as text. */
export function rankColor(position: Position | null): string | undefined {
  const score = rankScore(position);
  if (score === null) return undefined;
  const i = Math.max(1, MAP_COLOR_STOPS.findIndex(([stop]) => stop >= score));
  const [[low, from], [high, to]] = [MAP_COLOR_STOPS[i - 1]!, MAP_COLOR_STOPS[i]!];
  const share = (score - low) / (high - low);
  const white = (0.25 * Math.abs(score - 50)) / 50;
  const [a, b] = [channels(from), channels(to)];
  return `rgb(${a.map((v, k) => {
    const mixed = v + (b[k]! - v) * share;
    return Math.round(mixed + (255 - mixed) * white);
  }).join(' ')})`;
}
