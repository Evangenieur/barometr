/**
 * A recording that goes from one map to another: same places, same country, same years. What falls outside
 * the years of the new map is set aside, for the next one that has them. The latest year stands for today's figures,
 * whichever it is: what was done there goes to the latest year of the new map.
 * Comments stay behind: they speak of the figures of one map. The recorder keeps them for when it opens again.
 */
import { isRowMark } from '@/lib/marks';
import { isStill, marksOf, placesOf } from '@/lib/replay/edit';
import type { NavState } from '@/lib/domains/types';
import type { Replay } from '@/lib/replay/codec';
import type { Key } from '@/lib/replay/path';

export const viewOf = ({ domainId, indicatorId }: NavState): string => `${domainId ?? ''}/${indicatorId ?? ''}`;

/** The same recording on the map now open. The circles that stood for the map before go with it. */
function onView({ stacks, keys, rests, hasStart }: Omit<Replay, 'notes'>, nav: NavState): Replay {
  const { domainId, indicatorId, countryCode } = nav;
  return {
    stacks: stacks.map((stack) => {
      const own = stack.nav.marks.filter((mark) => !isRowMark(mark) && mark !== 'global');
      const marks = stack.nav.countryCode === null ? [] : stack.nav.countryCode === countryCode && nav.marks.length > 0 ? nav.marks : own;
      return { ...stack, nav: { ...stack.nav, domainId, indicatorId, marks } };
    }),
    keys,
    rests,
    notes: [],
    hasStart,
  };
}

/** What was done on the latest year, `from`, goes to `to`; the move there lasts as long, if there is time for it */
function withEnd({ stacks, keys, rests, hasStart }: Replay, from: number, to: number): Replay {
  if (from === to) return { stacks, keys, rests, notes: [], hasStart };
  const i = keys.findIndex(({ year }) => year === from);
  const before = keys.filter(({ year }, k) => k < i && year < to);
  const stood = before[before.length - 1];
  const moved = i > 0 && stood ? [
    ...before,
    ...(to - from + keys[i - 1]!.year > stood.year ? [{ ...stood, year: to - from + keys[i - 1]!.year }] : []),
    { ...keys[i]!, year: to },
  ] : keys;
  const last = stacks.findIndex(({ year }, k) => k > 0 && year === from);
  return {
    stacks: last === -1 ? stacks : [...stacks.filter(({ year }, k) => k === 0 || (k < last && year < to)), { ...stacks[last]!, year: to, nav: { ...stacks[last]!.nav, year: to } }],
    keys: moved,
    rests,
    notes: [],
    hasStart,
  };
}

/**
 * What it shows of these years. The keyframe of the start is always on their first one: brought back to it when they begin
 * earlier; when they begin later, it stands for all that was done before, as the map would be by then. A place the map
 * was leaving for later stays out.
 */
function within(replay: Omit<Replay, 'notes'>, first: number, last: number): Replay {
  const { stacks, keys, rests } = replay;
  // The pause of the start goes with it
  const rest = rests.find(({ year }) => year === stacks[0]!.year) ?? rests.find(({ year }) => year === first);
  const start = stacks.findLast(({ year }) => year <= first) ?? stacks[0]!;
  const place = keys.findLast(({ year }) => year <= first) ?? keys[0]!;
  return {
    stacks: [
      { ...start, year: first, nav: { ...start.nav, year: null } },
      ...stacks.filter(({ year }, i) => i > 0 && year > first && year <= last),
    ],
    rests: [...(rest ? [{ ...rest, year: first }] : []), ...rests.filter((other) => other !== rest && other.year > first && other.year <= last)],
    notes: [],
    hasStart: placesOf(replay).some((year, i) => year <= first || (i === 0 && replay.hasStart)),
    keys: [{ ...place, year: first }, ...keys.filter(({ year }) => year > first && year <= last)],
  };
}

/** Set aside while another map is open */
export interface Carried {
  whole: Replay;
  /** The map it was made on, and its latest year */
  view: string;
  end: number;
  /** What was shown of it on the map open since, to know whether the visitor changed something there */
  shown: { hash: string | null; first: number; last: number } | null;
}

export function bring({ whole, view, end }: Carried, nav: NavState, years: number[]): Replay {
  const last = years[years.length - 1]!;
  return within(withEnd(view === viewOf(nav) ? whole : onView(whole, nav), end, last), years[0]!, last);
}

/** With what the visitor changed on the map they are leaving. null: they erased everything. */
export function changed({ whole, end: latest, shown }: Carried, replay: Replay | null, nav: NavState): Replay | null {
  const { first, last } = shown!;
  const { stacks, keys, rests } = onView(whole, nav);
  const { stacks: [start], keys: [place] } = within({ stacks, keys, rests }, first, last);
  const middle = replay ?? { stacks: [start!], keys: [place!], rests: [], hasStart: undefined };
  const end = middle.keys[middle.keys.length - 1]!;
  // What was on the latest year was shown on the one of this map
  const later = keys.filter(({ year }) => year > last && year !== latest);
  while (later.length > 0 && isStill(keys[keys.indexOf(later[later.length - 1]!) - 1]!, later[later.length - 1]!)) later.pop();
  // It leaves for what comes after when it did before
  const leaves = Math.max(first, ...keys.map(({ year }) => year).filter((year) => year <= last));
  const wait: Key[] = later.length > 0 && leaves > end.year ? [{ ...end, year: leaves }] : [];
  // Nothing but the start was on the years this map does not have: it is the same one, and has just been seen
  const from = stacks[0]!.year;
  const isSameStart = from < first && !placesOf({ stacks, keys }).some((year) => year <= first);
  const before = isSameStart ? [] : stacks.filter(({ year }) => year < first);
  const begun = isSameStart ? [{ ...middle.stacks[0]!, year: from }, ...middle.stacks.slice(1)] : middle.stacks;
  const held = isSameStart ? [{ ...middle.keys[0]!, year: from }, ...middle.keys] : [...keys.filter(({ year }) => year < first), ...middle.keys];
  // That of the start was brought to the first year of this map
  const isOwn = from >= first || rests.some(({ year }) => year === from) || !rests.some(({ year }) => year === first);
  const paused = [
    ...rests.filter(({ year }) => (year < first && year !== from) || year > last),
    ...middle.rests.map((rest) => (rest.year === first && isOwn && from < first ? { ...rest, year: from } : rest)),
  ].sort((a, b) => a.year - b.year);
  const all = {
    rests: paused,
    notes: [],
    hasStart: from < first && !isSameStart ? whole.hasStart : replay?.hasStart,
    stacks: [...before, ...begun, ...stacks.filter(({ year }) => year > last && year !== latest)]
      .map((stack, i) => ({ ...stack, nav: { ...stack.nav, year: i === 0 ? null : stack.year } })),
    keys: [...held, ...wait, ...later],
  };
  return marksOf(all).length > 0 ? all : null;
}
