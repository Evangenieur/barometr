/**
 * The figures of one country over the years of the dial, drawn under its graduations.
 * Same rules as the map: a year without a figure of its own keeps the last one for as long as the map does, then the line stops.
 */
import type { HistoryFrame } from '@/lib/history';

export interface CurvePoint {
  year: number;
  value: number;
  /** An earlier figure still standing: drawn fainter */
  isHeld: boolean;
}
export interface Curve {
  /** One for each stretch of years with figures */
  runs: CurvePoint[][];
  low: number;
  high: number;
}

/** The curve fills its height from this share of the gap between countries: a tenth of a point must not look like a cliff */
const MIN_SPREAD = 0.1;

const figureOf = ({ rawValues, scores }: HistoryFrame, code: string): number | undefined => {
  const value = rawValues[code] ?? scores[code];
  return value === undefined || (value === -1 && rawValues[code] === undefined) ? undefined : value;
};

/** From the fifth of the countries at one end to that at the other: a single extreme one would flatten all the others */
function spreadOf(frame: HistoryFrame): number {
  const all = Object.keys(frame.scores).flatMap((code) => figureOf(frame, code) ?? []).sort((a, b) => a - b);
  return all.length < 2 ? 0 : all[Math.floor((all.length - 1) * 0.95)]! - all[Math.ceil((all.length - 1) * 0.05)]!;
}

/** null: fewer than two years to draw. `isLatestApart`: the latest score is not worked out as the past ones are, no line joins them. */
export function curveOf(frames: HistoryFrame[], code: string, isLatestApart: boolean): Curve | null {
  const runs: CurvePoint[][] = [];
  let run: CurvePoint[] = [];
  const close = () => { if (run.length > 0) runs.push(run); run = []; };
  let held: CurvePoint | null = null;
  const endHeld = () => { if (held) run.push(held); held = null; };
  frames.forEach((frame, i) => {
    if (isLatestApart && i === frames.length - 1) { endHeld(); close(); }
    const value = figureOf(frame, code);
    if (value === undefined) { endHeld(); close(); return; }
    // Between two figures the line goes straight from one to the other
    if (run.length > 0 && (frame.valueYears[code] ?? frame.year) < frame.year) { held = { year: frame.year, value, isHeld: true }; return; }
    held = null;
    run.push({ year: frame.year, value, isHeld: false });
  });
  endHeld();
  close();

  const values = runs.flat().map((point) => point.value);
  if (values.length < 2) return null;
  const [least, most] = [Math.min(...values), Math.max(...values)];
  const missing = Math.max(0, spreadOf(frames[frames.length - 1]!) * MIN_SPREAD - (most - least), most === least ? 1 : 0) / 2;
  return { runs, low: least - missing, high: most + missing };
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
