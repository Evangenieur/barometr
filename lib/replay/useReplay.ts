import { useCallback, useEffect, useRef, useState } from 'react';
import { loadArchive } from '@/lib/history';
import { readNav } from '@/lib/mapMemory';
import { currentAngle, openingView } from '@/lib/mapView';
import { addressReplay, dropReplay, holdAddress } from '@/lib/replay/address';
import { navAfter } from '@/lib/replay/codec';
import { TICK_MS, poseAt } from '@/lib/replay/path';
import type { NavState } from '@/lib/domains/types';
import type { Bounds } from '@/lib/mapView';
import type { FrameSize, Replay, ReplayAction } from '@/lib/replay/codec';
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
  /** Before each action */
  onAction: (action: ReplayAction) => void;
}

/** Should the dial not answer, the replay goes on without it */
const PATIENCE_MS = 1500;
/** The map and the dial: a finger there takes over from the replay */
const HELD = '.maplibregl-canvas-container, [data-year-strip], [role="slider"]';
const LAID_BEARING = 60;

/**
 * Plays again what a shared link recorded. The year on the dial sets the pace: the gestures wait for it
 * when a view takes time to load. The visitor takes over as soon as they touch the map, the dial or a button.
 */
export function useReplay(isAllowed: boolean, hands: Hands) {
  const [replay, setReplay] = useState<Replay | null>(() => (isAllowed ? addressReplay() : null));
  const [final] = useState(() => (replay ? readNav(window.location.search) : null));
  const [state, setState] = useState<'on' | 'done'>('on');
  const isOn = replay !== null && state === 'on';
  const live = useRef<Live>({ nav: {} as NavState, timeline: null, status: 'loading', isReady: false });
  const handsRef = useRef(hands);
  handsRef.current = hands;
  /** Time in the recording, in ms */
  const at = useRef(0);
  const [pilot, setPilot] = useState<Pilot | null>(() => (replay ? pilotOf(replay, at) : null));

  const takeOver = useCallback(() => {
    holdAddress(false);
    dropReplay();
    setReplay(null);
    setPilot(null);
    // Another object, so that the address is written
    handsRef.current.changeNav((nav) => ({ ...nav }));
  }, []);

  const restart = useCallback(() => {
    if (!replay) return;
    at.current = 0;
    holdAddress(true);
    handsRef.current.onStart();
    handsRef.current.changeNav(() => replay.start);
    setPilot(pilotOf(replay, at));
    setState('on');
  }, [replay]);

  useEffect(() => {
    if (!replay || !final || state !== 'on') return;
    const { events, keys, start } = replay;
    const viewOf = (nav: NavState) => `${nav.domainId ?? ''}/${nav.indicatorId ?? ''}`;
    const indexOf = (timeline: Timeline, year: number | null) =>
      (year === null ? 0 : Math.max(0, timeline.frames.findLastIndex((f) => f.year <= year)));

    let isDetailReady = !start.countryCode && !events.some((e) => e.kind === 'country');
    if (!isDetailReady) {
      const show = () => { isDetailReady = true; };
      loadArchive().then(show, show);
    }

    let base: number | null = null;
    let next = 0;
    let expected = viewOf(start);
    /** What the replay waits for, and since when */
    let wait: { for: 'view' } | { for: 'dial'; index: number; since: number } | { for: 'clock'; before: Clock | null; since: number } | null = null;

    const isWaiting = (now: number): boolean => {
      const { nav, timeline, status } = live.current;
      if (!wait) return false;
      if (wait.for === 'view') return viewOf(nav) !== expected || status === 'loading';
      if (now - wait.since > PATIENCE_MS) return false;
      if (wait.for === 'dial') return !!timeline && (timeline.isPlaying || timeline.clock !== null || timeline.index !== wait.index);
      if (!timeline?.clock || timeline.clock === wait.before) return true;
      // Both clocks are one from here
      base = timeline.clock.setAt - at.current;
      return false;
    };
    const turnTo = (year: number | null, now: number) => {
      const { timeline } = live.current;
      if (!timeline) return;
      const index = indexOf(timeline, year);
      timeline.seek(index);
      wait = { for: 'dial', index, since: now };
    };

    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const now = performance.now();
      const { isReady, status, timeline, nav } = live.current;
      if (base === null) {
        if (!isReady || !isDetailReady || viewOf(nav) !== expected || status === 'loading') return;
        base = now;
        turnTo(start.year, now);
      }
      // Time stands still until the page has caught up
      if (wait && wait.for !== 'dial') {
        if (isWaiting(now)) { base = now - at.current; return; }
        wait = null;
      }
      const time = now - base;

      while (events[next] && events[next]!.tick * TICK_MS <= time) {
        const event = events[next]!;
        // The years start from where the dial stands: it must have got there
        if (event.kind === 'play' && wait && isWaiting(now)) {
          at.current = event.tick * TICK_MS;
          base = now - at.current;
          return;
        }
        next++;
        handsRef.current.onAction(event);
        if (event.kind === 'play') {
          if (!live.current.timeline) continue;
          at.current = event.tick * TICK_MS;
          wait = { for: 'clock', before: live.current.timeline.clock, since: now };
          live.current.timeline.toggle();
          return;
        }
        if (event.kind === 'year') { turnTo(event.year, now); continue; }
        if (event.kind === 'frame') continue;
        handsRef.current.changeNav((current) => navAfter(current, event));
        if (event.kind === 'view') {
          at.current = event.tick * TICK_MS;
          expected = `${event.domainId ?? ''}/${event.indicatorId ?? ''}`;
          wait = { for: 'view' };
          return;
        }
      }
      at.current = time;

      const isOver = next === events.length && time >= keys[keys.length - 1]!.tick * TICK_MS && !timeline?.isPlaying;
      if (!isOver) return;
      const bounds = openingView();
      setPilot((current) => {
        if (current && bounds) current.landing = { bounds, bearing: currentAngle() };
        return null;
      });
      setState('done');
      holdAddress(false);
      handsRef.current.onAction({ kind: 'view', domainId: final.domainId, indicatorId: final.indicatorId, year: final.year ?? 0 });
      handsRef.current.changeNav(() => final);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [replay, final, state]);

  // The visitor takes over. Once over, the replay can be asked for again until they do.
  useEffect(() => {
    if (!replay) return;
    const touches = (e: Event, selector: string) => e.target instanceof Element && e.target.closest(selector) !== null;
    const onPress = (e: Event) => { if (touches(e, HELD)) takeOver(); };
    const onClick = (e: Event) => {
      if (touches(e, '[data-keeps-replay]')) return;
      if (state === 'done' && live.current.timeline?.isLatest && touches(e, '[data-play]')) return;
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

  return { replay, isOn, pilot, live, restart: replay && state === 'done' ? restart : null };
}

function pilotOf({ keys, events, frame }: Replay, at: { current: number }): Pilot {
  const frames = [{ tick: 0, width: frame.width, height: frame.height }, ...events.flatMap((e) => (e.kind === 'frame' ? [e] : []))];
  return {
    now: () => {
      const tick = at.current / TICK_MS;
      const { width, height } = frames.findLast((f) => f.tick <= tick) ?? frames[0]!;
      return { pose: poseAt(keys, tick), frame: { width, height } };
    },
    turns: keys.some(({ bearing }) => Math.abs(bearing) >= LAID_BEARING),
    landing: null,
  };
}
