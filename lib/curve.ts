/**
 * The figures of one country over the years of the dial: its graduations rise to them.
 * Same rules as the map: a year without a figure of its own keeps the last one for as long as the map does, then the line stops.
 */
import type { HistoryFrame } from '@/lib/history';

export interface CurvePoint {
  year: number;
  value: number;
  /** Of the country on the map, that year */
  color: string;
  /** An earlier figure still standing: drawn fainter */
  isHeld: boolean;
}
export interface Curve {
  /** One for each stretch of years with figures */
  runs: CurvePoint[][];
  low: number;
  high: number;
  /** Several countries, on the same scale: each in one colour. This one is drawn over the others. */
  tone?: string;
  others?: Curve[];
}

/** The curve fills its height from this share of the gap between countries: a tenth of a point must not look like a cliff */
const MIN_SPREAD = 0.1;

interface CurveOptions {
  /** Of the figures of an indicator; of the scores otherwise, as in the ranking */
  isIndicator: boolean;
  /** The latest score is not worked out as the past ones are: no line joins them */
  isLatestApart: boolean;
  colorOf: (frame: HistoryFrame) => string;
}

function figureOf({ rawValues, scores }: HistoryFrame, code: string, isIndicator: boolean): number | undefined {
  if (isIndicator) return rawValues[code];
  return scores[code] === -1 ? undefined : scores[code];
}

/** From the fifth of the countries at one end to that at the other: a single extreme one would flatten all the others */
function spreadOf(frame: HistoryFrame, isIndicator: boolean): number {
  const all = Object.keys(frame.scores).flatMap((code) => figureOf(frame, code, isIndicator) ?? []).sort((a, b) => a - b);
  return all.length < 2 ? 0 : all[Math.floor((all.length - 1) * 0.95)]! - all[Math.ceil((all.length - 1) * 0.05)]!;
}

/** null: fewer than two years to draw */
export function curveOf(frames: HistoryFrame[], code: string, { isIndicator, isLatestApart, colorOf }: CurveOptions): Curve | null {
  const runs: CurvePoint[][] = [];
  let run: CurvePoint[] = [];
  const close = () => { if (run.length > 0) runs.push(run); run = []; };
  let held: CurvePoint | null = null;
  const endHeld = () => { if (held) run.push(held); held = null; };
  frames.forEach((frame, i) => {
    if (isLatestApart && i === frames.length - 1) { endHeld(); close(); }
    const value = figureOf(frame, code, isIndicator);
    if (value === undefined) { endHeld(); close(); return; }
    // Between two figures the line goes straight from one to the other
    if (run.length > 0 && (frame.valueYears[code] ?? frame.year) < frame.year) { held = { year: frame.year, value, color: colorOf(frame), isHeld: true }; return; }
    held = null;
    run.push({ year: frame.year, value, color: colorOf(frame), isHeld: false });
  });
  endHeld();
  close();

  const values = runs.flat().map((point) => point.value);
  if (values.length < 2) return null;
  const [least, most] = [Math.min(...values), Math.max(...values)];
  const missing = Math.max(0, spreadOf(frames[frames.length - 1]!, isIndicator) * MIN_SPREAD - (most - least), most === least ? 1 : 0) / 2;
  return { runs, low: least - missing, high: most + missing };
}

/** The curves of several countries, all on the same scale. null: none has figures. */
export function curvesOf(frames: HistoryFrame[], codes: string[], main: string, toneOf: (code: string) => string, options: Omit<CurveOptions, 'colorOf'>): Curve | null {
  const curves = codes.map((code) => ({ code, curve: curveOf(frames, code, { ...options, colorOf: () => toneOf(code) }) }));
  const found = curves.flatMap(({ curve }) => curve ?? []);
  if (found.length === 0) return null;
  const scale = { low: Math.min(...found.map(({ low }) => low)), high: Math.max(...found.map(({ high }) => high)) };
  const on = ({ code, curve }: (typeof curves)[number]): Curve => ({ runs: curve?.runs ?? [], ...scale, tone: toneOf(code) });
  return { ...on(curves.find(({ code }) => code === main)!), others: curves.filter(({ code }) => code !== main).map(on) };
}

/** Where the line stands at that moment of the years, null where there is none */
export function valueOn({ runs }: Curve, year: number): number | null {
  for (const run of runs) {
    const next = run.findIndex((point) => point.year >= year);
    if (next === -1) continue;
    const to = run[next]!;
    if (to.year === year) return to.value;
    const from = run[next - 1];
    if (!from) return null;
    return from.value + ((to.value - from.value) * (year - from.year)) / (to.year - from.year);
  }
  return null;
}

/** Halfway between two colours written rgb(r,g,b), or as far as the share says */
export function mixColors(from: string, to: string, share: number): string {
  if (from === to || from.startsWith('#')) return from;
  const [a, b] = [from, to].map((color) => color.match(/\d+/g)!.map(Number)) as [number[], number[]];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * share)).join(',')})`;
}

/** Between two years the map blends one into the other too; null where there is no figure */
export function colorOn({ runs }: Pick<Curve, 'runs'>, year: number): string | null {
  for (const run of runs) {
    const next = run.findIndex((point) => point.year >= year);
    if (next === -1) continue;
    const to = run[next]!;
    if (to.year === year) return to.color;
    const from = run[next - 1];
    return from ? mixColors(from.color, to.color, (year - from.year) / (to.year - from.year)) : null;
  }
  return null;
}
