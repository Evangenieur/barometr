/**
 * What the visitor did while the years played: one stack of actions per year at most, written as short as possible in the part of the address
 * after the # sign: it never reaches the server. The rest of the address is the view they ended on.
 * Links live longer than code: never change what a VERSION means, add another one.
 */
import { MAX_REST_S } from '@/lib/clock';
import { comparedIn, isSameCompared, MAX_COMPARED } from '@/lib/compare';
import { cleanNote, MAX_NOTE } from '@/lib/notes';
import { getAllDomains } from '@/lib/domains/registry';
import { MARK_SEPARATOR } from '@/lib/marks';
import { recordingIn } from '@/lib/address';
import { SCROLL_HEAD, SCROLL_PARTS } from '@/lib/panelScroll';
import { isSamePanel } from '@/lib/replay/edit';
import { BitReader, BitWriter } from '@/lib/replay/bits';
import { rounded, STEP, worldPx } from '@/lib/replay/path';
import type { Rest } from '@/lib/clock';
import type { Note } from '@/lib/notes';
import type { NavState, SheetSize } from '@/lib/domains/types';
import type { Key, Pose } from '@/lib/replay/path';

const VERSION = 1;
/** The same, and after each view the panel: is the ranking open, how far is it scrolled. Only written when there is something to say. */
const VERSION_PANEL = 2;
/** The start is a keyframe; then says whether the panel follows each view */
const VERSION_START = 3;
/** The panel always follows, with the height of its sheet; the start says whether it is a keyframe */
const VERSION_SIZE = 4;
/** Says whether the start is a keyframe, whether the panel follows, whether its height does; ends with the pauses */
const VERSION_REST = 5;
/** The same, there may be no pause; then the comments */
const VERSION_NOTE = 6;
/** The same, there may be no pause nor comment; each view says which countries are side by side. It is the last number that
    3 bits can hold: another one follows, 0 so far, for the versions to come. */
const VERSION_COMPARE = 7;
const SIZES: SheetSize[] = ['part', 'dial', 'full'];
const SIZE_BITS = 2;
const PARAM = 'r=';

/** Room left to the map by the sheet, the year and the legend, in px */
export interface FrameSize { width: number; height: number }

/** All that happened in one year of the dial: the view it left, and the room the panels left to the map */
export interface Stack { year: number; nav: NavState; frame: FrameSize }

export interface Replay {
  /** The first one is the start; each holds the whole view, whatever changed that year */
  stacks: Stack[];
  keys: Key[];
  /** Years the animation stops on for a while, in order */
  rests: Rest[];
  /** What the author of the link says of some years, in order */
  notes: Note[];
  /** The visitor chose the start themselves: it is a keyframe like the others */
  hasStart?: boolean | undefined;
}
// ─── Names ───────────────────────────────────────────────────────────────────

const HASH_BITS = 16;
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

const SCROLL_PART_BITS = Math.log2(SCROLL_PARTS);
const FRAME_PX = 8;
function writeFrame(out: BitWriter, { width, height }: FrameSize): void {
  out.natural(width / FRAME_PX, 6);
  out.natural(height / FRAME_PX, 6);
}
const readFrame = (input: BitReader): FrameSize =>
  ({ width: Math.max(1, input.natural(6)) * FRAME_PX, height: Math.max(1, input.natural(6)) * FRAME_PX });

/** Most used first, in French, English and Spanish: 4 bits for the first 8, 6 for the next 16, 8 for the next 32, 10 for the others.
    Any other letter goes by its number. Part of the format: never change it. */
const LETTERS = " esaintrloudcmpégvfbhq0123,.'’yxjkzwàèêçùôîâñóáíú:;!?%()-+/\"«»&€$456789ABCDEFGHIJKLMNOPQRSTUVWXYZÉÀÈÊÇœ…–—¿¡";
const LETTER_BITS = 3;
function writeText(out: BitWriter, text: string): void {
  const letters = [...text];
  out.natural(letters.length, 5);
  for (const letter of letters) {
    const place = LETTERS.indexOf(letter);
    out.natural(place === -1 ? LETTERS.length + letter.codePointAt(0)! : place, LETTER_BITS);
  }
}
function readText(input: BitReader): string {
  const length = input.natural(5);
  if (length > MAX_NOTE) throw new Error('Not a comment');
  const text = Array.from({ length }, () => {
    const place = input.natural(LETTER_BITS);
    // Throws past the last letter there is
    return LETTERS[place] ?? String.fromCodePoint(place - LETTERS.length);
  }).join('');
  return cleanNote(text);
}

// ─── The whole ───────────────────────────────────────────────────────────────

/** The first key is written from here */
const ORIGIN: Pose = { x: 0.5, y: 0.5, zoom: 1, bearing: 0 };

const isSameFrame = (a: FrameSize, b: FrameSize) => Math.abs(a.width - b.width) < FRAME_PX && Math.abs(a.height - b.height) < FRAME_PX;
const isSameView = (a: NavState, b: NavState) => a.domainId === b.domainId && a.indicatorId === b.indicatorId;

/** Each name in turn takes the circle off, or adds it at the end */
const toggleAll = (marks: string[], names: string[]) =>
  names.reduce((list, name) => (list.includes(name) ? list.filter((m) => m !== name) : [...list, name]), marks);

/** What to toggle to get from one list to the other. Their order counts, the last circle decides the colours: a mark moved to the end is there twice. */
function togglesBetween(before: string[], after: string[]): string[] {
  const kept = before.filter((m) => after.includes(m));
  let same = 0;
  while (same < kept.length && kept[same] === after[same]) same++;
  return [...before.filter((m) => !after.includes(m)), ...kept.slice(same), ...after.slice(same)];
}

/** Only what the year changed */
function writeNav(out: BitWriter, nav: NavState, before: NavState): void {
  const isOther = nav.countryCode !== before.countryCode;
  out.flag(isOther);
  if (isOther) writeCountry(out, nav.countryCode);
  out.flag(!isSameView(nav, before));
  if (!isSameView(nav, before)) writeView(out, nav.domainId, nav.indicatorId);
  out.flag(nav.showsValues);
  writeNames(out, togglesBetween(before.marks, nav.marks));
}
function readNavChange(input: BitReader, before: NavState, year: number | null): NavState {
  const countryCode = input.flag() ? readCountry(input) : before.countryCode;
  const view = input.flag() ? readView(input) : { domainId: before.domainId, indicatorId: before.indicatorId };
  const showsValues = input.flag();
  return { ...view, countryCode, year, showsValues, marks: toggleAll(before.marks, readNames(input)) };
}

/** In their order, which gives them their colours */
function writeCompared(out: BitWriter, nav: NavState, before: NavState): void {
  out.flag(!isSameCompared(nav, before));
  if (isSameCompared(nav, before)) return;
  const codes = comparedIn(nav);
  out.natural(codes.length, 2);
  codes.forEach((code) => writeCountry(out, code));
}
function readCompared(input: BitReader, before: NavState): string[] {
  if (!input.flag()) return before.compared ?? [];
  const length = input.natural(2);
  if (length > MAX_COMPARED) throw new Error('Too many countries');
  return Array.from({ length }, () => readCountry(input)).filter((code) => code !== null);
}

/** Its row by number in the ranking, by name in the country panel */
function writePanel(out: BitWriter, nav: NavState, before: NavState, hasSize: boolean): void {
  out.flag(!isSamePanel(nav, before));
  if (isSamePanel(nav, before)) return;
  if (hasSize) out.bits(SIZES.indexOf(nav.size ?? 'part'), SIZE_BITS);
  out.flag(nav.ranking ?? false);
  const [name, part] = (nav.scroll ?? '').split('.');
  out.flag(!!name);
  if (!name) return;
  out.bits(Number(part), SCROLL_PART_BITS);
  const row = /^r(\d+)$/.exec(name);
  out.flag(row !== null);
  if (row) { out.natural(Number(row[1]), 4); return; }
  out.flag(name === SCROLL_HEAD);
  if (name !== SCROLL_HEAD) writeName(out, name);
}
function readPanel(input: BitReader, before: NavState, hasSize: boolean): Pick<NavState, 'ranking' | 'scroll' | 'size'> {
  if (!input.flag()) return { ranking: before.ranking ?? false, scroll: before.scroll ?? '', size: before.size ?? 'part' };
  const size = (hasSize ? SIZES[input.bits(SIZE_BITS)] : undefined) ?? 'part';
  const ranking = input.flag();
  if (!input.flag()) return { ranking, scroll: '', size };
  const part = input.bits(SCROLL_PART_BITS);
  const name = input.flag() ? `r${input.natural(4)}` : input.flag() ? SCROLL_HEAD : readName(input);
  return { ranking, scroll: `${name}.${part}`, size };
}
const isSameNav = (a: NavState, b: NavState) =>
  isSameView(a, b) && a.countryCode === b.countryCode && a.showsValues === b.showsValues && togglesBetween(a.marks, b.marks).length === 0 && isSamePanel(a, b) && isSameCompared(a, b);

const EMPTY: NavState = { domainId: null, indicatorId: null, countryCode: null, year: null, marks: [], showsValues: false };

function write({ stacks, keys: placed, rests, notes, hasStart }: Replay): string {
  const out = new BitWriter();
  const hasPanel = stacks.some(({ nav }) => !isSamePanel(nav, EMPTY));
  const hasSize = stacks.some(({ nav }) => (nav.size ?? 'part') !== 'part');
  const hasCompared = stacks.some(({ nav }) => comparedIn(nav).length > 0);
  const hasNotes = notes.length > 0 || hasCompared;
  const hasRests = rests.length > 0 || hasNotes;
  out.bits(hasCompared ? VERSION_COMPARE : hasNotes ? VERSION_NOTE : hasRests ? VERSION_REST : hasSize ? VERSION_SIZE : hasStart ? VERSION_START : hasPanel ? VERSION_PANEL : VERSION, 3);
  if (hasCompared) out.natural(0, 0);
  if (hasRests) {
    out.flag(hasStart ?? false);
    out.flag(hasPanel || hasSize);
    if (hasPanel || hasSize) out.flag(hasSize);
  } else if (hasSize) out.flag(hasStart ?? false);
  else if (hasStart) out.flag(hasPanel);
  const { year: first, nav: start } = stacks[0]!;
  out.signed(first - BASE_YEAR, 5);
  // null: from the first year of the dial, whichever it is by then
  out.flag(start.year !== null);

  const keys = new Map(placed.map((key) => [key.year, key]));
  let nav = EMPTY;
  let frame: FrameSize = { width: 0, height: 0 };
  let pose: Pose = ORIGIN;
  let year = first - 1;
  const changes = new Map<number, Stack>();
  let seen: Stack | null = null;
  for (const stack of stacks) {
    if (!seen || !isSameNav(stack.nav, seen.nav) || !isSameFrame(stack.frame, seen.frame)) changes.set(stack.year, seen = stack);
  }
  const years = [...new Set([...keys.keys(), ...changes.keys()])].sort((a, b) => a - b);
  out.natural(years.length, 3);
  for (const next of years) {
    const [key, stack] = [keys.get(next), changes.get(next)];
    out.natural(next - year - 1, 1);
    year = next;
    out.flag(key !== undefined);
    if (key) {
      const { key: read, steps } = rounded(key, pose);
      pose = read;
      out.signed(steps.zoom, 2);
      out.signed(steps.x, 4);
      out.signed(steps.y, 4);
      out.flag(steps.bearing !== 0);
      if (steps.bearing !== 0) out.signed(steps.bearing, 4);
    }
    out.flag(stack !== undefined);
    if (stack) {
      writeNav(out, stack.nav, nav);
      if (hasCompared) writeCompared(out, stack.nav, nav);
      if (hasPanel || hasSize) writePanel(out, stack.nav, nav, hasSize);
      nav = stack.nav;
      const isResized = !isSameFrame(stack.frame, frame);
      out.flag(isResized);
      if (isResized) writeFrame(out, frame = stack.frame);
    }
  }
  if (hasRests) {
    out.natural(rests.length, 0);
    let before = first - 1;
    for (const rest of rests) {
      out.natural(rest.year - before - 1, 2);
      out.natural(rest.seconds - 1, 1);
      before = rest.year;
    }
  }
  if (hasNotes) {
    out.natural(notes.length, 0);
    let before = first - 1;
    for (const note of notes) {
      out.natural(note.year - before - 1, 2);
      writeText(out, note.text);
      before = note.year;
    }
  }
  return out.toString();
}

export const encodeReplay = (replay: Replay): string => PARAM + write(replay);

/** null: no replay in this address, or one that can't be read; the link still opens on its view */
export function decodeReplay(hash: string): Replay | null {
  const text = recordingIn(hash);
  if (!text.startsWith(PARAM)) return null;
  try {
    const input = new BitReader(text.slice(PARAM.length));
    const version = input.bits(3);
    if (version < VERSION || version > VERSION_COMPARE) return null;
    const hasCompared = version === VERSION_COMPARE;
    // Written by a later Barometr
    if (hasCompared && input.natural(0) !== 0) return null;
    const hasNotes = version === VERSION_NOTE || hasCompared;
    const hasRests = version === VERSION_REST || hasNotes;
    const hasStart = hasRests || version === VERSION_SIZE ? input.flag() : version === VERSION_START;
    const hasPanel = version === VERSION_SIZE || (hasRests || hasStart ? input.flag() : version === VERSION_PANEL);
    const hasSize = version === VERSION_SIZE || (hasRests && hasPanel && input.flag());
    let year = BASE_YEAR + input.signed(5);
    const startYear = input.flag() ? year : null;
    const first = year;
    year--;
    const stacks: Stack[] = [];
    const keys: Key[] = [];
    let nav = EMPTY;
    let frame: FrameSize = { width: 0, height: 0 };
    let pose: Pose = ORIGIN;
    for (let left = input.natural(3); left > 0; left--) {
      year += input.natural(1) + 1;
      if (input.flag()) {
        const zoom = pose.zoom + input.signed(2) * STEP.zoom;
        const unit = STEP.px / worldPx(zoom);
        const x = pose.x + input.signed(4) * unit;
        const y = pose.y + input.signed(4) * unit;
        const bearing = pose.bearing + (input.flag() ? input.signed(4) * STEP.bearing : 0);
        pose = { x, y, zoom, bearing };
        keys.push({ year, ...pose });
      }
      if (input.flag()) {
        const before = nav;
        nav = readNavChange(input, nav, stacks.length === 0 ? startYear : year);
        if (hasCompared) nav = { ...nav, compared: readCompared(input, before) };
        if (hasPanel) nav = { ...nav, ...readPanel(input, before, hasSize) };
        if (input.flag()) frame = readFrame(input);
        stacks.push({ year, nav, frame });
      }
    }
    const rests: Rest[] = [];
    let before = first - 1;
    for (let left = hasRests ? input.natural(0) : 0; left > 0; left--) {
      before += input.natural(2) + 1;
      rests.push({ year: before, seconds: Math.min(MAX_REST_S, input.natural(1) + 1) });
    }
    const notes: Note[] = [];
    before = first - 1;
    for (let left = hasNotes ? input.natural(0) : 0; left > 0; left--) {
      before += input.natural(2) + 1;
      const text = readText(input);
      if (text) notes.push({ year: before, text });
    }
    return keys.length > 0 && stacks.length > 0 ? { stacks, keys, rests, notes, hasStart } : null;
  } catch {
    return null;
  }
}
