/**
 * Remembers what the visitor does while the years play, so that a shared link can show it again.
 * It starts with the first year, goes on while the dial is paused, and ends with the last year.
 */
import { encodeReplay, navAfter } from '@/lib/replay/codec';
import { TICK_MS } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Clock } from '@/lib/useTimeline';
import type { FrameSize, Recorded, ReplayAction, ReplayEvent } from '@/lib/replay/codec';
import type { Pose } from '@/lib/replay/path';

/** While the dial is paused, nobody wants to watch the visitor think */
const LONGEST_REST_MS = 1500;
const MAX_MS = 90_000;
/** A gesture started before the last year is followed to its end, this long at most */
const LAST_GESTURE_MS = 2500;
/** Without a move for that long, the map is at rest */
const STILL_MS = 150;

/** Where something was recorded, on the dial of the years: a move of the map lasts, a choice does not */
export interface Trace { from: number; to: number }

interface Tape {
  traces: Trace[];
  start: NavState;
  frame: FrameSize;
  events: ReplayEvent[];
  /** Position from this moment on, in ms */
  poses: Array<{ at: number; pose: Pose }>;
  /** The view once every event is applied */
  nav: NavState;
  hasGesture: boolean;
}

export class Recorder {
  private tape: Tape | null = null;
  private state: 'idle' | 'playing' | 'paused' | 'ending' = 'idle';
  /** The last recording worth sharing: playing the years again without a gesture does not erase it */
  private kept: Tape | null = null;
  private lastNow = 0;
  private lastAt = 0;
  private pose: Pose | null = null;
  private frame: FrameSize | null = null;
  /** The dial: its clock while it turns, its year otherwise */
  private clock: Clock | null = null;
  private year = 0;
  private isByHand = false;

  private listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private tell(): void { this.listeners.forEach((listener) => listener()); }

  /** Something was recorded, and what comes next will be too */
  isRecording = (): boolean => this.isOn && !!this.tape?.hasGesture;
  /** Of what a shared link would show again */
  get traces(): Trace[] { return (this.tape?.hasGesture ? this.tape : this.kept)?.traces ?? []; }

  /** The recording is on: a change of view with the same year belongs to it */
  get isOn(): boolean { return this.state === 'playing' || this.state === 'paused'; }

  /** `isFromStart`: from the first year of the dial */
  play(clock: Clock, isFromStart: boolean, nav: NavState): void {
    const { setAt: now, from: year } = clock;
    if (isFromStart || !this.isOn || !this.tape) {
      if (!this.pose || !this.frame) return;
      if (this.tape?.hasGesture) this.kept = this.tape;
      const start = { ...nav, year: isFromStart ? null : year };
      this.tape = { start, frame: this.frame, events: [], poses: [{ at: 0, pose: this.pose }], nav: start, hasGesture: false, traces: [] };
      this.lastAt = 0;
      this.lastNow = now;
    }
    this.add({ kind: 'play' }, now);
    this.state = 'playing';
    this.clock = clock;
    this.tell();
  }

  /** The dial stopped, or was turned by hand */
  stop(now: number, year: number, isEnd: boolean): void {
    this.clock = null;
    this.year = year;
    if (!this.isOn) return;
    if (isEnd) {
      this.state = now - this.movedAt < STILL_MS ? 'ending' : 'idle';
      this.endsAt = now + LAST_GESTURE_MS;
      this.tell();
      return;
    }
    this.add({ kind: 'year', year }, now);
    this.state = 'paused';
  }
  private endsAt = 0;
  private movedAt = -Infinity;

  /** Brings the recording to this view, one action at a time */
  follow(now: number, nav: NavState): void {
    const { tape } = this;
    if (!tape || !this.isOn) return;
    const act = (action: ReplayAction) => {
      this.add(action, now);
      tape.nav = navAfter(tape.nav, action);
      tape.hasGesture = true;
      const year = this.yearAt(now);
      tape.traces.push({ from: year, to: year });
      this.tell();
    };
    if (nav.countryCode !== tape.nav.countryCode) act({ kind: 'country', code: nav.countryCode });
    if ((nav.domainId !== tape.nav.domainId || nav.indicatorId !== tape.nav.indicatorId) && nav.year !== null) {
      act({ kind: 'view', domainId: nav.domainId, indicatorId: nav.indicatorId, year: nav.year });
      // The other map opens on that year, and waits
      this.clock = null;
      this.year = nav.year;
      this.state = 'paused';
    }
    if (nav.showsValues !== tape.nav.showsValues) act({ kind: 'values', shows: nav.showsValues });
    const changed = [...tape.nav.marks, ...nav.marks].filter((id) => tape.nav.marks.includes(id) !== nav.marks.includes(id));
    changed.forEach((id) => act({ kind: 'mark', id }));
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
    const resized = !this.frame || Math.abs(frame.width - this.frame.width) > 4 || Math.abs(frame.height - this.frame.height) > 4;
    if (this.state === 'ending' && now > this.endsAt) this.state = 'idle';
    if (!this.tape || this.state === 'idle') { this.frame = frame; return; }
    this.tape.poses.push({ at: this.stamp(now), pose: this.pose });
    const trace = this.tape.traces[this.tape.traces.length - 1];
    if (this.isByHand && trace) trace.to = Math.max(trace.to, this.yearAt(now));
    // Sliding to its new size: the last one counts
    if (resized) {
      this.frame = frame;
      const last = this.tape.events[this.tape.events.length - 1];
      if (last?.kind === 'frame' && this.lastAt / TICK_MS - last.tick < 15) Object.assign(last, frame);
      else this.add({ kind: 'frame', ...frame }, now);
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
    const year = this.yearAt(performance.now());
    this.tape.traces.push({ from: year, to: year });
    this.tell();
  }

  private yearAt(now: number): number {
    return this.clock ? this.clock.from + Math.max(0, now - this.clock.startedAt) / this.clock.yearMs : this.year;
  }

  /** Another view, or another year chosen once the years have played: the link opens there */
  forget(): void {
    this.tape = this.kept = null;
    this.state = 'idle';
    this.isByHand = false;
    this.clock = null;
    this.tell();
  }

  /** What to add to the address after the # sign, null when there is nothing to show again */
  hash(): string | null {
    if (this.tape?.hasGesture) this.kept = this.tape;
    const tape = this.kept;
    if (!tape) return null;
    const length = Math.ceil(tape.poses[tape.poses.length - 1]!.at / TICK_MS);
    const recorded: Recorded = { start: tape.start, frame: tape.frame, events: tape.events, positions: everyTick(tape.poses, length) };
    return encodeReplay(recorded);
  }

  private stamp(now: number): number {
    const passed = Math.max(0, now - this.lastNow);
    this.lastAt += this.state === 'paused' ? Math.min(passed, LONGEST_REST_MS) : passed;
    this.lastNow = Math.max(now, this.lastNow);
    if (this.lastAt > MAX_MS && this.state !== 'idle') {
      this.state = 'idle';
      this.tell();
    }
    return this.lastAt;
  }

  private add(action: ReplayAction, now: number): void {
    const at = this.stamp(now);
    this.tape!.events.push({ tick: Math.round(at / TICK_MS), ...action });
  }
}

/** The map stays put between two moves, unless they follow each other closely; a slow phone draws few of them */
const SAME_GESTURE_MS = 250;

function everyTick(poses: Tape['poses'], length: number): Pose[] {
  const positions: Pose[] = [];
  let i = 0;
  for (let tick = 0; tick <= length; tick++) {
    const at = tick * TICK_MS;
    while (i + 1 < poses.length && poses[i + 1]!.at <= at) i++;
    const [a, b] = [poses[i]!, poses[i + 1]];
    if (!b || b.at - a.at > SAME_GESTURE_MS || at <= a.at) { positions.push(a.pose); continue; }
    const t = (at - a.at) / (b.at - a.at);
    const mix = (from: number, to: number) => from + (to - from) * t;
    positions.push({ x: mix(a.pose.x, b.pose.x), y: mix(a.pose.y, b.pose.y), zoom: mix(a.pose.zoom, b.pose.zoom), bearing: mix(a.pose.bearing, b.pose.bearing) });
  }
  return positions;
}

/** One for the page: the share buttons read it wherever they are */
export const recorder = new Recorder();
