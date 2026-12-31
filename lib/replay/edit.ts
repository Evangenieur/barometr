/**
 * Keyframes: one per year at most, with the view and the place of the map that year. The map stays on one
 * until it leaves for the next. A long gesture keeps only the years it can't do without.
 */
import { pickKeys, poseAt, worldPx } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Replay, Stack } from '@/lib/replay/codec';
import type { Key, Pose } from '@/lib/replay/path';

/** Rounding moves the keys that much without a gesture */
const STILL = { px: 6, zoom: 1 / 24, bearing: 1.5 };
/** The map moves by itself to show a country just chosen, or its panel: it is there in the year of the choice */
const TOGETHER_YEARS = 2;
/** Part of the screen's half diagonal by which the map can stray from a gesture on its way: only its turns count, and where it ends */
const LOOSE = 0.45;
const CLOSE_YEARS = 2;

const isStill = (a: Pose, b: Pose) =>
  Math.hypot(a.x - b.x, a.y - b.y) * worldPx(b.zoom) <= STILL.px
  && Math.abs(a.zoom - b.zoom) <= STILL.zoom && Math.abs(a.bearing - b.bearing) <= STILL.bearing;

/** The same thing on the screen, whatever the year */
export const showsSame = (a: NavState, b: NavState): boolean =>
  a.domainId === b.domainId && a.indicatorId === b.indicatorId && a.countryCode === b.countryCode
  && a.showsValues === b.showsValues && a.marks.join() === b.marks.join();

const choicesOf = (stacks: Stack[]) => stacks.filter(({ nav }, i) => i > 0 && !showsSame(nav, stacks[i - 1]!.nav));

/** The years with a keyframe; the first view is not one */
export function marksOf({ stacks, keys }: Replay): number[] {
  const arrivals = keys.filter((key, i) => i > 0 && !isStill(keys[i - 1]!, key));
  return [...new Set([...arrivals, ...choicesOf(stacks)].map(({ year }) => year))].sort((a, b) => a - b);
}

/** Where the map goes, and the year it leaves the place before */
interface Arrival { year: number; leaves: number; pose: Pose }

function arrivalsOf(keys: Key[], reach: number, kept: number[]): Arrival[] {
  const arrivals: Arrival[] = [];
  const go = (from: number, to: number) => {
    const positions = Array.from({ length: to - from + 1 }, (_, k) => poseAt(keys, from + k));
    const stops = pickKeys(positions, from, reach, LOOSE * reach).slice(1);
    let leaves = from;
    for (const { year, ...pose } of stops.length > 0 ? stops : [{ year: to, ...poseAt(keys, to) }]) {
      arrivals.push({ year, leaves, pose });
      leaves = year;
    }
  };
  for (let i = 1; i < keys.length; i++) {
    if (isStill(keys[i - 1]!, keys[i]!)) continue;
    let from = keys[i - 1]!.year;
    while (i + 1 < keys.length && !isStill(keys[i]!, keys[i + 1]!)) i++;
    const to = keys[i]!.year;
    for (const year of [...kept.filter((k) => k > from && k < to), to]) {
      go(from, year);
      from = year;
    }
  }
  // Two so close are one
  return arrivals.filter(({ year }, i) => {
    const next = arrivals[i + 1];
    if (kept.includes(year) || !next || next.leaves !== year || next.year - year > CLOSE_YEARS) return true;
    next.leaves = arrivals[i]!.leaves;
    return false;
  });
}

/** `years`: those the dial stops on, to be able to go to each keyframe; null when any will do. `kept`: keyframes there before, in order. */
export function toKeyframes({ stacks, keys }: Replay, years: number[] | null, kept: number[] = []): Replay {
  const first = stacks[0]!;
  const stops = years?.filter((year) => year > first.year);
  const near = (year: number) => (!stops?.length ? Math.max(year, first.year + 1)
    : stops.reduce((best, stop) => (Math.abs(stop - year) < Math.abs(best - year) ? stop : best)));

  const choices = choicesOf(stacks);
  const byYear = new Map([[first.year, first]]);
  for (const stack of stacks.slice(1)) {
    const year = near(stack.year);
    byYear.set(year, { ...stack, year, nav: { ...stack.nav, year } });
  }

  const start: Key = { ...keys[0]!, year: first.year };
  const placed: Key[] = [start];
  const byStop = new Map<number, Arrival>();
  // A choice is a stop of its own, even on the way
  const stays = [...new Set([...kept, ...choices.map(({ year }) => year)])].sort((a, b) => a - b);
  for (const arrival of arrivalsOf(keys, Math.hypot(first.frame.width, first.frame.height) / 2, stays)) {
    const choice = kept.includes(arrival.year) ? undefined : choices.find(({ year }) =>
      arrival.year === year - 1 || (arrival.year > year && arrival.year <= year + TOGETHER_YEARS && arrival.leaves >= year - 1));
    const year = near(choice ? choice.year : arrival.year);
    const same = byStop.get(year);
    byStop.set(year, { ...arrival, year, leaves: Math.min(arrival.leaves, year - 1, same?.leaves ?? Infinity) });
  }
  for (const { year, leaves, pose } of [...byStop.values()].sort((a, b) => a.year - b.year)) {
    const before = placed[placed.length - 1]!;
    if (leaves > before.year) placed.push({ ...before, year: leaves });
    placed.push({ ...pose, year });
  }
  return { stacks: [...byYear.values()].sort((a, b) => a.year - b.year), keys: placed };
}

/** Without the keyframe of that year: the map stays on the one before until it leaves for the next */
export function without({ stacks, keys }: Replay, year: number): Replay {
  const at = stacks.findIndex((stack, i) => i > 0 && stack.year === year);
  let after = at;
  // The years that only changed the room left to the map go with the choice
  if (at > 0) while (after < stacks.length && showsSame(stacks[after]!.nav, stacks[at]!.nav)) after++;

  const i = keys.findIndex((key) => key.year === year);
  const before = keys[i - 1];
  const isPlace = before !== undefined && !isStill(before, keys[i]!);
  let next = i + 1;
  while (isPlace && next < keys.length && isStill(keys[i]!, keys[next]!)) next++;
  const leaves = keys[next - 1]?.year;
  return {
    stacks: at > 0 ? [...stacks.slice(0, at), ...stacks.slice(after)] : stacks,
    keys: !isPlace ? keys : [
      ...keys.slice(0, i),
      // It left this one that year; without a stay, it goes straight from the one before to the next
      ...(next < keys.length && next > i + 1 ? [{ ...before, year: leaves! }] : []),
      ...keys.slice(next),
    ],
  };
}
