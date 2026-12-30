/**
 * Remembers what the visitor does while the years play, so that a shared link can show it again.
 * Everything is kept by year of the dial, not by time: what is done while the dial is paused belongs
 * to the year it stands on, and the replay goes through it without a stop.
 */
import { decodeReplay, encodeReplay } from '@/lib/replay/codec';
import { showsSame, tracesOf, without } from '@/lib/replay/edit';
import { poseAt } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Clock } from '@/lib/useTimeline';
import type { FrameSize, Replay, Stack } from '@/lib/replay/codec';
import type { Trace } from '@/lib/replay/edit';
import type { Pose } from '@/lib/replay/path';

/** A gesture started before the last year is followed to its end, this long at most */
const LAST_GESTURE_MS = 2500;
/** Without a move for that long, the map is at rest */
const STILL_MS = 150;
/** Between two moves closer than that, the map was on its way; a slow phone draws few of them */
const SAME_GESTURE_MS = 250;
/** A panel that opens after a choice belongs with it */
const PANEL_MS = 900;
/** What the map did during a pause is spread over the years before, to last at least this long */
const PAUSED_MOVE_MS = 700;


interface Tape {
  /** By year; the last word of each year */
  stacks: Map<number, Stack>;
  /** Position from this moment of the dial on */
  poses: Array<{ at: number; now: number; pose: Pose }>;
  /** Years the dial was paused on while the map moved */
  pauses: Set<number>;
  first: number;
  traces: Trace[];
  hasGesture: boolean;
  yearMs: number;
}

/** A recording that is over, or that came with a link */
interface Kept {
  /** As written in the address */
  hash: string;
  replay: Replay;
  traces: Trace[];
  /** Year it stops on, null for the last one */
  end: number | null;
}

/** What the page must show once a recording was changed; null: as it is */
export interface Shown { nav: NavState | null; place: Place | null }
interface Place { pose: Pose; frame: FrameSize }

export class Recorder {
  private tape: Tape | null = null;
  private state: 'idle' | 'playing' | 'paused' | 'ending' = 'idle';
  /** The last recording worth sharing: playing the years again without a gesture does not erase it */
  private kept: Kept | null = null;
  private pose: Pose | null = null;
  private frame: FrameSize | null = null;
  /** The dial: its clock while it turns, its year otherwise */
  private clock: Clock | null = null;
  private year = 0;
  private isByHand = false;
  private movedAt = -Infinity;
  private endsAt = 0;
  private chosen = { now: -Infinity, year: 0 };

  private listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private tell(): void { this.listeners.forEach((listener) => listener()); }

  /** The recording is on: a change of view with the same year belongs to it */
  get isOn(): boolean { return this.state === 'playing' || this.state === 'paused'; }
  /** Something was recorded, and what comes next will be too */
  isRecording = (): boolean => this.isOn && !!this.tape?.hasGesture;
  /** Of what a shared link would show again */
  get traces(): Trace[] { return (this.tape?.hasGesture ? this.tape : this.kept)?.traces ?? []; }

  /** `isFromStart`: from the first year of the dial. From a later one, what was recorded before it still counts. */
  play(clock: Clock, isFromStart: boolean, nav: NavState): void {
    const { from } = clock;
    this.undoing = this.picked = null;
    const isAfresh = isFromStart || !this.isOn || !this.tape || from < this.tape.first;
    if (isAfresh) this.save();
    if (isAfresh && !isFromStart && this.kept && from > this.kept.replay.stacks[0]!.year) {
      this.resume(from, clock, nav);
      return;
    }
    if (isAfresh || !this.tape) {
      if (!this.pose || !this.frame) return;
      this.tape = {
        stacks: new Map([[from, { year: from, nav: { ...nav, year: isFromStart ? null : from }, frame: this.frame }]]),
        poses: [{ at: from, now: clock.setAt, pose: this.pose }],
        pauses: new Set(), first: from, traces: [], hasGesture: false, yearMs: clock.yearMs,
      };
    } else {
      this.rewind(from, nav);
    }
    this.tape.yearMs = clock.yearMs;
    this.clock = clock;
    this.state = 'playing';
    this.tell();
  }

  /** Ends the recording, to show it again. false: there is none. */
  save(): boolean {
    if (this.tape?.hasGesture) {
      const hash = this.written(this.tape, Infinity);
      const replay = decodeReplay(hash);
      if (replay) this.kept = { hash, replay, traces: tracesOf(replay), end: null };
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

  /** The recording of a link: it can be shown and shared again like the visitor's own. `end`: the year it stops on, if not the last. */
  adopt(hash: string, replay: Replay, end: number | null): void {
    this.kept = { hash: hash.replace(/^#/, ''), replay, traces: tracesOf(replay), end };
    this.tell();
  }

  /**
   * The visitor goes on by themselves from this moment of the recording. Until their first gesture it
   * stays whole; from then on, what they do replaces what came after.
   */
  resume(at: number, clock: Clock | null, nav: NavState | null): void {
    if (!this.kept) return;
    const { replay: { stacks, keys }, traces } = this.kept;
    const first = stacks[0]!.year;
    const seen = stacks.filter((stack, i) => i === 0 || stack.year <= at);
    const poses: Tape['poses'] = [];
    for (let year = first; year <= Math.max(first, at); year++) poses.push({ at: year, now: -Infinity, pose: poseAt(keys, year) });
    this.pose = poseAt(keys, at);
    this.frame ??= seen[seen.length - 1]!.frame;
    this.tape = {
      stacks: new Map(seen.map((stack) => [stack.year, stack])), poses, pauses: new Set(), first, hasGesture: false,
      traces: traces.filter(({ from }) => from <= at).map(({ from, to }) => ({ from, to: Math.min(to, at) })),
      yearMs: clock?.yearMs ?? 120,
    };
    this.clock = clock;
    this.year = Math.round(at);
    this.state = clock ? 'playing' : 'paused';
    if (nav) this.follow(performance.now(), nav);
    this.tell();
  }

  // ─── Taking something out ──────────────────────────────────────────────────

  private picked: Trace | null = null;
  private undoing: { kept: Kept; shown: Shown } | null = null;
  selected = (): Trace | null => this.picked;
  canUndo = (): boolean => this.undoing !== null;
  /** Null for the last year */
  get end(): number | null { return this.kept?.end ?? null; }

  /** While nothing plays: the traces are then those of the recording as the link holds it */
  settle(): void {
    if (this.state === 'playing' || !this.tape) return;
    const pausedOn = this.state === 'paused' ? this.year : null;
    this.save();
    if (pausedOn !== null) this.resume(pausedOn, null, null);
  }
  select(trace: Trace | null): void {
    this.picked = trace;
    if (trace) this.undoing = null;
    this.tell();
  }

  /** Takes out what is selected. `nav`: the view on the screen. */
  erase(nav: NavState): Shown | null {
    const { picked, kept, pose, frame } = this;
    if (!picked || !kept || this.state === 'playing') return null;
    const { stacks, keys } = kept.replay;
    const replay = without(kept.replay, picked);
    const [was, is] = [stacks[stacks.length - 1]!, replay.stacks[replay.stacks.length - 1]!];
    const [stood, stands] = [keys[keys.length - 1]!, replay.keys[replay.keys.length - 1]!];
    const isPlaceOther = stands.x !== stood.x || stands.y !== stood.y || stands.zoom !== stood.zoom || stands.bearing !== stood.bearing;
    const shown: Shown = {
      nav: !showsSame(was.nav, is.nav) && showsSame(was.nav, nav) ? is.nav : null,
      place: isPlaceOther ? { pose: stands, frame: is.frame } : null,
    };
    this.undoing = { kept, shown: { nav: shown.nav && nav, place: shown.place && pose && frame && { pose, frame } } };
    const years = Math.ceil(stands.year) - replay.stacks[0]!.year;
    const hash = encodeReplay({ stacks: replay.stacks, positions: Array.from({ length: years + 1 }, (_, i) => poseAt(replay.keys, replay.stacks[0]!.year + i)) });
    const read = decodeReplay(hash);
    const traces = read ? tracesOf(read) : [];
    this.swap(read && traces.length > 0 ? { hash, replay: read, traces, end: kept.end } : null);
    return shown;
  }
  undo(): Shown | null {
    if (!this.undoing || this.state === 'playing') return null;
    const { kept, shown } = this.undoing;
    this.undoing = null;
    this.swap(kept);
    return shown;
  }
  private swap(kept: Kept | null): void {
    const pausedOn = this.state === 'paused' ? this.year : null;
    this.picked = null;
    this.tape = null;
    this.state = 'idle';
    this.kept = kept;
    if (pausedOn !== null) this.resume(pausedOn, null, null);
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
    tape.traces = tape.traces.filter(({ from }) => from <= to).map(({ from, to: end }) => ({ from, to: Math.min(end, to) }));
    this.put(to, { nav, frame: this.frame });
  }

  /** The dial stopped, or was turned by hand */
  stop(now: number, year: number, isEnd: boolean): void {
    this.clock = null;
    this.year = year;
    if (!this.isOn) return;
    this.state = !isEnd ? 'paused' : now - this.movedAt < STILL_MS ? 'ending' : 'idle';
    this.endsAt = now + LAST_GESTURE_MS;
    this.tell();
  }

  /** The view as it is now; the first call after a change counts */
  follow(now: number, nav: NavState): void {
    const { tape } = this;
    if (!tape || !this.isOn || !this.frame) return;
    const before = this.lastStack(tape).nav;
    const isOther = nav.domainId !== before.domainId || nav.indicatorId !== before.indicatorId;
    if (!isOther && nav.countryCode === before.countryCode && nav.showsValues === before.showsValues && nav.marks.join() === before.marks.join()) return;
    if (isOther && nav.year !== null) {
      // The other map opens on that year, and waits
      this.clock = null;
      this.year = nav.year;
      this.state = 'paused';
    }
    const at = this.yearAt(now);
    const year = Math.max(Math.round(at), this.lastStack(tape).year);
    this.chosen = { now, year };
    this.put(year, { nav, frame: this.frame });
    tape.hasGesture = true;
    this.undoing = this.picked = null;
    tape.traces.push({ from: at, to: at });
    this.tell();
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
    if (this.state === 'ending' && now > this.endsAt) this.state = 'idle';
    const { tape } = this;
    if (!tape || this.state === 'idle') return;
    const at = this.yearAt(now);
    // The dial was turned back meanwhile
    if (tape.poses[tape.poses.length - 1]!.at > at) tape.poses = tape.poses.filter((p) => p.at <= at);
    tape.poses.push({ at, now, pose: this.pose });
    if (!this.clock) tape.pauses.add(this.year);
    const trace = tape.traces[tape.traces.length - 1];
    if (this.isByHand && trace) trace.to = Math.max(trace.to, at);
    const last = this.lastStack(tape);
    if (Math.abs(frame.width - last.frame.width) > 4 || Math.abs(frame.height - last.frame.height) > 4) {
      const year = now - this.chosen.now < PANEL_MS ? this.chosen.year : Math.round(at);
      this.put(Math.max(year, last.year), { nav: last.nav, frame });
    }
  }
  /** The map has come to rest */
  rest(): void {
    this.isByHand = false;
    if (this.state === 'ending') this.state = 'idle';
  }

  /** The visitor's own hand on the map */
  touch(): void {
    if (!this.tape || this.state === 'idle' || this.isByHand) return;
    this.isByHand = true;
    this.tape.hasGesture = true;
    this.undoing = this.picked = null;
    const at = this.yearAt(performance.now());
    this.tape.traces.push({ from: at, to: at });
    this.tell();
  }

  /** Another map from the menu: a new story */
  forget(): void {
    this.tape = this.kept = this.undoing = this.picked = null;
    this.state = 'idle';
    this.isByHand = false;
    this.clock = null;
    this.tell();
  }

  /** What to add to the address after the # sign, null when there is nothing to show again */
  hash(): string | null {
    if (!this.tape?.hasGesture) return this.kept?.hash ?? null;
    // Turned back by hand: the link stops on that year
    return this.written(this.tape, this.state === 'paused' ? this.year : Infinity);
  }

  private written(tape: Tape, end: number): string {
    const stacks = [...tape.stacks.values()].sort((a, b) => a.year - b.year).filter(({ year }) => year <= Math.max(end, tape.first));
    return encodeReplay({ stacks, positions: eachYear(tape, end) });
  }

  private yearAt(now: number): number {
    return this.clock ? this.clock.from + Math.max(0, now - this.clock.startedAt) / this.clock.yearMs : this.year;
  }
  private lastStack = (tape: Tape): Stack => tape.stacks.get(Math.max(...tape.stacks.keys()))!;

  private put(year: number, { nav, frame }: Omit<Stack, 'year'>): void {
    const { tape } = this;
    if (!tape) return;
    const isStart = year === tape.first;
    tape.stacks.set(year, { year, frame, nav: { ...nav, year: isStart ? tape.stacks.get(year)?.nav.year ?? null : year } });
  }
}

function eachYear({ poses, pauses, first, yearMs }: Tape, end: number): Pose[] {
  const last = Math.max(first, Math.min(end, Math.ceil(poses[poses.length - 1]!.at)));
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
  for (const paused of pauses) {
    const to = paused - first;
    const from = Math.max(0, to - Math.ceil(PAUSED_MOVE_MS / yearMs));
    if (to >= positions.length) continue;
    const [a, b] = [positions[from]!, positions[to]!];
    for (let k = from + 1; k < to; k++) positions[k] = mix(a, b, (k - from) / (to - from));
  }
  return positions;
}

/** One for the page: the share buttons read it wherever they are */
export const recorder = new Recorder();
