/**
 * What the dial draws, year by year, in figures that can be halfway between two states: a country more or less, another
 * indicator, no country any more, and it slides from what is on the screen to what must be, even when interrupted.
 */
import { colorOn, valueOn } from '@/lib/curve';
import type { Curve } from '@/lib/curve';
import type { HistoryFrame } from '@/lib/history';

export const SLIDE_MS = 480;
export const INK = [234, 240, 246] as const;
/** A line being drawn: how much of the way its tip takes to go from faint to full */
const TIP = 0.25;
/** Strength of an earlier figure still standing */
export const HELD = 0.4;

type Row = Float32Array;
export interface Line {
  code: string;
  /** 1: the country of the panel, 0: one beside it */
  main: number;
  /** From 0, the lowest figure, to 1 */
  height: Row;
  /** Three for each year */
  rgb: Row;
  /** Is there a figure that year */
  dot: Row;
  /** One that no line joins to another */
  lone: Row;
  /** From that year to the next: 0 no line, less than 1 an earlier figure still standing */
  link: Row;
}
export interface Ticks {
  height: Row;
  rgb: Row;
  /** 0: no figure, a short graduation */
  rises: Row;
  strength: Row;
  /** Without a country */
  plain: Row;
  /** Is that year on the dial */
  on: Row;
}
export interface Shape {
  /** Year of the first of each row */
  origin: number;
  size: number;
  /** Years from one end of the dial to the other */
  span: number;
  /** 0: plain graduations, 1: they carry the figures */
  shown: number;
  /** Room for the figures, in px */
  room: number;
  ticks: Ticks;
  lines: Line[];
}

const rgbOf = (color: string): readonly number[] => (color.startsWith('#')
  ? [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) : color.match(/\d+/g)!.slice(0, 3).map(Number));

export function shapeOf(frames: HistoryFrame[], curve: Curve | null, room: number): Shape {
  const origin = frames[0]!.year;
  const size = frames[frames.length - 1]!.year - origin + 1;
  const row = (n = 1) => new Float32Array(size * n);
  const published = new Set(frames.map(({ year }) => year));
  const ticks: Ticks = { height: row(), rgb: row(3), rises: row(), strength: row().fill(0.3), plain: row().fill(0.3), on: row().fill(1) };
  const isShared = (curve?.others?.length ?? 0) > 0;
  const lines = (curve ? [curve, ...curve.others ?? []] : []).map((one): Line => {
    const line: Line = { code: one.code, main: one === curve ? 1 : 0, height: row(), rgb: row(3), dot: row(), lone: row(), link: row() };
    for (let i = 0; i < size; i++) {
      const value = valueOn(one, origin + i);
      if (value === null) continue;
      line.dot[i] = 1;
      line.height[i] = (value - one.low) / (one.high - one.low);
      line.rgb.set(rgbOf(colorOn(one, origin + i)!), i * 3);
    }
    for (const run of one.runs) {
      if (run.length === 1) line.lone[run[0]!.year - origin] = 1;
      run.forEach((to, k) => { for (let y = run[k - 1]?.year ?? to.year; y < to.year; y++) line.link[y - origin] = to.isHeld ? HELD : 1; });
    }
    return line;
  });
  for (let i = 0; i < size; i++) {
    const isPublished = published.has(origin + i);
    if (isPublished) ticks.plain[i] = 0.9;
    const own = lines[0];
    if (own?.dot[i]) {
      ticks.rises[i] = 1;
      ticks.height[i] = own.height[i]!;
      ticks.rgb.set(own.rgb.subarray(i * 3, i * 3 + 3), i * 3);
      ticks.strength[i] = (isPublished ? 0.75 : 0.3) * (isShared ? 0.35 : 1);
    } else ticks.rgb.set(INK, i * 3);
  }
  return { origin, size, span: size - 1, shown: curve ? 1 : 0, room, ticks, lines };
}

const TICK_ROWS = ['height', 'rgb', 'rises', 'strength', 'plain', 'on'] as const;
const LINE_ROWS = ['height', 'rgb', 'dot', 'lone', 'link'] as const;

/** The same over more years, free to be written over */
function widened(shape: Shape, origin: number, size: number): Shape {
  const wide = (from: Row) => {
    const n = from.length / shape.size;
    const to = new Float32Array(size * n);
    to.set(from, (shape.origin - origin) * n);
    return to;
  };
  const all = <T extends object>(one: T, rows: readonly (keyof T)[]): T => ({ ...one, ...Object.fromEntries(rows.map((key) => [key, wide(one[key] as Row)])) });
  return { ...shape, origin, size, ticks: all(shape.ticks, TICK_ROWS), lines: shape.lines.map((line) => all(line, LINE_ROWS)) };
}

/** What has no place yet, or no longer, appears or goes where the other one stands */
function lend(from: { height: Row; rgb: Row }, to: { height: Row; rgb: Row }, i: number): void {
  to.height[i] = from.height[i]!;
  for (let k = i * 3; k < i * 3 + 3; k++) to.rgb[k] = from.rgb[k]!;
}
const faded = (line: Line): Line => ({ ...line, height: line.height.slice(), rgb: line.rgb.slice(), dot: new Float32Array(line.dot.length), lone: new Float32Array(line.lone.length), link: new Float32Array(line.link.length) });
const isSeen = ({ dot }: Line) => dot.some((value) => value > 0.02);

/** From one to the other: the state after a share of the time, from 0 to 1. New lines are drawn across the years in view. */
export function slide(before: Shape, after: Shape, view: readonly [number, number]): (time: number) => Shape {
  const origin = Math.min(before.origin, after.origin);
  const size = Math.max(before.origin + before.size, after.origin + after.size) - origin;
  const from = widened(before, origin, size);
  const to = widened(after, origin, size);

  for (let i = 0; i < size; i++) {
    const [a, b] = [from.ticks, to.ticks];
    const isLeaving = b.on[i] === 0;
    const isNew = a.on[i] === 0;
    if (isLeaving || isNew) {
      const [x, y] = isLeaving ? [a, b] : [b, a];
      lend(x, y, i);
      for (const key of ['rises', 'strength', 'plain'] as const) y[key][i] = x[key][i]!;
    } else if (after.shown === 0) {
      // The figures leave with their shape
      b.height[i] = a.height[i]!;
      b.rises[i] = a.rises[i]!;
      b.strength[i] = a.strength[i]!;
    } else if (a.rises[i] === 0) a.height[i] = b.height[i]!;
    else if (b.rises[i] === 0) b.height[i] = a.height[i]!;
  }

  const left = from.lines.filter(isSeen);
  // One country for another: its line turns into the other's
  const isSwap = left.length === 1 && to.lines.length === 1;
  const pairs = to.lines.map((line) => {
    const found = left.findIndex(({ code }) => isSwap || code === line.code);
    if (found !== -1) {
      const [old] = left.splice(found, 1) as [Line];
      for (let i = 0; i < size; i++) {
        if (old.dot[i] === 0) lend(line, old, i);
        else if (line.dot[i] === 0) lend(old, line, i);
      }
      return { from: old, to: line, isDrawn: false };
    }
    const start = faded(line);
    // Up with the graduations
    if (before.shown < 0.5) start.height.fill(0);
    return { from: start, to: line, isDrawn: true };
  });
  pairs.push(...left.map((line) => ({ from: line, to: faded(line), isDrawn: false })));

  const out: Shape = { ...to, ticks: widened(to, origin, size).ticks, lines: pairs.map(({ to: line }) => faded(line)) };
  const mix = (a: Row, b: Row, into: Row, t: number) => { for (let i = 0; i < into.length; i++) into[i] = a[i]! + (b[i]! - a[i]!) * t; };
  return (time) => {
    if (time >= 1) return after;
    const t = 1 - (1 - time) ** 3;
    for (const key of ['span', 'shown', 'room'] as const) out[key] = from[key] + (to[key] - from[key]) * t;
    for (const key of TICK_ROWS) mix(from.ticks[key], to.ticks[key], out.ticks[key], t);
    pairs.forEach(({ from: a, to: b, isDrawn }, n) => {
      const line = out.lines[n]!;
      line.main = a.main + (b.main - a.main) * t;
      for (const key of LINE_ROWS) mix(a[key], b[key], line[key], t);
      if (!isDrawn) return;
      for (let i = 0; i < size; i++) {
        const along = Math.min(1, Math.max(0, (origin + i - view[0]) / Math.max(1, view[1] - view[0])));
        const reached = Math.min(1, Math.max(0, (time * (1 + TIP) - along) / TIP));
        for (const key of ['dot', 'lone', 'link'] as const) line[key][i] = b[key][i]! * reached;
      }
    });
    return out;
  };
}
