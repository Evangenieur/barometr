/**
 * Remembers what the visitor does while the years play, so that a shared link can show it again.
 * Everything is kept by year of the dial, not by time: what is done while the dial is paused belongs
 * to the year it stands on, and the replay goes through it without a stop.
 */
import { encodeReplay } from '@/lib/replay/codec';
import type { NavState } from '@/lib/domains/types';
import type { Clock } from '@/lib/useTimeline';
import type { FrameSize, Stack } from '@/lib/replay/codec';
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

/** Where something was recorded, on the dial of the years: a move of the map lasts, a choice does not */
export interface Trace { from: number; to: number }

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

export class Recorder {
  private tape: Tape | null = null;
  private state: 'idle' | 'playing' | 'paused' | 'ending' = 'idle';
  /** The last recording worth sharing: playing the years again without a gesture does not erase it */
  private kept: Tape | null = null;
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

  /** `isFromStart`: from the first year of the dial */
  play(clock: Clock, isFromStart: boolean, nav: NavState): void {
    const { from } = clock;
    if (isFromStart || !this.isOn || !this.tape || from < this.tape.first) {
      if (!this.pose || !this.frame) return;
      if (this.tape?.hasGesture) this.kept = this.tape;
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
    const at = this.yearAt(performance.now());
    this.tape.traces.push({ from: at, to: at });
    this.tell();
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
    // Turned back by hand: the link stops on that year
    const end = tape === this.tape && this.state === 'paused' ? this.year : Infinity;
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
