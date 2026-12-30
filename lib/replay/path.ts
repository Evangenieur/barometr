/**
 * The journey of the map: a few key positions, and a smooth curve through them. The keys are chosen
 * so that the curve never strays from the recorded gesture by more than a few pixels.
 */
export interface Pose {
  /** Centre of the visible part of the map, in shares of the world's width; it goes past 0 and 1 rather than jump */
  x: number;
  y: number;
  zoom: number;
  /** In degrees; it goes past 180 rather than jump */
  bearing: number;
}
export interface Key extends Pose { tick: number }

export const TICK_MS = 40;
const TILE_SIZE = 512;
export const worldPx = (zoom: number): number => TILE_SIZE * 2 ** zoom;

/** Steps the keys are written in: a position in screen pixels, a zoom, an angle */
export const STEP = { px: 2, zoom: 1 / 64, bearing: 0.5 };
const DIMENSIONS = ['x', 'y', 'zoom', 'bearing'] as const;

/** Slope at each key, null at the turns and rests, so that the curve never goes past a key (Fritsch–Carlson) */
function slopeAt(keys: Key[], i: number, of: (typeof DIMENSIONS)[number]): number {
  const [before, key, after] = [keys[i - 1], keys[i], keys[i + 1]];
  if (!before || !key || !after) return 0;
  const [h1, h2] = [key.tick - before.tick, after.tick - key.tick];
  const [d1, d2] = [(key[of] - before[of]) / h1, (after[of] - key[of]) / h2];
  if (d1 * d2 <= 0) return 0;
  const [w1, w2] = [2 * h2 + h1, h2 + 2 * h1];
  return (w1 + w2) / (w1 / d1 + w2 / d2);
}

function between(keys: Key[], i: number, tick: number): Pose {
  const [a, b] = [keys[i]!, keys[i + 1]!];
  const h = b.tick - a.tick;
  const t = (tick - a.tick) / h;
  const pose = {} as Pose;
  for (const of of DIMENSIONS) {
    pose[of] = a[of] === b[of] ? a[of]
      : a[of] * (1 + 2 * t) * (1 - t) ** 2 + b[of] * t * t * (3 - 2 * t)
        + h * (slopeAt(keys, i, of) * t * (1 - t) ** 2 + slopeAt(keys, i + 1, of) * t * t * (t - 1));
  }
  return pose;
}

/** Where the map is at that moment, which can fall between two ticks */
export function poseAt(keys: Key[], tick: number): Pose {
  const last = keys.length - 1;
  if (tick <= keys[0]!.tick) return keys[0]!;
  if (tick >= keys[last]!.tick) return keys[last]!;
  let [low, high] = [0, last];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (keys[middle]!.tick <= tick) low = middle;
    else high = middle;
  }
  return between(keys, low, tick);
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
    key: { tick: key.tick, zoom, x: before.x + steps.x * unit, y: before.y + steps.y * unit, bearing: before.bearing + steps.bearing * STEP.bearing },
    steps,
  };
}

/** How far apart two positions put the countries on a screen of this size (its half diagonal), in px */
function distance(a: Pose, b: Pose, reach: number): number {
  return Math.hypot(a.x - b.x, a.y - b.y) * worldPx(b.zoom)
    + Math.abs(a.zoom - b.zoom) * Math.LN2 * reach
    + Math.abs(a.bearing - b.bearing) * (Math.PI / 180) * reach;
}

/** One position per tick, in; the fewest keys that stay within `tolerance` px, out */
export function pickKeys(positions: Pose[], reach: number, tolerance: number): Key[] {
  const last = positions.length - 1;
  const keyOf = (tick: number): Key => ({ tick, ...positions[tick]! });
  // A map that never moves needs one key
  if (positions.every((p) => distance(p, positions[0]!, reach) <= tolerance / 2)) return [keyOf(0)];
  const keys = [keyOf(0), keyOf(last)];

  /** The worst tick of each stretch; a new key only changes the curve around it */
  const worst = (i: number): { tick: number; error: number } => {
    let found = { tick: -1, error: 0 };
    for (let tick = keys[i]!.tick + 1; tick < keys[i + 1]!.tick; tick++) {
      const error = distance(between(keys, i, tick), positions[tick]!, reach);
      if (error > found.error) found = { tick, error };
    }
    return found;
  };
  const errors = [worst(0)];
  for (;;) {
    let at = 0;
    errors.forEach((e, i) => { if (e.error > errors[at]!.error) at = i; });
    const { tick, error } = errors[at]!;
    if (error <= tolerance) return keys;
    keys.splice(at + 1, 0, keyOf(tick));
    errors.splice(at + 1, 0, { tick: -1, error: 0 });
    for (let i = Math.max(0, at - 1); i <= Math.min(errors.length - 1, at + 2); i++) errors[i] = worst(i);
  }
}
