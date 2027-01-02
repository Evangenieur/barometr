/**
 * Remembers what the visitor does while the years play, so that a shared link can show it again.
 * Everything is kept by year of the dial, not by time: what is done while the dial is paused belongs
 * to the year it stands on, and the replay goes through it without a stop.
 */
import { bring, changed, viewOf } from '@/lib/replay/carry';
import { decodeReplay, encodeReplay } from '@/lib/replay/codec';
import { recordingIn } from '@/lib/address';
import { cleanNote } from '@/lib/notes';
import { isResting, yearAt } from '@/lib/clock';
import { isStill, joined, marksOf, moved, placesOf, showsSame, toKeyframes, without } from '@/lib/replay/edit';
import { poseAt } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Clock, Rest } from '@/lib/clock';
import type { Note } from '@/lib/notes';
import type { Carried } from '@/lib/replay/carry';
import type { FrameSize, Replay, Stack } from '@/lib/replay/codec';
import type { Key, Pose } from '@/lib/replay/path';

/** Without a move for that long, the map is at rest */
const STILL_MS = 150;
/** Between two moves closer than that, the map was on its way; a slow phone draws few of them */
const SAME_GESTURE_MS = 250;
/** A panel that opens after a choice belongs with it */
const PANEL_MS = 900;
/** Longer than the momentum of a scroll goes unheard */
const SCROLL_MS = 500;
/** What the map did during a pause is spread over the years before, to last at least this long */
const PAUSED_MOVE_MS = 700;
/** Longer than a panel takes to open */
const SETTLE_MS = 700;

/** Where something is being recorded, on the dial of the years */
interface Trace { from: number; to: number }
const NONE: number[] = [];
const NO_REST: Rest[] = [];
const NO_NOTE: Note[] = [];
/** Until the dial says */
const YEAR_MS = 120;

interface Tape {
  /** By year; the last word of each year */
  stacks: Map<number, Stack>;
  /** Position from this moment of the dial on */
  poses: Array<{ at: number; now: number; pose: Pose }>;
  /** Years the dial was paused on while the map moved */
  pauses: Set<number>;
  first: number;
  /** Where the map stood before the first gesture: a replay starts from there, even when it moved that very year */
  start: Pose;
  traces: Trace[];
  hasGesture: boolean;
  /** Something was done on the first year, before the years set off */
  hasStart?: boolean | undefined;
  /** Goes on from keyframes recorded just before */
  isCarried?: boolean;
  /** Years that passed while a hand moved the map: a keyframe for each */
  hands: Set<number>;
  /** The recording it goes on from: what it holds for the years to come stays */
  over?: Kept;
  /** And the moment it goes on from */
  from?: number;
  yearMs: number;
}

/** Beside the address, as text */
export interface Aside {
  carried: (Omit<Carried, 'whole'> & { whole: string }) | null;
  notes: Array<[view: string, notes: Note[]]>;
}

/** A recording that is over, or that came with a link */
interface Kept {
  /** As written in the address */
  hash: string;
  replay: Replay;
  /** Years with a keyframe */
  marks: number[];
  /** As read in a link, not yet brought to the years of the dial */
  isRaw: boolean;
}

/** A position of the map, and the room the panels left it */
export interface Place { pose: Pose; frame: FrameSize }

export class Recorder {
  private tape: Tape | null = null;
  private state: 'idle' | 'playing' | 'paused' = 'idle';
  /** The years have played to their end: they start again from the first */
  private isOver = false;
  /** The last recording worth sharing: playing the years again without a gesture does not erase it */
  private kept: Kept | null = null;
  private pose: Pose | null = null;
  private frame: FrameSize | null = null;
  /** The dial: its clock while it turns, its year otherwise */
  private clock: Clock | null = null;
  private year = 0;
  private isByHand = false;
  /** A hand is on the map, recorded or not */
  private isHeld = false;
  private movedAt = -Infinity;
  /** Where the map was when the hand came on it */
  private touched: Pose | null = null;
  private scrolledAt = -Infinity;
  private chosen = { now: -Infinity, year: 0 };

  private listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private tell(): void { this.listeners.forEach((listener) => listener()); }

  // ─── Left as it is ─────────────────────────────────────────────────────────

  /** The page opens that way; once changed, it stays so on the way back from the About page */
  private locked = true;
  /** The visitor went their own way since: turning the dial leaves the map to them */
  private strayed = false;
  /** Nothing done from now on is recorded, nor changes what was */
  isLocked = (): boolean => this.locked;
  isAstray = (): boolean => this.strayed;
  lock(): void {
    // What was just done still counts
    this.settle();
    this.locked = true;
    this.strayed = false;
    this.tell();
  }
  /** What is done next is recorded again, from the view as it is when there was nothing yet */
  unlock(nav: NavState): void {
    const { tape } = this;
    this.locked = this.strayed = false;
    if (!this.kept && tape) {
      this.tape = this.blank(tape.first, null, nav, performance.now());
      this.state = this.tape ? 'paused' : 'idle';
    }
    this.tell();
  }
  /** The map is where they left it, not where the animation has it */
  stray(): void { this.strayed = true; }
  /** Back to what was recorded */
  rejoin(): void { this.strayed = false; }

  /** The recording is on: a change of view with the same year belongs to it */
  get isOn(): boolean { return this.state === 'playing' || this.state === 'paused'; }
  /** Something was recorded, and what comes next will be too */
  isRecording = (): boolean => !this.locked && this.isOn && !this.isOver && !!(this.tape?.hasGesture || this.tape?.isCarried);
  /** Of what a shared link would show again */
  get marks(): number[] {
    const { tape } = this;
    if (!tape?.hasGesture) return this.kept?.marks ?? NONE;
    const now = this.yearAt(performance.now());
    const done = [...tape.traces.map(({ to }) => Math.round(to)), ...tape.hands];
    return [...new Set([...done, ...(tape.over?.marks.filter((year) => year > now) ?? NONE)])];
  }
  /** A shared link would show something again; a finger that only rests on the map does not count */
  isShareable = (): boolean => (this.kept?.marks.length ?? 0) > 0 || (this.state === 'playing' && !!this.tape?.hasGesture);
  /** Read in the address, and not shown yet: the years of the map are not there */
  isRaw = (): boolean => this.kept?.isRaw ?? false;
  /** Years the animation stops on for a while */
  rests = (): Rest[] => this.kept?.replay.rests ?? NO_REST;
  /** What is said of some years */
  notes = (): Note[] => this.kept?.replay.notes ?? NO_NOTE;
  /** Those that can be taken out: nothing is being recorded, and they are not locked */
  keyframes = (): number[] => (this.locked || this.tape?.hasGesture || this.state === 'playing' ? NONE : this.kept?.marks ?? NONE);

  /** `isFromStart`: from the first year of the dial. What was recorded until then still counts. */
  play(clock: Clock, isFromStart: boolean, nav: NavState): void {
    const { from } = clock;
    this.undoing = null;
    this.isOver = this.hasEnded = false;
    const isAfresh = isFromStart || !this.isOn || !this.tape || from < this.tape.first;
    if (isAfresh) this.save();
    // On the first year too, the keyframe there may be stays
    if (isAfresh && this.kept && from >= this.kept.replay.stacks[0]!.year) {
      this.resume(from, clock, nav);
      return;
    }
    if (isAfresh || !this.tape) {
      this.tape = this.blank(from, isFromStart ? null : from, nav, clock.setAt);
      if (!this.tape) return;
    } else {
      this.rewind(from, nav);
    }
    this.tape.yearMs = clock.yearMs;
    this.clock = clock;
    this.state = 'playing';
    // A gesture begun just before the years set off goes on with them
    if (this.isHeld) this.touch();
    this.tell();
  }

  private blank(first: number, year: number | null, nav: NavState, now: number): Tape | null {
    const { pose, frame } = this;
    return pose && frame && {
      stacks: new Map([[first, { year: first, nav: { ...nav, year }, frame }]]), poses: [{ at: first, now, pose }],
      pauses: new Set(), first, start: pose, traces: [], hands: new Set(), hasGesture: false, yearMs: YEAR_MS,
    };
  }
  /** The dial stands still on a year, with nothing recorded yet: what is done there will be. `first`: that of the dial. */
  arm(first: number, year: number, nav: NavState): void {
    if (this.tape || this.kept) return;
    this.tape = this.blank(first, null, nav, performance.now());
    this.year = year;
    this.state = this.tape ? 'paused' : 'idle';
  }
  /** What was recorded has been shown to its end, on that year */
  finish(year: number): void {
    this.resume(year, null, null, true);
    this.isOver = this.hasEnded = true;
    this.tell();
  }
  /** It is about to be shown */
  start(): void { this.isOver = this.hasEnded = this.strayed = false; }

  /** The years have just played to their end, not turned there by hand */
  private hasEnded = false;
  isAtEnd = (): boolean => this.hasEnded;
  /** The recording already shown leaving for the share button, as written in the address: once is enough, until it changes */
  private told: string | null = null;
  /** It has nothing new: shown leaving already, come with a link, or brought from another map */
  isTold = (): boolean => this.kept !== null && this.kept.hash === this.told;
  /** true: this recording has not left yet; now it has */
  tells(): boolean {
    this.settle();
    if (!this.kept || this.kept.hash === this.told) return false;
    this.told = this.kept.hash;
    return true;
  }

  /** Ends the recording, to show it again. false: there is none. */
  save(): boolean {
    if (this.tape?.hasGesture) {
      this.kept = this.keep(this.keyframed(this.tape));
    }
    this.tape = null;
    this.state = 'idle';
    this.isByHand = false;
    this.clock = null;
    this.tell();
    return this.kept !== null;
  }
  /** Where the map is */
  get place(): Place | null { return this.pose && this.frame && { pose: this.pose, frame: this.frame }; }
  get saved(): Replay | null { return this.kept?.replay ?? null; }

  /** The recording of a link: it can be shown and shared again like the visitor's own. */
  adopt(hash: string, replay: Replay): void {
    this.kept = { hash: recordingIn(hash), replay, marks: NONE, isRaw: true };
    this.told = this.kept.hash;
    if (this.years) this.setYears(this.years);
    this.tell();
  }

  /**
   * The visitor goes on by themselves from this moment of the recording. What they do replaces what
   * was there for the years it lasts; the ones after stay.
   */
  resume(at: number, clock: Clock | null, nav: NavState | null, isCarried = false): void {
    if (!this.kept) return;
    const { replay: { stacks, keys }, marks } = this.kept;
    const first = stacks[0]!.year;
    const seen = stacks.filter((stack, i) => i === 0 || stack.year <= at);
    const poses: Tape['poses'] = [];
    for (let year = first; year <= Math.max(first, at); year++) poses.push({ at: year, now: -Infinity, pose: poseAt(keys, year) });
    this.pose = poseAt(keys, at);
    this.frame ??= seen[seen.length - 1]!.frame;
    this.tape = {
      stacks: new Map(seen.map((stack) => [stack.year, stack])), poses, pauses: new Set(), first, start: keys[0]!, hasGesture: false, isCarried,
      hands: new Set(), hasStart: this.kept.replay.hasStart, over: this.kept, from: at,
      traces: marks.filter((year) => year <= at).map((year) => ({ from: year, to: year })),
      yearMs: clock?.yearMs ?? YEAR_MS,
    };
    this.clock = clock;
    this.year = Math.round(at);
    this.state = clock ? 'playing' : 'paused';
    if (nav) this.follow(performance.now(), nav);
    this.tell();
  }

  // ─── Taking something out ──────────────────────────────────────────────────

  private undoing: Kept | null = null;
  /** All of it was erased: with what was set aside for other maps */
  private undoingCarried: Carried | null = null;
  private undoingNotes: Map<string, Note[]> | null = null;
  /** A keyframe was moved, not taken out */
  private isUndoingMove = false;
  undoes = (): 'erase' | 'move' | null => (!this.undoing || this.locked ? null : this.isUndoingMove ? 'move' : 'erase');

  /** The years the dial stops on */
  private years: number[] | null = null;
  /** `nav`: the view that has these years. true: the dial stood on the first year, and has to go to this one. */
  setYears(years: number[], nav?: NavState): boolean {
    const end = this.years?.[this.years.length - 1];
    this.years = years;
    // A link is read before the years are known
    if (this.kept?.isRaw) this.kept = this.keep(this.kept.replay, this.kept.hash);
    const isMoved = !!nav && this.startOn(years, end ?? years[years.length - 1]!, nav);
    this.tell();
    return isMoved;
  }
  /** A figure of the panel opened another map from the first year, or a link was made when the years began elsewhere: the start goes to the first year there is */
  private startOn(years: number[], end: number, nav: NavState): boolean {
    this.settle();
    const { kept, carried, state } = this;
    const start = kept?.replay.stacks[0];
    if (!kept || !start || state === 'playing' || start.year === years[0] || viewOf(start.nav) !== viewOf(nav)) return false;
    const whole = (carried?.shown && changed(carried, kept.replay, nav)) ?? kept.replay;
    const next: Carried = { whole, view: viewOf(nav), end, shown: null };
    const replay = { ...bring(next, nav, years), notes: kept.replay.notes.filter(({ year }) => year >= years[0]! && year <= years[years.length - 1]!) };
    const moved = this.keep(toKeyframes(replay, years, placesOf(replay)));
    this.told = moved?.hash ?? null;
    this.carried = next;
    next.shown = { hash: moved?.hash ?? null, first: years[0]!, last: years[years.length - 1]! };
    if (!this.tape) { this.kept = moved; return false; }
    const stood = this.year === start.year;
    if (stood) this.year = years[0]!;
    this.swap(moved);
    return stood;
  }

  /** The dial is turned by hand: the recording waits, whole. */
  hold(year: number): void {
    // With nothing left, all of it can still come back until the next gesture
    if (this.kept) this.undoing = null;
    if (this.isOn) {
      this.clock = null;
      this.year = year;
      this.state = 'paused';
    }
    this.settle();
  }
  /** The years were played to their end, with or without a recording: what comes next is not part of the story */
  isFinished = (): boolean => this.isOver;

  // ─── From one map to another ───────────────────────────────────────────────

  private carried: Carried | null = null;
  /** What was said on each map, by view */
  private notesOf = new Map<string, Note[]>();
  /** Between two maps: the next one with past years takes it up */
  private isAway = false;
  /** Past year the visitor had stopped on; null: the years play from the first */
  heldYear: number | null = null;
  /** For the dial of the next map: on its first year when it stood on the first one here */
  get opensOn(): number | null { return this.startsThere && this.heldYear !== null ? -Infinity : this.heldYear; }
  /** The other map was asked for on the first year: it is the start the visitor wants */
  private startsThere = false;

  /** Another map opens. `from`: the one that was there. `year`: the past year the dial stood on. */
  leave(from: NavState, year: number | null): void {
    if (this.isAway) return;
    clearTimeout(this.settling);
    const { isOver } = this;
    this.save();
    const { kept, carried } = this;
    this.notesOf.set(viewOf(from), kept?.replay.notes ?? NO_NOTE);
    const end = this.years?.[this.years.length - 1] ?? 0;
    if (carried?.shown) {
      if ((kept?.hash ?? null) !== carried.shown.hash) {
        const whole = changed(carried, kept?.replay ?? null, from);
        this.carried = whole && { whole, view: viewOf(from), end, shown: null };
      }
    } else if (kept) {
      this.carried = { whole: kept.replay, view: viewOf(from), end, shown: null };
    }
    this.kept = this.undoing = null;
    this.isOver = isOver;
    this.isAway = true;
    this.heldYear = year;
    this.startsThere = year !== null && year === this.years?.[0];
    this.tell();
  }
  /** Its past years are there. true: the years are to be played, with what is left of the recording. */
  enter(years: number[], year: number, nav: NavState): boolean {
    if (!this.isAway) return false;
    const { carried, heldYear, pose, frame } = this;
    const startsThere = this.startsThere && !this.locked;
    this.isAway = false;
    this.heldYear = null;
    this.years = years;
    const first = years[0]!;
    const notes = (this.notesOf.get(viewOf(nav)) ?? NO_NOTE).filter(({ year: of }) => years.includes(of));
    const replay: Replay = carried ? { ...bring(carried, nav, years), notes }
      // Nothing to show again but what was said, on the map as it is
      : notes.length > 0 && pose && frame ? { stacks: [{ year: first, nav: { ...nav, year: null }, frame }], keys: [{ ...pose, year: first }], rests: NO_REST, notes }
      : { stacks: [], keys: [], rests: NO_REST, notes: NO_NOTE };
    if (startsThere && pose && frame) {
      replay.stacks[0] = { year: first, nav: { ...nav, year: null }, frame };
      // For as long as the map stood on the start before: the old one must not come back as a keyframe of its own
      const [was] = replay.keys;
      const moves = was ? replay.keys.findIndex((key) => !isStill(was, key)) : 0;
      const stood = moves === -1 ? replay.keys.length : moves;
      replay.keys = [{ ...pose, year: first }, ...replay.keys.map((key, i) => (i < stood ? { ...pose, year: key.year } : key)).slice(1)];
      replay.hasStart = true;
    } else if (replay.stacks.length === 0) return false;
    this.kept = this.keep(toKeyframes(replay, years, placesOf(replay)));
    // The same, written otherwise: it does not leave for the share button because the map has changed
    this.told = this.kept?.hash ?? null;
    if (carried) carried.shown = { hash: this.kept?.hash ?? null, first: years[0]!, last: years[years.length - 1]! };
    if (heldYear === null && nav.year === null) return true;
    if (this.kept) this.resume(year, null, null, true);
    return false;
  }
  /** Something recorded on another map is about to be shown on this one */
  awaits = (): boolean => this.isAway && this.heldYear === null && this.carried !== null;
  /** Something of the recording is still to come after this year, and nothing new was done since */
  goesOn(year: number): boolean {
    return !this.tape?.hasGesture && (this.kept?.marks.some((mark) => mark > year) ?? false);
  }

  /** What a shared link leaves out: kept for the other maps, and what was said on them */
  aside(): Aside | null {
    const { carried } = this;
    const notes = [...this.notesOf].filter(([, said]) => said.length > 0);
    return carried || notes.length > 0 ? { carried: carried && { ...carried, whole: encodeReplay(carried.whole) }, notes } : null;
  }
  /** The page was loaded again, with this in its address and beside it */
  takeBack(recording: string, aside: Aside | null): void {
    const replay = decodeReplay(recording);
    const whole = aside?.carried && decodeReplay(aside.carried.whole);
    this.carried = whole ? { ...aside!.carried!, whole } : null;
    this.notesOf = new Map(aside?.notes);
    if (replay) this.adopt(recording, replay);
    // Nothing of it on this map: the next one takes it up
    else this.isAway = this.carried !== null || this.notesOf.size > 0;
  }

  /** The map is in someone's hand, or on its way to what they chose */
  isBusy(): boolean {
    const now = performance.now();
    return this.isHeld || now - this.movedAt < STILL_MS || now - this.scrolledAt < SCROLL_MS || now - this.chosen.now < PANEL_MS;
  }
  /** While the years play: the year from which the recording goes on by itself, null when nothing is left of it */
  join(): number | null {
    if (this.state !== 'playing') return null;
    const { clock } = this;
    const at = this.yearAt(performance.now());
    if (!this.save()) return null;
    if (this.goesOn(at)) return at;
    this.resume(at, clock, null, true);
    return null;
  }

  /** While nothing plays, what was done becomes keyframes, the same as a link would hold */
  settle(): void {
    clearTimeout(this.settling);
    if (this.state === 'playing' || !this.tape?.hasGesture) return;
    this.swap(this.keep(this.keyframed(this.tape)), true);
  }
  private settling: ReturnType<typeof setTimeout> | undefined;
  /** Once the map and the panels are at rest */
  private settleSoon(): void {
    clearTimeout(this.settling);
    this.settling = setTimeout(() => {
      if (this.state === 'playing' || !this.tape?.hasGesture) return;
      if (this.isByHand || performance.now() - this.movedAt < STILL_MS) this.settleSoon();
      else this.settle();
    }, SETTLE_MS);
  }

  /** Takes out the keyframe of that year. Returns what is left to show, null when there was none. */
  erase(year: number): Replay | null {
    const { kept } = this;
    if (!kept?.marks.includes(year) || this.state === 'playing') return null;
    this.undoing = kept;
    this.isUndoingMove = false;
    this.undoingCarried = this.undoingNotes = null;
    const left = without(kept.replay, year);
    this.swap(this.keep(left), undefined, left);
    return left;
  }
  /** The animation stops on that year for so long, 0 to take the pause out. A year without a keyframe gets one. */
  rest(year: number, seconds: number): boolean {
    return this.mark(year, (replay) => ({ ...replay, rests: withYear(replay.rests, year, seconds > 0 ? { year, seconds } : null) }));
  }
  /** What the visitor says of that year; nothing to take it out. A year without a keyframe gets one. */
  annotate(year: number, text: string): boolean {
    const clean = cleanNote(text);
    if (clean === (this.notes().find((note) => note.year === year)?.text ?? '')) return true;
    return this.mark(year, (replay) => ({ ...replay, notes: withYear(replay.notes, year, clean ? { year, text: clean } : null) }));
  }
  private mark(year: number, change: (replay: Replay) => Replay): boolean {
    this.settle();
    if (this.locked || this.state === 'playing' || !this.tape || !this.pose) return false;
    const { pose, tape } = this;
    // Nothing recorded yet: this is all there is, on the view as it is
    const next = change(this.kept?.replay ?? { stacks: [{ ...this.lastStack(tape), year: tape.first }], keys: [{ ...pose, year: tape.first }], rests: NO_REST, notes: NO_NOTE });
    this.year = year;
    this.undoing = null;
    this.swap(this.keep(next), true, next);
    return true;
  }
  /** The map as it opens, with the interface as it is now: the map sets it */
  home: (() => Place) | null = null;
  /** The keyframe of a year goes to another one, without any. Returns what there is to show then, null when it cannot go there. */
  shift(from: number, to: number): Replay | null {
    const { kept, tape } = this;
    const home = this.home?.();
    if (!kept?.marks.includes(from) || kept.marks.includes(to) || this.state === 'playing' || !home) return null;
    const next = this.keep(moved(kept.replay, from, to, { home, lasts: Math.ceil(PAUSED_MOVE_MS / (tape?.yearMs ?? YEAR_MS)) }));
    // It would change nothing there, as closing a panel before it opens
    if (!next?.marks.includes(to)) return null;
    this.undoing = kept;
    this.isUndoingMove = true;
    this.undoingCarried = this.undoingNotes = null;
    this.year = to;
    this.swap(next);
    return next.replay;
  }
  /** Takes out all of them, those of other maps too: the view as it is becomes the one to start from. false: there was nothing. */
  clear(nav: NavState): boolean {
    this.settle();
    const { kept } = this;
    if (!kept || this.state === 'playing') return false;
    const { carried } = this;
    this.kept = this.carried = null;
    this.tape = this.blank(this.tape?.first ?? kept.replay.stacks[0]!.year, null, nav, performance.now());
    this.state = this.tape ? 'paused' : 'idle';
    this.undoing = kept;
    this.isUndoingMove = false;
    this.undoingCarried = carried;
    this.undoingNotes = this.notesOf;
    this.notesOf = new Map();
    this.tell();
    return true;
  }
  undo(): Replay | null {
    const kept = this.undoing;
    if (!kept || this.state === 'playing') return null;
    this.undoing = null;
    this.carried ??= this.undoingCarried;
    this.notesOf = this.undoingNotes ?? this.notesOf;
    this.undoingCarried = this.undoingNotes = null;
    this.swap(kept);
    return kept.replay;
  }
  /** null without a keyframe. `hash`: as it came, until something changes. */
  private keep(replay: Replay, hash?: string): Kept | null {
    const written = encodeReplay(hash ? toKeyframes(replay, this.years, placesOf(replay)) : replay);
    const read = decodeReplay(written);
    const marks = read ? marksOf(read) : [];
    return read && marks.length > 0 ? { hash: hash ?? written, replay: read, marks, isRaw: false } : null;
  }
  /** The dial stands still: the recording is now this one, and goes on from there */
  private swap(kept: Kept | null, isCarried = this.tape?.isCarried, left?: Replay): void {
    const { tape, year } = this;
    this.kept = kept;
    if (kept) this.resume(year, null, null, isCarried);
    else if (tape) {
      // Nothing is left but the view it starts on
      this.tape = this.blank(tape.first, null, left?.stacks[0]!.nav ?? this.lastStack(tape).nav, performance.now());
      if (this.tape) this.tape.start = tape.start;
    }
    this.tell();
  }

  /** Playing again from an earlier year: what follows is recorded anew */
  private rewind(to: number, nav: NavState): void {
    const { tape } = this;
    if (!tape || !this.pose || !this.frame) return;
    if (![...tape.stacks.keys()].some((year) => year > to) && !tape.poses.some(({ at }) => at > to)) return;
    for (const year of tape.stacks.keys()) if (year > to) tape.stacks.delete(year);
    tape.poses = [...tape.poses.filter(({ at }) => at <= to), { at: to, now: performance.now(), pose: this.pose }];
    tape.pauses.add(to);
    for (const year of tape.hands) if (year > to) tape.hands.delete(year);
    tape.traces = tape.traces.filter(({ from }) => from <= to).map(({ from, to: end }) => ({ from, to: Math.min(end, to) }));
    this.put(to, { nav, frame: this.frame });
  }

  /** The dial stopped, or was turned by hand */
  stop(year: number, isEnd: boolean): void {
    if (isEnd && this.clock) this.hasEnded = true;
    this.clock = null;
    this.year = year;
    if (!this.isOn) return;
    this.state = 'paused';
    this.isOver ||= isEnd;
    this.settleSoon();
    this.tell();
  }

  private isForAllYears = false;
  /** A country is about to be followed in the ranking, or let go: to see where it comes from, that goes for all the years */
  chooseForAllYears(): void { this.isForAllYears = !this.clock && this.state !== 'playing'; }
  /** false: other years have a country of their own, which stays */
  private putInAllYears(nav: NavState): boolean {
    this.settle();
    const { tape, kept } = this;
    if (!tape) return false;
    const stacks = kept?.replay.stacks ?? [...tape.stacks.values()];
    const others = stacks.filter(({ year }, i) => i === 0 || year !== this.year);
    if (others.some((stack) => stack.nav.countryCode !== others[0]!.nav.countryCode)) return false;
    const { countryCode, compared = [], marks, showsValues, ranking = false, scroll = '', size = 'part' } = nav;
    const hasStart = countryCode !== null || (kept?.replay ?? tape).hasStart;
    const all = kept && this.keep({
      keys: kept.replay.keys,
      rests: kept.replay.rests,
      notes: kept.replay.notes,
      hasStart,
      stacks: stacks.map((stack) => ({ ...stack, nav: { ...stack.nav, countryCode, compared, marks, showsValues, ranking, scroll, size } })),
    });
    if (all) this.swap(all);
    else {
      this.kept = null;
      this.tape = this.blank(tape.first, null, nav, performance.now());
      if (this.tape) this.tape.start = tape.start;
    }
    // The map may go to that country
    if (this.tape) Object.assign(this.tape, { hasGesture: true, hasStart });
    this.undoing = null;
    this.settleSoon();
    this.tell();
    return true;
  }

  /** The view as it is now; the first call after a change counts */
  follow(now: number, nav: NavState): void {
    const isForAll = this.isForAllYears;
    this.isForAllYears = false;
    if (isForAll && !this.locked && this.isOn && this.putInAllYears(nav)) return;
    const { tape } = this;
    if (!tape || !this.isOn || !this.frame) return;
    const before = this.lastStack(tape).nav;
    const isOther = nav.domainId !== before.domainId || nav.indicatorId !== before.indicatorId;
    if (showsSame(nav, before)) return;
    if (this.locked) { this.strayed = true; return; }
    if (isOther && nav.year !== null) {
      // The other map opens on that year, and waits
      this.clock = null;
      this.year = nav.year;
      this.state = 'paused';
    }
    const at = this.yearAt(now);
    // The first year keeps the view it started on
    const year = Math.max(Math.round(at), this.lastStack(tape).year, this.clock ? tape.first + 1 : tape.first);
    this.chosen = { now, year };
    this.put(year, { nav, frame: this.frame });
    tape.hasGesture = true;
    if (year === tape.first) tape.hasStart = true;
    this.undoing = null;
    tape.traces.push(this.traceAt(at));
    if (this.state === 'paused') this.settleSoon();
    this.tell();
  }

  /** While the years play, the first one keeps the view they started on: what is done then goes to the next */
  private traceAt(at: number): Trace {
    return { from: at, to: this.clock ? Math.max(at, this.tape!.first + 1) : at };
  }

  /** At each move of the map, whoever moves it */
  move(now: number, pose: Pose, frame: FrameSize): void {
    this.movedAt = now;
    const before = this.pose;
    // The library brings the longitude back between -180 and 180, and the angle too
    this.pose = !before ? pose : {
      ...pose,
      x: pose.x + Math.round(before.x - pose.x),
      bearing: pose.bearing + Math.round((before.bearing - pose.bearing) / 360) * 360,
    };
    this.frame = frame;
    const { tape } = this;
    if (!tape || this.state === 'idle' || this.locked) return;
    const at = this.yearAt(now);
    const from = tape.poses[tape.poses.length - 1]!;
    if (this.isByHand && this.clock && now - from.now < SAME_GESTURE_MS) {
      for (let year = Math.floor(from.at) + 1; year <= at; year++) tape.hands.add(year);
    }
    // The dial was turned back meanwhile
    if (tape.poses[tape.poses.length - 1]!.at > at) tape.poses = tape.poses.filter((p) => p.at <= at);
    tape.poses.push({ at, now, pose: this.pose });
    // Before the years set off, the visitor chooses where they start from
    if (at <= tape.first && (!this.clock || (!tape.hasGesture && !tape.over))) tape.start = this.pose;
    if (at <= tape.first && !this.clock && this.isByHand && this.touched && !isStill(this.touched, this.pose)) tape.hasStart = true;
    if (!this.clock) tape.pauses.add(this.year);
    else if (isResting(this.clock, now)) tape.pauses.add(Math.round(at));
    const trace = tape.traces[tape.traces.length - 1];
    if (this.isByHand && trace) trace.to = Math.max(trace.to, at);
    const last = this.lastStack(tape);
    if (Math.abs(frame.width - last.frame.width) > 4 || Math.abs(frame.height - last.frame.height) > 4) {
      const year = now - this.chosen.now < PANEL_MS ? this.chosen.year : Math.round(at);
      this.put(Math.max(year, last.year, tape.hasGesture ? tape.first + 1 : tape.first), { nav: last.nav, frame });
    }
  }
  /** A hand scrolls a panel: `follow` tells how far, a little later */
  scroll(): void { this.scrolledAt = performance.now(); }

  /** The map has come to rest */
  land(): void {
    this.isHeld = false;
    this.isByHand = false;
    if (this.state !== 'playing') this.settleSoon();
  }

  /** The visitor's own hand on the map */
  touch(): void {
    this.isHeld = true;
    if (this.locked) { this.strayed = true; return; }
    if (!this.tape || this.state === 'idle' || this.isByHand) return;
    this.isByHand = true;
    this.tape.hasGesture = true;
    this.undoing = null;
    const at = this.yearAt(performance.now());
    this.touched = this.pose;
    this.tape.traces.push(this.traceAt(at));
    this.tell();
  }

  /** The page closes */
  forget(): void {
    this.tape = this.kept = this.undoing = this.carried = this.undoingCarried = this.undoingNotes = null;
    this.notesOf.clear();
    this.isAway = this.strayed = false;
    this.heldYear = null;
    this.isOver = false;
    this.state = 'idle';
    this.isByHand = false;
    this.clock = null;
    this.tell();
  }

  /** What to add to the address after the # sign, null when there is nothing to show again */
  hash(): string | null {
    if (!this.tape?.hasGesture) return this.kept?.hash ?? null;
    return encodeReplay(this.keyframed(this.tape));
  }

  private keyframed(tape: Tape): Replay {
    const { first, over } = tape;
    const stacks = [...tape.stacks.values()].sort((a, b) => a.year - b.year);
    const hands = [...tape.hands].sort((a, b) => a - b);
    const now = Math.ceil(this.yearAt(performance.now()));
    const passed = eachYear(tape).map((pose, i) => ({ year: first + i, ...pose }));
    if (!over) return toKeyframes({ stacks, keys: passed, rests: NO_REST, notes: NO_NOTE, hasStart: tape.hasStart }, this.years, hands);

    const { keys } = over.replay;
    const end = passed[passed.length - 1]!;
    const isMoved = hands.length > 0 || !isStill(tape.start, keys[0]!) || !isStill(poseAt(keys, end.year), end);
    // What was there before stays as it is up to the first change
    const from = [...tape.pauses].map((paused) => keyBefore(keys, spreadFrom(tape, paused)));
    const since = Math.max(first, Math.min(Math.floor(tape.from ?? first), ...from));
    const before = [...keys.filter(({ year }) => year < since), { ...poseAt(keys, since), year: since }];
    before[0] = { ...before[0]!, ...tape.start };
    const done = toKeyframes({ stacks, keys: [...before, ...passed.filter(({ year }) => year > since)], rests: NO_REST, notes: NO_NOTE, hasStart: tape.hasStart }, this.years, hands, since);
    // Nothing of what follows is on a year already done
    const year = Math.max(now, done.keys[done.keys.length - 1]!.year, done.stacks[done.stacks.length - 1]!.year);
    const whole = joined(done, over.replay, year);
    return isMoved ? whole : { ...whole, keys };
  }

  private yearAt(now: number): number {
    return this.clock ? yearAt(this.clock, now) : this.year;
  }
  private lastStack = (tape: Tape): Stack => tape.stacks.get(Math.max(...tape.stacks.keys()))!;

  private put(year: number, { nav, frame }: Omit<Stack, 'year'>): void {
    const { tape } = this;
    if (!tape) return;
    const isStart = year === tape.first;
    tape.stacks.set(year, { year, frame, nav: { ...nav, year: isStart ? tape.stacks.get(year)?.nav.year ?? null : year } });
  }
}

/** The same list with this one for that year, or none */
const withYear = <T extends { year: number }>(list: T[], year: number, one: T | null): T[] =>
  [...list.filter((other) => other.year !== year), ...(one ? [one] : [])].sort((a, b) => a.year - b.year);

/** What was done during a pause takes some time to show: the year it starts from, not further back than what was done before */
function spreadFrom({ first, hands, traces, yearMs }: Tape, paused: number): number {
  const before = [...hands, ...traces.map(({ to }) => Math.round(to))].filter((year) => year < paused);
  return Math.max(first, paused - Math.ceil(PAUSED_MOVE_MS / yearMs), ...before);
}
/** That year if the map stands still then, or the last key before, for it not to be left half way */
function keyBefore(keys: Key[], year: number): number {
  const next = keys.findIndex((key) => key.year > year);
  const before = keys[next - 1];
  return !before || isStill(before, keys[next]!) ? year : before.year;
}

function eachYear(tape: Tape): Pose[] {
  const { poses, pauses, first, start, hasGesture } = tape;
  const last = Math.max(hasGesture ? first + 1 : first, Math.ceil(poses[poses.length - 1]!.at));
  const positions: Pose[] = [];
  const mix = (a: Pose, b: Pose, t: number): Pose => ({
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom: a.zoom + (b.zoom - a.zoom) * t, bearing: a.bearing + (b.bearing - a.bearing) * t,
  });
  let i = 0;
  for (let year = first; year <= last; year++) {
    while (i + 1 < poses.length && poses[i + 1]!.at <= year) i++;
    const [a, b] = [poses[i]!, poses[i + 1]];
    const isOnItsWay = b && b.at > a.at && b.now - a.now < SAME_GESTURE_MS;
    positions.push(isOnItsWay ? mix(a.pose, b.pose, (year - a.at) / (b.at - a.at)) : a.pose);
  }
  positions[0] = start;
  for (const paused of pauses) {
    const [from, to] = [spreadFrom(tape, paused) - first, paused - first];
    if (to >= positions.length) continue;
    const [a, b] = [positions[from]!, positions[to]!];
    for (let k = from + 1; k < to; k++) positions[k] = mix(a, b, (k - from) / (to - from));
  }
  return positions;
}

/** One for the page: the share buttons read it wherever they are */
export const recorder = new Recorder();
