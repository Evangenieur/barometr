/**
 * What the visitor did while the years played, written as short as possible in the part of the address
 * after the # sign: it never reaches the server. The rest of the address is the view they ended on.
 * Links live longer than code: never change what a VERSION means, add another one.
 */
import { getAllDomains } from '@/lib/domains/registry';
import { MARK_SEPARATOR, marksOfCountry } from '@/lib/marks';
import { BitReader, BitWriter } from '@/lib/replay/bits';
import { pickKeys, rounded, STEP, worldPx } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Key, Pose } from '@/lib/replay/path';

const VERSION = 1;
const PARAM = 'r=';
/** Longer addresses get cut by some messaging apps */
const MAX_LENGTH = 1500;
/** Part of the screen's half diagonal by which the replayed map can stray */
const TOLERANCE = 0.014;

/** Room left to the map by the sheet, the year and the legend, in px */
export interface FrameSize { width: number; height: number }

export type ReplayAction =
  /** From the year on the dial, or from the first one after the last */
  | { kind: 'play' }
  /** The dial stops on this year */
  | { kind: 'year'; year: number }
  | { kind: 'country'; code: string | null }
  /** Another map for the same year, from a figure of the country panel */
  | { kind: 'view'; domainId: string | null; indicatorId: string | null; year: number }
  /** Circles a figure, or takes its circle away */
  | { kind: 'mark'; id: string }
  /** Ranks or values in the rows of the panel */
  | { kind: 'values'; shows: boolean }
  | ({ kind: 'frame' } & FrameSize);
export type ReplayEvent = ReplayAction & { tick: number };

export interface Replay {
  start: NavState;
  frame: FrameSize;
  events: ReplayEvent[];
  keys: Key[];
}
/** As recorded: one position per tick */
export interface Recorded extends Omit<Replay, 'keys'> { positions: Pose[] }

/** What an action does to the view; the same rules as the visitor's own */
export function navAfter(nav: NavState, action: ReplayAction): NavState {
  switch (action.kind) {
    case 'country': return { ...nav, countryCode: action.code, marks: nav.countryCode === action.code ? nav.marks : [] };
    case 'view': return { ...nav, domainId: action.domainId, indicatorId: action.indicatorId, year: action.year, marks: marksOfCountry(nav.marks) };
    case 'mark': return { ...nav, marks: nav.marks.includes(action.id) ? nav.marks.filter((m) => m !== action.id) : [...nav.marks, action.id] };
    case 'values': return { ...nav, showsValues: action.shows };
    default: return nav;
  }
}

// ─── Names ───────────────────────────────────────────────────────────────────

const HASH_BITS = 16;
const KINDS: ReplayAction['kind'][] = ['play', 'year', 'country', 'view', 'mark', 'values', 'frame'];
const MIX = 'mix-';

function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return (hash ^ (hash >>> 16)) & 0xffff;
}

/** Not their place in a list, which moves when an indicator is added. 'd-…' for a domain, 'i-…' for an indicator. */
let names: Map<number, string> | null = null;
function namesByHash(): Map<number, string> {
  if (names) return names;
  names = new Map();
  const all = ['value', 'rank', 'score', 'global', ...getAllDomains().flatMap(({ definition }) =>
    [`d-${definition.id}`, ...definition.indicators.map((i) => `i-${i.id}`)])];
  for (const name of all) if (!names.has(hashOf(name))) names.set(hashOf(name), name);
  return names;
}

function writeName(out: BitWriter, name: string): void {
  const hash = hashOf(name);
  const isShort = namesByHash().get(hash) === name;
  out.flag(isShort);
  if (isShort) { out.bits(hash, HASH_BITS); return; }
  out.natural(name.length, 4);
  for (const letter of name) out.bits(letter.charCodeAt(0) & 127, 7);
}
function readName(input: BitReader): string {
  if (input.flag()) {
    const name = namesByHash().get(input.bits(HASH_BITS));
    // Withdrawn since: the view the link ends on shows instead
    if (!name) throw new Error('Unknown name');
    return name;
  }
  const name = Array.from({ length: input.natural(4) }, () => String.fromCharCode(input.bits(7))).join('');
  if (!/^[\w.-]+$/.test(name)) throw new Error('Not a name');
  return name;
}

function writeNames(out: BitWriter, list: string[]): void {
  out.natural(list.length, 0);
  list.forEach((name) => writeName(out, name));
}
const readNames = (input: BitReader): string[] => Array.from({ length: input.natural(0) }, () => readName(input));

function writeView(out: BitWriter, domainId: string | null, indicatorId: string | null): void {
  out.flag(domainId !== null);
  if (domainId === null) return;
  const isMix = domainId.startsWith(MIX);
  out.flag(isMix);
  if (isMix) { writeNames(out, domainId.slice(MIX.length).split(MARK_SEPARATOR)); return; }
  writeName(out, `d-${domainId}`);
  out.flag(indicatorId !== null);
  if (indicatorId !== null) writeName(out, `i-${indicatorId}`);
}
function readView(input: BitReader): { domainId: string | null; indicatorId: string | null } {
  if (!input.flag()) return { domainId: null, indicatorId: null };
  if (input.flag()) return { domainId: MIX + readNames(input).join(MARK_SEPARATOR), indicatorId: null };
  const domainId = readName(input).slice(2);
  return { domainId, indicatorId: input.flag() ? readName(input).slice(2) : null };
}

const BASE_YEAR = 1990;
function writeCountry(out: BitWriter, code: string | null): void {
  const known = code !== null && /^[A-Z]{2}$/.test(code);
  out.flag(known);
  if (known) for (const letter of code) out.bits(letter.charCodeAt(0) - 65, 5);
}
function readCountry(input: BitReader): string | null {
  if (!input.flag()) return null;
  return String.fromCharCode(65 + input.bits(5), 65 + input.bits(5));
}

const FRAME_PX = 8;
function writeFrame(out: BitWriter, { width, height }: FrameSize): void {
  out.natural(width / FRAME_PX, 6);
  out.natural(height / FRAME_PX, 6);
}
const readFrame = (input: BitReader): FrameSize =>
  ({ width: Math.max(1, input.natural(6)) * FRAME_PX, height: Math.max(1, input.natural(6)) * FRAME_PX });

// ─── The whole ───────────────────────────────────────────────────────────────

/** The first key is written from here */
const ORIGIN: Pose = { x: 0.5, y: 0.5, zoom: 1, bearing: 0 };

function write({ start, frame, events, positions }: Recorded, tolerance: number): string {
  const out = new BitWriter();
  out.bits(VERSION, 3);
  writeView(out, start.domainId, start.indicatorId);
  writeCountry(out, start.countryCode);
  out.flag(start.year !== null);
  if (start.year !== null) out.signed(start.year - BASE_YEAR, 5);
  out.flag(start.showsValues);
  writeNames(out, start.marks);
  writeFrame(out, frame);

  out.natural(events.length, 2);
  let tick = 0;
  let year = start.year ?? BASE_YEAR;
  const writeYear = (next: number) => { out.signed(next - year, 2); year = next; };
  for (const event of events) {
    out.natural(event.tick - tick, 4);
    tick = event.tick;
    out.bits(KINDS.indexOf(event.kind), 3);
    if (event.kind === 'year') writeYear(event.year);
    else if (event.kind === 'country') writeCountry(out, event.code);
    else if (event.kind === 'view') { writeView(out, event.domainId, event.indicatorId); writeYear(event.year); }
    else if (event.kind === 'mark') writeName(out, event.id);
    else if (event.kind === 'values') out.flag(event.shows);
    else if (event.kind === 'frame') writeFrame(out, event);
  }

  const reach = Math.hypot(frame.width, frame.height) / 2;
  const keys = pickKeys(positions, reach, tolerance * reach);
  out.natural(keys.length - 1, 4);
  let before: Pose = ORIGIN;
  tick = 0;
  keys.forEach((key, i) => {
    if (i > 0) out.natural(key.tick - tick - 1, 3);
    tick = key.tick;
    const { key: read, steps } = rounded(key, before);
    before = read;
    out.signed(steps.zoom, 2);
    out.signed(steps.x, 5);
    out.signed(steps.y, 5);
    out.flag(steps.bearing !== 0);
    if (steps.bearing !== 0) out.signed(steps.bearing, 3);
  });
  return out.toString();
}

/** A long recording follows the gestures less closely, rather than make the address too long */
export function encodeReplay(recorded: Recorded): string {
  let text = '';
  for (let tolerance = TOLERANCE; tolerance < 0.3; tolerance *= 1.6) {
    text = write(recorded, tolerance);
    if (text.length <= MAX_LENGTH) break;
  }
  return PARAM + text;
}

/** null: no replay in this address, or one that can't be read; the link still opens on its view */
export function decodeReplay(hash: string): Replay | null {
  const text = hash.replace(/^#/, '');
  if (!text.startsWith(PARAM)) return null;
  try {
    const input = new BitReader(text.slice(PARAM.length));
    if (input.bits(3) !== VERSION) return null;
    const view = readView(input);
    const countryCode = readCountry(input);
    const startYear = input.flag() ? BASE_YEAR + input.signed(5) : null;
    const showsValues = input.flag();
    const start: NavState = { ...view, countryCode, year: startYear, showsValues, marks: readNames(input) };
    const frame = readFrame(input);

    let tick = 0;
    let year = startYear ?? BASE_YEAR;
    const readYear = () => (year += input.signed(2));
    const readAction = (): ReplayAction => {
      const kind = KINDS[input.bits(3)];
      switch (kind) {
        case 'play': return { kind };
        case 'year': return { kind, year: readYear() };
        case 'country': return { kind, code: readCountry(input) };
        case 'view': return { kind, ...readView(input), year: readYear() };
        case 'mark': return { kind, id: readName(input) };
        case 'values': return { kind, shows: input.flag() };
        case 'frame': return { kind, ...readFrame(input) };
        default: throw new Error('Unknown action');
      }
    };
    const events = Array.from({ length: input.natural(2) }, (): ReplayEvent => {
      tick += input.natural(4);
      return { tick, ...readAction() };
    });

    tick = 0;
    let before: Pose = ORIGIN;
    const keys = Array.from({ length: input.natural(4) + 1 }, (_, i): Key => {
      if (i > 0) tick += input.natural(3) + 1;
      const zoom = before.zoom + input.signed(2) * STEP.zoom;
      const unit = STEP.px / worldPx(zoom);
      const x = before.x + input.signed(5) * unit;
      const y = before.y + input.signed(5) * unit;
      const bearing = before.bearing + (input.flag() ? input.signed(3) * STEP.bearing : 0);
      before = { x, y, zoom, bearing };
      return { tick, ...before };
    });
    if (events[0]?.kind !== 'play') return null;
    return { start, frame, events, keys };
  } catch {
    return null;
  }
}
