/**
 * The pace of the years: steady, but for the pauses the visitor put on some of them. The dial, the map, the recorder
 * and the video all read the time here, so that they stop and set off again together.
 */

/** A pause of the animation on that year */
export interface Rest { year: number; seconds: number }
/** Whole seconds */
export const MAX_REST_S = 10;

/**
 * Years pass from this moment, whether or not they have figures. The dial reads it at each
 * screen refresh, so that it neither waits for the panels nor stops at each edition of a series.
 */
export interface Clock {
  /** When play was asked for: the first year stays a while before the others pass */
  setAt: number;
  startedAt: number;
  from: number;
  yearMs: number;
  /** Those still to come, in order */
  rests: Rest[];
}

const passing = ({ startedAt, from, yearMs, rests }: Clock, now: number): { year: number; isResting: boolean } => {
  let left = Math.max(0, now - startedAt);
  let year = from;
  for (const rest of rests) {
    const way = (rest.year - year) * yearMs;
    if (left < way) break;
    left -= way;
    year = rest.year;
    if (left < rest.seconds * 1000) return { year, isResting: true };
    left -= rest.seconds * 1000;
  }
  return { year: year + left / yearMs, isResting: false };
};
/** Year reached, with its fraction */
export const yearAt = (clock: Clock, now: number): number => passing(clock, now).year;
export const isResting = (clock: Clock, now: number): boolean => now >= clock.startedAt && passing(clock, now).isResting;
/** When that year is reached, before its own pause */
export const dueAt = ({ startedAt, from, yearMs, rests }: Clock, year: number): number =>
  startedAt + (year - from) * yearMs + rests.reduce((sum, rest) => sum + (rest.year < year ? rest.seconds * 1000 : 0), 0);
