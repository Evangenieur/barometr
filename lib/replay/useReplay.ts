import { useCallback, useEffect, useRef, useState } from 'react';
import { loadArchive } from '@/lib/history';
import { readNav } from '@/lib/mapMemory';
import { restingBearing } from '@/lib/orientation';
import { currentAngle, openingView } from '@/lib/mapView';
import { addressReplay, dropReplay, holdAddress } from '@/lib/replay/address';
import { showsSame } from '@/lib/replay/edit';
import { poseAt } from '@/lib/replay/path';
import { recorder } from '@/lib/replay/recorder';
import type { NavState } from '@/lib/domains/types';
import type { Bounds } from '@/lib/mapView';
import type { Place } from '@/lib/replay/recorder';
import type { FrameSize, Replay, Stack } from '@/lib/replay/codec';
import type { Pose } from '@/lib/replay/path';
import type { Clock, Timeline, TimelineState } from '@/lib/useTimeline';

/** Leads the map while a replay is on */
export interface Pilot {
  /** Where the map was at this moment, and the room it had on the screen of the recording */
  now: () => { pose: Pose; frame: FrameSize };
  /** The recorded map was laid on its side at some point */
  turns: boolean;
  /** Set at the end: the view of the link */
  landing: { bounds: Bounds; bearing: number } | null;
}

/** What the replay needs of the page, read again at each screen refresh */
interface Live {
  nav: NavState;
  timeline: Timeline | null;
  status: TimelineState['status'];
  /** The map is drawn, the address read */
  isReady: boolean;
}

interface Hands {
  changeNav: (change: (nav: NavState) => NavState) => void;
  /** Before the replay starts */
  onStart: () => void;
  /** Before each change of view */
  onNav: (nav: NavState) => void;
}

/** Should the dial not answer, the replay goes on without it */
const PATIENCE_MS = 1500;
/** The map and the dial: a finger there takes over from the replay */
const HELD = '.maplibregl-canvas-container, [data-year-strip], [role="slider"]';
const LAID_BEARING = 60;
/** Time the map takes to a recorded place it was away from */
const GLIDE_MS = 600;

/**
 * Plays again what a shared link recorded. The year on the dial sets the pace: the map and the panels
 * follow it, and wait with it when a view takes time to load. The visitor takes over as soon as they touch the map, the dial or a button.
 */
export function useReplay(isAllowed: boolean, hands: Hands) {
  const [replay, setReplay] = useState<Replay | null>(() => (isAllowed ? addressReplay() : null));
  /** The view it ends on */
  const [ending, setEnding] = useState(() => (replay ? { nav: readNav(window.location.search), isOfLink: true } : null));
  const [state, setState] = useState<'on' | 'done'>('on');
  const isOn = replay !== null && state === 'on';
  const isOnRef = useRef(isOn);
  isOnRef.current = isOn;
  const live = useRef<Live>({ nav: {} as NavState, timeline: null, status: 'loading', isReady: false });
  const handsRef = useRef(hands);
  handsRef.current = hands;
  /** Year on the dial, with its fraction */
  const at = useRef(replay?.stacks[0]!.year ?? 0);
  /** Where the replay starts: the year asked of the dial, and the first stack still to come */
  const begin = useRef({ next: 1, year: replay?.stacks[0]!.nav.year ?? null });
  /** While the page itself leads the map: where it is, and what the hand on the dial asks for */
  const led = useRef<Place | null>(null);
  const scrubbed = useRef<{ replay: Replay; year: number } | null>(null);
  const leadTimer = useRef<ReturnType<typeof setTimeout>>();
  const [pilot, setPilot] = useState<Pilot | null>(() => (replay ? pilotOf(replay, at) : null));

  // Shown again by the button of the dial, whatever the visitor does in between
  useEffect(() => { if (replay) recorder.adopt(window.location.hash, replay, ending?.nav.year ?? null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const takeOver = useCallback(() => {
    if (isOnRef.current) {
      const { nav, timeline } = live.current;
      recorder.resume(Number.isFinite(at.current) ? at.current : timeline?.frames[timeline.index]?.year ?? 0, timeline?.clock ?? null, nav);
    }
    isOnRef.current = false;
    holdAddress(false);
    dropReplay();
    setReplay(null);
    setPilot(null);
    // Another object, so that the address is written
    handsRef.current.changeNav((nav) => ({ ...nav }));
  }, []);

  /** From this year on, or from the start when null, with all that was recorded. false: there is nothing to show again. */
  const play = useCallback((from: number | null): boolean => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (from !== null && !recorder.goesOn(from)) return false;
    if (!recorder.save()) return false;
    const { stacks, keys } = restful(recorder.saved!);
    const replay = { stacks, keys };
    const next = from === null ? 1 : Math.max(1, stacks.findLastIndex(({ year }) => year <= from) + 1);
    const start = stacks[next - 1]!;
    begin.current = { next, year: from ?? start.nav.year };
    clearTimeout(leadTimer.current);
    setReplay(replay);
    setEnding({ nav: { ...stacks[stacks.length - 1]!.nav, year: null }, isOfLink: false });
    at.current = from ?? start.year;
    holdAddress(true);
    handsRef.current.onStart();
    handsRef.current.changeNav((now) => ({ ...start.nav, year: from === null ? start.nav.year : now.year }));
    setPilot(pilotOf(replay, at));
    setState('on');
    return true;
  }, []);

  /** The map goes to where `target` says and follows it, until `leave` */
  const lead = useCallback((target: () => Place, turns: boolean) => {
    clearTimeout(leadTimer.current);
    const from = led.current ?? recorder.place;
    if (!from) return;
    const since = performance.now();
    const isBrief = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setPilot({
      now: () => {
        const t = isBrief ? 1 : Math.min(1, (performance.now() - since) / GLIDE_MS);
        const share = t * t * (3 - 2 * t);
        const mix = (a: number, b: number) => a + (b - a) * share;
        const { pose, frame } = target();
        led.current = {
          pose: { x: mix(from.pose.x, pose.x), y: mix(from.pose.y, pose.y), zoom: mix(from.pose.zoom, pose.zoom), bearing: mix(from.pose.bearing, pose.bearing) },
          frame: { width: mix(from.frame.width, frame.width), height: mix(from.frame.height, frame.height) },
        };
        return led.current;
      },
      turns,
      landing: null,
    });
  }, []);
  const leave = useCallback(() => {
    clearTimeout(leadTimer.current);
    if (isOnRef.current) return;
    led.current = null;
    scrubbed.current = null;
    setPilot(null);
  }, []);
  /** A little later, for the map to arrive and the panels to settle */
  const leaveSoon = useCallback(() => {
    clearTimeout(leadTimer.current);
    leadTimer.current = setTimeout(leave, GLIDE_MS + 500);
  }, [leave]);
  useEffect(() => () => clearTimeout(leadTimer.current), []);

  /** The selection recorded for that moment. Another map waits for the dial to stop: it would take the dial away. */
  const showStack = useCallback(({ nav: next }: Stack, year: number, isStill: boolean) => {
    const { nav } = live.current;
    if (showsSame(next, nav)) return;
    const isOther = next.domainId !== nav.domainId || next.indicatorId !== nav.indicatorId;
    if (isOther && !isStill) return;
    handsRef.current.onNav(next);
    // Without a year, another map would play from its first
    handsRef.current.changeNav((now) => ({ ...next, year: isOther ? year : now.year }));
  }, []);

  /** The dial is turned by hand: the map and the panels show what was recorded for each year, and nothing is recorded */
  const scrub = useCallback((year: number, isStill: boolean) => {
    const { timeline } = live.current;
    if (isOnRef.current || !timeline) return;
    if (!scrubbed.current) {
      recorder.hold(timeline.frames[timeline.index]!.year);
      if (!recorder.saved) return;
      const shown = { replay: restful(recorder.saved), year };
      scrubbed.current = shown;
      lead(() => placeAt(shown.replay, shown.year), turnsOf(shown.replay));
    }
    const shown = scrubbed.current;
    clearTimeout(leadTimer.current);
    // At the end of the dial, also what was done once there
    shown.year = year >= timeline.frames[timeline.frames.length - 1]!.year ? Infinity : year;
    showStack(stackAt(shown.replay, shown.year), Math.round(year), isStill);
    if (!isStill) return;
    if (shown.year === Infinity) recorder.save();
    else if (recorder.isOn) recorder.resume(year, null, null);
    leaveSoon();
  }, [lead, leaveSoon, showStack]);

  // A finger on the map takes it back at once
  const isLed = pilot !== null && !isOn;
  useEffect(() => {
    if (!isLed) return;
    const onPress = (e: Event) => { if (e.target instanceof Element && e.target.closest('.maplibregl-canvas-container')) leave(); };
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('wheel', onPress, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('wheel', onPress, true);
    };
  }, [isLed, leave]);

  /** Takes out of the recording what is selected on the dial, or puts it back; the page then shows how it ends */
  const amend = useCallback((what: 'erase' | 'undo') => {
    const { timeline } = live.current;
    const isPaused = recorder.isOn;
    const left = what === 'erase' ? recorder.erase() : recorder.undo();
    if (!left || !timeline) return;
    const replay = restful(left);
    const { end } = recorder;
    const last = timeline.frames.length - 1;
    const index = isPaused ? timeline.index : end === null ? last : Math.max(0, timeline.frames.findLastIndex((f) => f.year <= end));
    if (index !== timeline.index) timeline.seek(index);
    const { year } = timeline.frames[index]!;
    const moment = index === last ? Infinity : year;
    scrubbed.current = null;
    showStack(stackAt(replay, moment), year, true);
    const place = placeAt(replay, moment);
    lead(() => place, turnsOf(replay));
    leaveSoon();
  }, [lead, leaveSoon, showStack]);

  useEffect(() => {
    if (!replay || !ending || state !== 'on') return;
    const { stacks } = replay;
    const { nav: final, isOfLink } = ending;
    const start = stacks[begin.current.next - 1]!;
    const viewOf = (nav: NavState) => `${nav.domainId ?? ''}/${nav.indicatorId ?? ''}`;

    let isDetailReady = !stacks.some(({ nav }) => nav.countryCode);
    if (!isDetailReady) {
      const show = () => { isDetailReady = true; };
      loadArchive().then(show, show);
    }

    let { next } = begin.current;
    let view = viewOf(start.nav);
    /** view: another map loads. dial: it goes to its year. clock: the years are about to pass. */
    let step: 'view' | 'dial' | 'clock' | 'playing' | 'over' = 'view';
    const isPaused = (timeline: Timeline | null) => !!timeline && !timeline.isPlaying && !timeline.isLatest;
    let since = 0;
    let index = 0;
    let clockBefore: Clock | null = null;
    const change = (nav: NavState) => {
      handsRef.current.onNav(nav);
      // A year asked for stops the dial: only another map needs one
      handsRef.current.changeNav((now) => (nav !== final && viewOf(now) === viewOf(nav) ? { ...nav, year: now.year } : nav));
    };

    let frame = 0;
    const run = () => {
      frame = requestAnimationFrame(run);
      const now = performance.now();
      const { isReady, nav, timeline, status } = live.current;
      const isLate = now - since > PATIENCE_MS;

      if (step === 'view') {
        if (!isReady || !isDetailReady || viewOf(nav) !== view || status === 'loading') return;
        if (!timeline) { step = 'over'; return; }
        const year = next === begin.current.next ? begin.current.year : at.current;
        index = year === null ? 0 : Math.max(0, timeline.frames.findLastIndex((f) => f.year <= year));
        timeline.seek(index);
        step = 'dial';
        since = now;
        return;
      }
      if (step === 'dial') {
        if (!timeline) { step = 'over'; return; }
        // The years start from where the dial stands: it must have got there
        if (!isLate && (timeline.isPlaying || timeline.clock || timeline.index !== index)) return;
        // Played from the last year, the dial would start again from the first
        if (timeline.isLatest) { step = 'over'; return; }
        clockBefore = timeline.clock;
        timeline.toggle();
        step = 'clock';
        since = now;
        return;
      }
      if (step === 'clock') {
        if (timeline?.clock && timeline.clock !== clockBefore) step = 'playing';
        else if (isLate) step = 'over';
        else return;
      }

      const { clock } = timeline ?? { clock: null };
      if (step === 'playing' && clock) {
        at.current = Math.max(at.current, clock.from + Math.max(0, now - clock.startedAt) / clock.yearMs);
        // The link ends on a year of the past
        if (final.year !== null && at.current >= final.year) {
          at.current = final.year;
          step = 'over';
        }
      } else if (step === 'playing' && !timeline?.isPlaying && !isPaused(timeline)) {
        step = 'over';
      }
      if (step === 'over' && final.year === null) at.current = Infinity;

      let stack: Stack | undefined;
      while ((stack = stacks[next]) && stack.year <= at.current) {
        next++;
        change(stack.nav);
        if (viewOf(stack.nav) === view || step === 'over') continue;
        view = viewOf(stack.nav);
        at.current = stack.year;
        step = 'view';
        return;
      }

      if (step !== 'over') return;
      // Of the link: most often where the map already is
      const bounds = isOfLink ? openingView() : null;
      setPilot((current) => {
        if (current && bounds) current.landing = { bounds, bearing: currentAngle() };
        return null;
      });
      setState('done');
      holdAddress(false);
      if (final.year !== null && timeline) timeline.seek(Math.max(0, timeline.frames.findLastIndex((f) => f.year <= final.year!)));
      // The latest year of another map: without one, it would play from its first
      change(final.year === null && viewOf(final) !== view ? { ...final, year: new Date().getFullYear() } : final);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [replay, ending, state]);

  // The visitor takes over. Once over, the replay can be asked for again until they do.
  useEffect(() => {
    if (!replay) return;
    const touches = (e: Event, selector: string) => e.target instanceof Element && e.target.closest(selector) !== null;
    const onPress = (e: Event) => { if (touches(e, HELD)) takeOver(); };
    const onClick = (e: Event) => {
      if (touches(e, '[data-keeps-replay]')) return;
      // Pauses the replay and goes on with it; once over, shows it again
      if (touches(e, '[data-play]') && (state === 'on' || live.current.timeline?.isLatest)) return;
      takeOver();
    };
    const onKey = (e: KeyboardEvent) => {
      if (/^(Arrow|Page|Home|End|Escape|[-+=]$)/.test(e.key)) takeOver();
    };
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('wheel', onPress, { capture: true, passive: true });
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('popstate', takeOver);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('wheel', onPress, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('popstate', takeOver);
    };
  }, [replay, state, takeOver]);

  // The same address with another replay, pasted over this one: the browser does not load the page again
  useEffect(() => {
    const open = () => { if (addressReplay()) window.location.reload(); };
    window.addEventListener('hashchange', open);
    return () => {
      window.removeEventListener('hashchange', open);
      holdAddress(false);
    };
  }, []);

  return { replay, isOn, pilot, isLed, live, play, amend, scrub, leave };
}

const stackAt = ({ stacks }: Replay, year: number): Stack => stacks.findLast((stack) => stack.year <= year) ?? stacks[0]!;
const placeAt = (replay: Replay, year: number): Place => ({ pose: poseAt(replay.keys, year), frame: stackAt(replay, year).frame });
const turnsOf = ({ keys }: Replay): boolean => keys.some(({ bearing }) => Math.abs(bearing) >= LAID_BEARING);

/** The map ends straight when it was nearly so, as when a hand lets go of it */
function restful({ stacks, keys }: Replay): Replay {
  const last = keys[keys.length - 1]!;
  return { stacks, keys: [...keys.slice(0, -1), { ...last, bearing: restingBearing(last.bearing, true) }] };
}

function pilotOf(replay: Replay, at: { current: number }): Pilot {
  return { now: () => placeAt(replay, at.current), turns: turnsOf(replay), landing: null };
}
