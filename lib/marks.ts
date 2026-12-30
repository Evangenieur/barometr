/**
 * Figures of the country panel circled by hand. Their ids are kept in the address (&mark=rank.i-pisa_score),
 * so that whoever opens a shared link sees the same circles.
 */
export const MARK_SEPARATOR = '.';
const MAX_MARKS = 20;

export const domainMark = (id: string) => `d-${id}`;
export const indicatorMark = (id: string) => `i-${id}`;

/** Rows of the panel, as opposed to the figures at its top */
export const isRowMark = (mark: string) => /^[di]-/.test(mark);

/** What stays circled when the map shows something else: the figures at the top are no longer the same.
    These are also the ones that enter the average of several. */
export const marksOfCountry = (marks: string[]) => marks.filter((mark) => isRowMark(mark) || mark === 'global');

export const MIX_PREFIX = 'mix-';

/** The mark that stands for the figures at the top of the panel once the map shows something else; null: an average, made of marks already */
export const markOfView = (domainId: string | null, indicatorId: string | null): string | null =>
  indicatorId !== null ? indicatorMark(indicatorId)
  : domainId === null ? 'global'
  : domainId.startsWith(MIX_PREFIX) ? null
  : domainMark(domainId);

/** The last figure circled decides what colours the map: true for a rank, false for a score or a value. The rows show ranks, or values. */
export function circlesRank(marks: string[], showsValues: boolean, viewMark: string | null): boolean {
  const last = marks[marks.length - 1];
  if (last === undefined) return false;
  return last === 'rank' || (isRowMark(last) && !showsValues && (viewMark === null || viewMark === last));
}

/** Ids the panel does not know are harmless: they circle nothing */
export function readMarks(text: string | null): string[] {
  const marks = (text ?? '').split(MARK_SEPARATOR).filter((mark) => /^[\w-]+$/.test(mark));
  return [...new Set(marks)].slice(0, MAX_MARKS);
}

/** Same id, same hand: the circle keeps its shape from one visit to the next */
function randomFrom(id: string): () => number {
  let seed = 7;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A loop drawn by hand around a box of this size, its corner at 0,0: it leans, wavers and goes past its start */
export function circlePath(id: string, width: number, height: number, isTight: boolean): string {
  const random = randomFrom(id);
  const rx = width / 2 + (isTight ? 7 : 6 + width * 0.05);
  const ry = height / 2 + (isTight ? 3 : 5 + height * 0.06);
  const lean = -(0.02 + random() * 0.03);
  const start = -2.2 - random() * 0.5;
  const turn = Math.PI * 2 + 0.45 + random() * 0.3;
  const phase = random() * Math.PI * 2;
  const drift = isTight ? 2.5 : 4;
  const STEPS = 16;

  const points = Array.from({ length: STEPS + 1 }, (_, i): [number, number] => {
    const t = i / STEPS;
    const angle = start + turn * t;
    // Starts close to the figure, ends further out: the two ends cross instead of meeting
    const out = (t - 0.2) * drift + Math.sin(angle * 2 + phase) * drift * 0.3;
    const x = Math.cos(angle) * (rx + out);
    const y = Math.sin(angle) * (ry + out * 0.8);
    return [width / 2 + x - y * lean, height / 2 + y + x * lean];
  });

  // Catmull-Rom through the points, written as Bézier curves
  const at = (i: number) => points[Math.max(0, Math.min(STEPS, i))]!;
  const n = (value: number) => value.toFixed(1);
  let d = `M${n(points[0]![0])} ${n(points[0]![1])}`;
  for (let i = 0; i < STEPS; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}
