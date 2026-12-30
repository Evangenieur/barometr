/**
 * Taking one thing out of a recording: a choice, a move of the map, or both when one came with the other.
 * The rest stays as it was; the map goes straight from the position before to the next one.
 */
import { poseAt, worldPx } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Replay } from '@/lib/replay/codec';
import type { Key } from '@/lib/replay/path';

/** Where something was recorded, on the dial of the years: a move of the map lasts, a choice does not */
export interface Trace {
  from: number;
  to: number;
  /** Year of the choice */
  choice?: number;
  move?: { from: number; to: number };
}

/** Rounding moves the keys that much without a gesture */
const STILL = { px: 6, zoom: 1 / 24, bearing: 1.5 };
/** The map moves by itself to show a country just chosen: one trace for both */
const TOGETHER_YEARS = 1;

const isStill = (a: Key, b: Key) =>
  Math.hypot(a.x - b.x, a.y - b.y) * worldPx(b.zoom) <= STILL.px
  && Math.abs(a.zoom - b.zoom) <= STILL.zoom && Math.abs(a.bearing - b.bearing) <= STILL.bearing;

/** The same thing on the screen, whatever the year */
export const showsSame = (a: NavState, b: NavState): boolean =>
  a.domainId === b.domainId && a.indicatorId === b.indicatorId && a.countryCode === b.countryCode
  && a.showsValues === b.showsValues && a.marks.join() === b.marks.join();

function movesOf(keys: Key[]): Array<{ from: number; to: number }> {
  const moves: Array<{ from: number; to: number }> = [];
  keys.slice(1).forEach((key, i) => {
    const before = keys[i]!;
    if (isStill(before, key)) return;
    const last = moves[moves.length - 1];
    if (last?.to === before.year) last.to = key.year;
    else moves.push({ from: before.year, to: key.year });
  });
  return moves;
}

export function tracesOf({ stacks, keys }: Replay): Trace[] {
  const traces: Trace[] = movesOf(keys).map((move) => ({ ...move, move }));
  stacks.slice(1).forEach(({ year, nav }, i) => {
    if (showsSame(nav, stacks[i]!.nav)) return;
    const own = traces.find(({ from, choice }) => choice === undefined && Math.abs(from - year) <= TOGETHER_YEARS);
    if (own) { own.choice = year; own.from = Math.min(own.from, year); return; }
    // On its way when the choice was made: what follows belongs to the choice
    const cut = traces.find(({ move }) => move && move.from < year && year < move.to);
    if (!cut?.move) { traces.push({ from: year, to: year, choice: year }); return; }
    traces.push({ from: year, to: cut.to, choice: year, move: { from: year, to: cut.move.to } });
    cut.to = year;
    cut.move = { from: cut.move.from, to: year };
  });
  return traces.sort((a, b) => a.from - b.from);
}

export function without(replay: Replay, { choice, move }: Trace): Replay {
  const { stacks, keys } = replay;
  const at = choice === undefined ? -1 : stacks.findIndex(({ year }) => year === choice);
  let after = at;
  // The years that only changed the room left to the map go with the choice
  if (at > 0) while (after < stacks.length && showsSame(stacks[after]!.nav, stacks[at]!.nav)) after++;
  const next = move && tracesOf(replay).find((other) => other.move && other.move.from > move.from)?.move;
  const before = move && { ...poseAt(keys, move.from), year: move.from };
  return {
    stacks: at > 0 ? [...stacks.slice(0, at), ...stacks.slice(after)] : stacks,
    keys: !move || !before ? keys : [
      ...keys.filter(({ year }) => year < move.from), before,
      ...(next ? [{ ...before, year: next.from }, ...keys.filter(({ year }) => year > next.from)] : []),
    ],
  };
}
