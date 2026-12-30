/**
 * The journey of the map: one position per year at most, and a smooth curve from one to the next. A year
 * the curve already passes by closely enough needs none.
 */
export interface Pose {
  /** Centre of the visible part of the map, in shares of the world's width; it goes past 0 and 1 rather than jump */
  x: number;
  y: number;
  zoom: number;
  /** In degrees; it goes past 180 rather than jump */
  bearing: number;
}
export interface Key extends Pose { year: number }

const TILE_SIZE = 512;
export const worldPx = (zoom: number): number => TILE_SIZE * 2 ** zoom;

/** Steps the keys are written in: a position in screen pixels, a zoom, an angle */
export const STEP = { px: 4, zoom: 1 / 32, bearing: 1 };
const DIMENSIONS = ['x', 'y', 'zoom', 'bearing'] as const;

/** Slope at each key, null at the turns and rests, so that the curve never goes past a key (Fritsch–Carlson) */
function slopeAt(keys: Key[], i: number, of: (typeof DIMENSIONS)[number]): number {
  const [before, key, after] = [keys[i - 1], keys[i], keys[i + 1]];
  if (!before || !key || !after) return 0;
  const [h1, h2] = [key.year - before.year, after.year - key.year];
  const [d1, d2] = [(key[of] - before[of]) / h1, (after[of] - key[of]) / h2];
  if (d1 * d2 <= 0) return 0;
  const [w1, w2] = [2 * h2 + h1, h2 + 2 * h1];
  return (w1 + w2) / (w1 / d1 + w2 / d2);
}

function between(keys: Key[], i: number, year: number): Pose {
  const [a, b] = [keys[i]!, keys[i + 1]!];
  const h = b.year - a.year;
  const t = (year - a.year) / h;
  const pose = {} as Pose;
  for (const of of DIMENSIONS) {
    pose[of] = a[of] === b[of] ? a[of]
      : a[of] * (1 + 2 * t) * (1 - t) ** 2 + b[of] * t * t * (3 - 2 * t)
        + h * (slopeAt(keys, i, of) * t * (1 - t) ** 2 + slopeAt(keys, i + 1, of) * t * t * (t - 1));
  }
  // Zooming, the map closes in on one place, which must not move on the screen meanwhile
  const depth = b.zoom - a.zoom;
  const weight = Math.min(1, Math.abs(depth) * 2);
  if (weight > 0.02) {
    const share = (1 - 2 ** (a.zoom - pose.zoom)) / (1 - 2 ** -depth);
    for (const axis of ['x', 'y'] as const) pose[axis] += (a[axis] + (b[axis] - a[axis]) * share - pose[axis]) * weight;
  }
  return pose;
}

/** Where the map is at that moment, most often between two years */
export function poseAt(keys: Key[], year: number): Pose {
  const last = keys.length - 1;
  if (year <= keys[0]!.year) return keys[0]!;
  if (year >= keys[last]!.year) return keys[last]!;
  let [low, high] = [0, last];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (keys[middle]!.year <= year) low = middle;
    else high = middle;
  }
  return between(keys, low, year);
}

/** The key as it will be read back, written from the one before */
export function rounded(key: Key, before: Pose): { key: Key; steps: { x: number; y: number; zoom: number; bearing: number } } {
  const zoomSteps = Math.round((key.zoom - before.zoom) / STEP.zoom);
  const zoom = before.zoom + zoomSteps * STEP.zoom;
  const unit = STEP.px / worldPx(zoom);
  const steps = {
    x: Math.round((key.x - before.x) / unit),
    y: Math.round((key.y - before.y) / unit),
    zoom: zoomSteps,
    bearing: Math.round((key.bearing - before.bearing) / STEP.bearing),
  };
  return {
    key: { year: key.year, zoom, x: before.x + steps.x * unit, y: before.y + steps.y * unit, bearing: before.bearing + steps.bearing * STEP.bearing },
    steps,
  };
}

/** How far apart two positions put the countries on a screen of this size (its half diagonal), in px */
function distance(a: Pose, b: Pose, reach: number): number {
  return Math.hypot(a.x - b.x, a.y - b.y) * worldPx(b.zoom)
    + Math.abs(a.zoom - b.zoom) * Math.LN2 * reach
    + Math.abs(a.bearing - b.bearing) * (Math.PI / 180) * reach;
}

/** One position per year from `first`, in; the fewest keys that stay within `tolerance` px, out */
export function pickKeys(positions: Pose[], first: number, reach: number, tolerance: number): Key[] {
  const last = positions.length - 1;
  const keyOf = (i: number): Key => ({ year: first + i, ...positions[i]! });
  // A map that never moves needs one key
  if (last === 0 || positions.every((p) => distance(p, positions[0]!, reach) <= tolerance / 2)) return [keyOf(0)];
  const keys = [keyOf(0), keyOf(last)];

  /** The worst year of each stretch; a new key only changes the curve around it */
  const worst = (i: number): { year: number; error: number } => {
    let found = { year: -1, error: 0 };
    for (let year = keys[i]!.year + 1; year < keys[i + 1]!.year; year++) {
      const error = distance(between(keys, i, year), positions[year - first]!, reach);
      if (error > found.error) found = { year, error };
    }
    return found;
  };
  const errors = [worst(0)];
  for (;;) {
    let at = 0;
    errors.forEach((e, i) => { if (e.error > errors[at]!.error) at = i; });
    const { year, error } = errors[at]!;
    if (error <= tolerance) return keys;
    keys.splice(at + 1, 0, keyOf(year - first));
    errors.splice(at + 1, 0, { year: -1, error: 0 });
    for (let i = Math.max(0, at - 1); i <= Math.min(errors.length - 1, at + 2); i++) errors[i] = worst(i);
  }
}
