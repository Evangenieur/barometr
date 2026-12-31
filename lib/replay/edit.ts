/**
 * Keyframes: one per year at most, with the view and the place of the map that year. The map stays on one
 * until the change that brings it to the next begins: the year before a change is a key too, without being one
 * to the visitor. A gesture that lasts has one for each year that passes meanwhile.
 */
import { isSameCompared } from '@/lib/compare';
import { poseAt, STEP, worldPx } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { FrameSize, Replay, Stack } from '@/lib/replay/codec';
import type { Key, Pose } from '@/lib/replay/path';

/** Too little to be written: keys differ by a whole step or not at all */
const SAME = { px: STEP.px / 2, zoom: STEP.zoom / 2, bearing: STEP.bearing / 2 };
/** The map moves by itself to show a country just chosen, or its panel: it is there in the year of the choice */
const TOGETHER_YEARS = 2;

export const isStill = (a: Pose, b: Pose) =>
  Math.hypot(a.x - b.x, a.y - b.y) * worldPx(b.zoom) <= SAME.px
  && Math.abs(a.zoom - b.zoom) <= SAME.zoom && Math.abs(a.bearing - b.bearing) <= SAME.bearing;

/** The same panel open, as high, scrolled to the same place */
export const isSamePanel = (a: NavState, b: NavState): boolean =>
  (a.ranking ?? false) === (b.ranking ?? false) && (a.scroll ?? '') === (b.scroll ?? '')
  && (a.size ?? 'part') === (b.size ?? 'part');
/** The same thing on the screen, whatever the year */
export const showsSame = (a: NavState, b: NavState): boolean => isSameChoice(a, b) && isSamePanel(a, b);
const isSameChoice = (a: NavState, b: NavState): boolean =>
  a.domainId === b.domainId && a.indicatorId === b.indicatorId && a.countryCode === b.countryCode
  && a.showsValues === b.showsValues && a.marks.join() === b.marks.join() && isSameCompared(a, b);

const choicesOf = (stacks: Stack[]) => stacks.filter(({ nav }, i) => i > 0 && !showsSame(nav, stacks[i - 1]!.nav));

/** The years with a keyframe: something changes there, the animation stops for a while, or something is said of it */
export const marksOf = (replay: Replay): number[] =>
  [...new Set([...placesOf(replay), ...[...replay.rests, ...replay.notes].map(({ year }) => year)])].sort((a, b) => a - b);
/** Those where something changes; the first view is one when the visitor chose it */
export function placesOf({ stacks, keys, hasStart }: Pick<Replay, 'stacks' | 'keys' | 'hasStart'>): number[] {
  const arrivals = keys.filter((key, i) => i > 0 && !isStill(keys[i - 1]!, key));
  return [...new Set([...(hasStart ? [stacks[0]!] : []), ...arrivals, ...choicesOf(stacks)].map(({ year }) => year))].sort((a, b) => a - b);
}

/** Where the map goes, and the year it leaves the place before */
interface Arrival { year: number; leaves: number; pose: Pose }

/** `stays`: the years to stop at on the way, in order */
function arrivalsOf(keys: Key[], stays: number[]): Arrival[] {
  const arrivals: Arrival[] = [];
  // Slow as it may be, a gesture is not a rest: what it adds up to counts
  const rests = (a: Key, b: Key) => isStill(a, b) && !stays.some((year) => year > a.year && year <= b.year);
  for (let i = 1; i < keys.length; i++) {
    if (rests(keys[i - 1]!, keys[i]!)) continue;
    let leaves = keys[i - 1]!.year;
    let before: Pose = keys[i - 1]!;
    while (i + 1 < keys.length && !rests(keys[i]!, keys[i + 1]!)) i++;
    const to = keys[i]!.year;
    for (const year of [...stays.filter((k) => k > leaves && k < to), to]) {
      const pose = poseAt(keys, year);
      if (isStill(before, pose)) {
        // Held still meanwhile: it leaves later
        if (before === keys[i - 1] || arrivals.length > 0) leaves = year;
        continue;
      }
      arrivals.push({ year, leaves, pose });
      leaves = year;
      before = pose;
    }
  }
  return arrivals;
}

/** `years`: those the dial stops on, to be able to go to each keyframe; null when any will do. `kept`: those to stop at on the way.
    `since`: the keys up to that year are keyframes already. */
export function toKeyframes({ stacks, keys, rests, notes, hasStart }: Replay, years: number[] | null, kept: number[] = [], since = stacks[0]!.year): Replay {
  const first = stacks[0]!;
  const stops = years?.filter((year) => year > first.year);
  const near = (year: number) => (!stops?.length ? Math.max(year, first.year + 1)
    : stops.reduce((best, stop) => (Math.abs(stop - year) < Math.abs(best - year) ? stop : best)));

  // A panel that scrolls does not move the map
  const choices = choicesOf(stacks.filter(({ nav }, i) => i === 0 || !isSameChoice(nav, stacks[i - 1]!.nav)));
  const byYear = new Map([[first.year, first]]);
  for (const stack of stacks.slice(1)) {
    const year = near(stack.year);
    byYear.set(year, { ...stack, year, nav: { ...stack.nav, year } });
  }

  const stopOf = ({ year }: { year: number }) => (year <= first.year ? first.year : near(year));
  const seconds = new Map(rests.map((rest) => [stopOf(rest), rest.seconds]));
  const texts = new Map(notes.map((note) => [stopOf(note), note.text]));
  const placed: Key[] = keys.filter(({ year }) => year <= since);
  if (placed.length === 0) placed.push({ ...keys[0]!, year: first.year });
  const byStop = new Map<number, Arrival>();
  // A choice is a stop of its own, even on the way
  const stays = [...new Set([...kept, ...choices.map(({ year }) => year)])].sort((a, b) => a - b);
  for (const arrival of arrivalsOf(keys.filter(({ year }) => year >= since), stays)) {
    const choice = kept.includes(arrival.year) ? undefined : choices.find(({ year }) =>
      arrival.year === year - 1 || (arrival.year > year && arrival.year <= year + TOGETHER_YEARS && arrival.leaves >= year - 1));
    const year = near(choice ? choice.year : arrival.year);
    const same = byStop.get(year);
    byStop.set(year, { ...arrival, year, leaves: Math.min(arrival.leaves, year - 1, same?.leaves ?? Infinity) });
  }
  for (const { year, leaves, pose } of [...byStop.values()].sort((a, b) => a.year - b.year)) {
    const before = placed[placed.length - 1]!;
    if (year <= before.year) continue;
    if (leaves > before.year) placed.push({ ...before, year: leaves });
    placed.push({ ...pose, year });
  }
  return { stacks: [...byYear.values()].sort((a, b) => a.year - b.year), keys: placed, hasStart,
    rests: [...seconds].map(([year, s]) => ({ year, seconds: s })).sort((a, b) => a.year - b.year),
    notes: [...texts].map(([year, text]) => ({ year, text })).sort((a, b) => a.year - b.year) };
}

/** What was done up to a year, then what was there before for the years that follow */
export function joined(head: Replay, before: Replay, year: number): Replay {
  const end = head.keys[head.keys.length - 1]!;
  const stood = poseAt(before.keys, year);
  const later = before.keys.filter((key) => key.year > year);
  const next = later.findIndex((key) => !isStill(stood, key));
  // It leaves for the next place when it did before
  const leaves = later[(next === -1 ? 0 : next) - 1]?.year ?? year;
  const { nav } = head.stacks[head.stacks.length - 1]!;
  const was = (before.stacks.findLast((stack) => stack.year <= year) ?? before.stacks[0]!).nav;
  let isSame = !showsSame(nav, was);
  return {
    hasStart: head.hasStart,
    rests: before.rests,
    notes: before.notes,
    stacks: [...head.stacks, ...before.stacks.filter((stack) => stack.year > year).map((stack) => {
      isSame &&= showsSame(stack.nav, was);
      return isSame ? { ...stack, nav: { ...nav, year: stack.year } } : stack;
    })],
    keys: next === -1 ? head.keys : [...head.keys, ...(leaves > end.year ? [{ ...end, year: leaves }] : []), ...later.slice(next)],
  };
}

/** Without the keyframe of that year: the map stays on the one before until it leaves for the next */
export function without({ stacks, keys, rests: allRests, notes: allNotes, hasStart }: Replay, year: number): Replay {
  const rests = allRests.filter((rest) => rest.year !== year);
  const notes = allNotes.filter((note) => note.year !== year);
  const [start, ...others] = stacks;
  // The map has to start somewhere: the place stays, what was chosen there goes
  if (hasStart && year === start!.year) {
    return { stacks: [{ ...start!, nav: { ...start!.nav, countryCode: null, compared: [], marks: [], ranking: false, scroll: '', size: 'part' } }, ...others], keys, rests, notes };
  }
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
    hasStart,
    rests,
    notes,
    stacks: at > 0 ? [...stacks.slice(0, at), ...stacks.slice(after)] : stacks,
    keys: !isPlace ? keys : [
      ...keys.slice(0, i),
      // It left this one that year; without a stay, it goes straight from the one before to the next
      ...(next < keys.length && next > i + 1 ? [{ ...before, year: leaves! }] : []),
      ...keys.slice(next),
    ],
  };
}

/** `home`: what is left on the first year when its view goes elsewhere. `lasts`: the years that view then takes to come. */
export interface Leaving { home: { pose: Pose; frame: FrameSize }; lasts: number }

/**
 * The keyframe of a year goes to another one, which has none, past others if need be. What was done there goes
 * with it: the choice, the place, and the time the map takes to get there. The others stay on their year.
 */
export function moved(replay: Replay, from: number, to: number, { home, lasts }: Leaving): Replay {
  const { stacks, keys, hasStart } = replay;
  const along = <T extends { year: number }>(list: T[]): T[] => list.map((one) => (one.year === from ? { ...one, year: to } : one)).sort((a, b) => a.year - b.year);
  const [rests, notes] = [along(replay.rests), along(replay.notes)];
  // A pause or a comment, and nothing else
  if (!placesOf(replay).includes(from)) return { ...replay, rests, notes };
  const first = stacks[0]!.year;
  let [start, place, starts] = [stacks[0]!, keys[0]!, hasStart];
  // The others only changed the room left to the map
  const others = stacks.slice(1).map((stack, i) => ({ stack, isChoice: !showsSame(stack.nav, stacks[i]!.nav) }));
  let arrivals: Arrival[] = keys.slice(1).map((key, i) => ({ year: key.year, leaves: keys[i]!.year, pose: key }))
    .filter(({ pose }, i) => !isStill(keys[i]!, pose));

  let choice: Stack | undefined;
  let trip: { pose: Pose; lasts: number } | undefined;
  /** With a choice go the changes of room that follow it */
  const takeRooms = (i: number, own: Stack): Stack => {
    let end = i;
    while (others[end] && !others[end]!.isChoice) end++;
    const rooms = others.splice(i, end - i);
    return { ...own, frame: rooms[rooms.length - 1]?.stack.frame ?? own.frame };
  };
  if (from === first) {
    choice = takeRooms(0, start);
    trip = { pose: place, lasts };
    start = { ...start, frame: home.frame, nav: { ...start.nav, countryCode: null, compared: [], marks: [], ranking: false, scroll: '', size: 'part' } };
    place = { ...home.pose, x: home.pose.x + Math.round(place.x - home.pose.x), year: first };
    starts = undefined;
  } else {
    const at = others.findIndex(({ stack, isChoice }) => isChoice && stack.year === from);
    if (at !== -1) choice = takeRooms(at, others.splice(at, 1)[0]!.stack);
    const arrival = arrivals.find(({ year }) => year === from);
    if (arrival) {
      trip = { pose: arrival.pose, lasts: from - arrival.leaves };
      // Without a stay there, the map goes straight from the place before to the next
      arrivals = arrivals.filter((other) => other !== arrival)
        .map((other) => (other.leaves === from ? { ...other, leaves: arrival.leaves } : other));
    }
  }

  if (to === first) {
    if (choice) start = { ...choice, year: first, nav: { ...choice.nav, year: start.nav.year } };
    if (trip) place = { ...trip.pose, year: first };
    starts = true;
  } else {
    if (choice) {
      const same = others.findIndex(({ stack }) => stack.year === to);
      if (same !== -1) others.splice(same, 1);
      others.push({ stack: { ...choice, year: to }, isChoice: true });
    }
    if (trip) arrivals.push({ year: to, leaves: to - trip.lasts, pose: trip.pose });
  }

  const all = [start];
  for (const { stack, isChoice } of others.sort((a, b) => a.stack.year - b.stack.year)) {
    all.push({ ...stack, nav: { ...(isChoice ? stack : all[all.length - 1]!).nav, year: stack.year } });
  }
  const placed: Key[] = [place];
  for (const { year, leaves, pose } of arrivals.sort((a, b) => a.year - b.year)) {
    const before = placed[placed.length - 1]!;
    if (leaves > before.year) placed.push({ ...before, year: leaves });
    placed.push({ ...pose, year });
  }
  return { stacks: all, keys: placed, rests, notes, hasStart: starts };
}
