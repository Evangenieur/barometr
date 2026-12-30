import { useCallback, useEffect, useRef, useState } from 'react';
import { loadArchive } from '@/lib/history';
import { readNav } from '@/lib/mapMemory';
import { restingBearing } from '@/lib/orientation';
import { currentAngle, openingView } from '@/lib/mapView';
import { addressReplay, dropReplay, holdAddress } from '@/lib/replay/address';
import { poseAt } from '@/lib/replay/path';
import { recorder } from '@/lib/replay/recorder';
import type { NavState } from '@/lib/domains/types';
import type { Bounds } from '@/lib/mapView';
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
/** Time the map takes to its new place once a move was erased */
const GLIDE_MS = 600;

/**
 * Plays again what a shared link recorded. The year on the dial sets the pace: the map and the panels
 * follow it, and wait with it when a view takes time to load. The visitor takes over as soon as they touch the map, the dial or a button.
 */
export function useReplay(isAllowed: boolean, hands: Hands) {
  const [replay, setReplay] = useState<Replay | null>(() => (isAllowed ? addressReplay() : null));
  /** The view it ends on */
  const [final, setFinal] = useState(() => (replay ? readNav(window.location.search) : null));
  const [state, setState] = useState<'on' | 'done'>('on');
  const isOn = replay !== null && state === 'on';
  const isOnRef = useRef(isOn);
  isOnRef.current = isOn;
  const live = useRef<Live>({ nav: {} as NavState, timeline: null, status: 'loading', isReady: false });
  const handsRef = useRef(hands);
  handsRef.current = hands;
  /** Year on the dial, with its fraction */
  const at = useRef(replay?.stacks[0]!.year ?? 0);
  const [pilot, setPilot] = useState<Pilot | null>(() => (replay ? pilotOf(replay, at) : null));

  // Shown again by the button of the dial, whatever the visitor does in between
  useEffect(() => { if (replay) recorder.adopt(window.location.hash, replay, final?.year ?? null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const takeOver = useCallback(() => {
    if (isOnRef.current) {
      const { nav, timeline } = live.current;
      recorder.resume(Number.isFinite(at.current) ? at.current : timeline?.frames[timeline.index]?.year ?? 0, timeline?.clock ?? null, nav);
    }
    holdAddress(false);
    dropReplay();
    setReplay(null);
    setPilot(null);
    // Another object, so that the address is written
    handsRef.current.changeNav((nav) => ({ ...nav }));
  }, []);

  /** From the start, with all that was recorded. false: nothing was. */
  const play = useCallback((): boolean => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !recorder.save()) return false;
    const replay = recorder.saved!;
    const start = replay.stacks[0]!;
    setReplay(replay);
    setFinal({ ...live.current.nav, year: null });
    at.current = start.year;
    holdAddress(true);
    handsRef.current.onStart();
    handsRef.current.changeNav(() => start.nav);
    setPilot(pilotOf(replay, at));
    setState('on');
    return true;
  }, []);

  /** Takes out of the recording what is selected on the dial, or puts it back; the page then shows how it ends */
  const amend = useCallback((what: 'erase' | 'undo') => {
    const { nav, timeline } = live.current;
    const isPaused = recorder.isOn;
    const shown = what === 'erase' ? recorder.erase(nav) : recorder.undo();
    if (!shown || !timeline) return;
    const { end } = recorder;
    const last = timeline.frames.length - 1;
    const index = isPaused ? timeline.index : end === null ? last : Math.max(0, timeline.frames.findLastIndex((f) => f.year <= end));
    if (index !== timeline.index) timeline.seek(index);
    if (shown.nav) {
      const next = shown.nav;
      const isOther = next.domainId !== nav.domainId || next.indicatorId !== nav.indicatorId;
      handsRef.current.onNav(next);
      // Without a year, another map would play from its first
      handsRef.current.changeNav((now) => ({ ...next, year: isOther ? timeline.frames[index]!.year : now.year }));
    }
    const from = recorder.place;
    const to = shown.place && { ...shown.place, pose: { ...shown.place.pose, bearing: restingBearing(shown.place.pose.bearing, true) } };
    if (!from || !to) return;
    const since = performance.now();
    const isBrief = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mix = (a: number, b: number) => {
      const t = isBrief ? 1 : Math.min(1, (performance.now() - since) / GLIDE_MS);
      return a + (b - a) * t * t * (3 - 2 * t);
    };
    const glide: Pilot = {
      now: () => ({
        pose: { x: mix(from.pose.x, to.pose.x), y: mix(from.pose.y, to.pose.y), zoom: mix(from.pose.zoom, to.pose.zoom), bearing: mix(from.pose.bearing, to.pose.bearing) },
        frame: to.frame === from.frame ? from.frame : { width: mix(from.frame.width, to.frame.width), height: mix(from.frame.height, to.frame.height) },
      }),
      turns: Math.abs(to.pose.bearing) >= LAID_BEARING || Math.abs(from.pose.bearing) >= LAID_BEARING,
      landing: null,
    };
    setPilot(glide);
    // A little longer, for the panels to settle
    setTimeout(() => setPilot((now) => (now === glide ? null : now)), GLIDE_MS + 500);
  }, []);

  useEffect(() => {
    if (!replay || !final || state !== 'on') return;
    const { stacks } = replay;
    const start = stacks[0]!;
    const viewOf = (nav: NavState) => `${nav.domainId ?? ''}/${nav.indicatorId ?? ''}`;

    let isDetailReady = !stacks.some(({ nav }) => nav.countryCode);
    if (!isDetailReady) {
      const show = () => { isDetailReady = true; };
      loadArchive().then(show, show);
    }

    let next = 1;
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
        const year = next === 1 ? start.nav.year : at.current;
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
      const bounds = openingView();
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
  }, [replay, final, state]);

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

  return { replay, isOn, pilot, live, play, amend };
}

function pilotOf({ keys, stacks }: Replay, at: { current: number }): Pilot {
  return {
    now: () => ({
      pose: poseAt(keys, at.current),
      frame: (stacks.findLast(({ year }) => year <= at.current) ?? stacks[0]!).frame,
    }),
    turns: keys.some(({ bearing }) => Math.abs(bearing) >= LAID_BEARING),
    landing: null,
  };
}
