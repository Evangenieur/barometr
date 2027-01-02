import { useCallback, useEffect, useRef, useState } from 'react';
import { loadArchive } from '@/lib/history';
import { yearAt } from '@/lib/clock';
import { cameFromOutside } from '@/lib/address';
import { rankingIn } from '@/lib/linkFavorites';
import { readNav } from '@/lib/mapMemory';
import { restingBearing } from '@/lib/orientation';
import { currentAngle, openingView } from '@/lib/mapView';
import { addressReplay, beginLinkReplay, claimReplay, holdAddress } from '@/lib/replay/address';
import { decodeReplay } from '@/lib/replay/codec';
import { showsSame } from '@/lib/replay/edit';
import { poseAt } from '@/lib/replay/path';
import { recorder } from '@/lib/replay/recorder';
import type { NavState } from '@/lib/domains/types';
import type { Bounds } from '@/lib/mapView';
import type { Aside, Place } from '@/lib/replay/recorder';
import type { Work } from '@/lib/address';
import type { FrameSize, Replay, Stack } from '@/lib/replay/codec';
import type { Pose } from '@/lib/replay/path';
import type { Clock } from '@/lib/clock';
import type { Timeline, TimelineState } from '@/lib/useTimeline';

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
  /** The panel that was open, and how far it was scrolled */
  onPanel: (nav: NavState) => void;
}

/** Should the dial not answer, the replay goes on without it */
const PATIENCE_MS = 1500;
/** The map, the dial and the open panel: a finger there takes over from the replay */
const HELD = '.maplibregl-canvas-container, [data-year-strip], [role="slider"], [data-scroller]';
const LAID_BEARING = 60;
/** Time the map takes to a recorded place it was away from */
const GLIDE_MS = 600;
const JOIN_MS = 60;
/** Longer than a tap takes to choose a country: locked, only then is it known whether the visitor goes their own way */
const STRAY_MS = 450;

const isSameView = (a: NavState, b: NavState): boolean => a.domainId === b.domainId && a.indicatorId === b.indicatorId;

/**
 * Plays again what a shared link recorded. The year on the dial sets the pace: the map and the panels
 * follow it, and wait with it when a view takes time to load. The visitor takes over as soon as they touch the map, the dial or a button.
 */
/** `work`: the visitor's own, found again */
export function useReplay(isAllowed: boolean, work: Work | null, hands: Hands) {
  const [replay, setReplay] = useState<Replay | null>(() => (isAllowed ? addressReplay() : null));
  /** The view it ends on */
  const [ending, setEnding] = useState(() => {
    if (!replay) return null;
    const nav = readNav(window.location.search);
    // Shared from a past year, the link holds the view of that year: the years go on to the latest one all the same
    return nav.year === null ? { nav: { ...panelOf(replay.stacks[replay.stacks.length - 1]!.nav), ...nav }, isOfLink: true } : endingOf(replay);
  });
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
  const begin = useRef({ next: 1, year: null as number | null, isJoining: false });
  /** While the page itself leads the map: where it is, and what the hand on the dial asks for */
  const led = useRef<Place | null>(null);
  const scrubbed = useRef<{ replay: Replay; year: number } | null>(null);
  const leadTimer = useRef<ReturnType<typeof setTimeout>>();
  const joinTimer = useRef<ReturnType<typeof setInterval>>();
  /** Fingers and buttons down */
  const pointers = useRef(new Set<number>());
  const [pilot, setPilot] = useState<Pilot | null>(() => (replay ? pilotOf(replay, at) : null));

  // Shown again by the button of the dial, whatever the visitor does in between
  useEffect(() => {
    // That of someone else is not changed by accident, even by a visitor who only gets the view it ends on
    if (work ? work.isLocked : decodeReplay(window.location.hash)) recorder.lock();
    else if (work) recorder.unlock(live.current.nav);
    if (replay) {
      beginLinkReplay();
      recorder.adopt(window.location.hash, replay);
    } else if (work) recorder.takeBack(work.recording, (work.aside as Aside | undefined) ?? null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Shows what was recorded. `from`: the year it goes on from, null for the first one of the dial and the view the recording started on. */
  const show = useCallback((from: number | null, isJoining: boolean) => {
    const { stacks, keys, rests, notes } = restful(recorder.saved!);
    const replay = { stacks, keys, rests, notes };
    const next = from === null ? 1 : Math.max(1, stacks.findLastIndex(({ year }) => year <= from) + 1);
    const start = stacks[next - 1]!;
    begin.current = { next, year: from, isJoining };
    clearTimeout(leadTimer.current);
    clearInterval(joinTimer.current);
    isOnRef.current = true;
    recorder.start();
    setReplay(replay);
    setEnding(endingOf(replay));
    at.current = from ?? start.year;
    holdAddress(true);
    const { now, turns, landing } = pilotOf(replay, at);
    const place = recorder.place;
    // From where a hand left the map, without a jump
    setPilot({ now: isJoining && place ? blend(place, now) : now, turns, landing });
    if (!isJoining) {
      handsRef.current.onStart();
      handsRef.current.onPanel(start.nav);
      handsRef.current.changeNav((now) => ({ ...start.nav, year: from === null ? null : now.year }));
    }
    setState('on');
  }, []);

  /** false: there is nothing to show again */
  const play = useCallback((from: number | null): boolean => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if ((from !== null && !recorder.goesOn(from)) || !recorder.save()) return false;
    show(from, false);
    return true;
  }, [show]);

  const takeOver = useCallback(() => {
    if (isOnRef.current) {
      const { nav, timeline } = live.current;
      recorder.resume(Number.isFinite(at.current) ? at.current : timeline?.frames[timeline.index]?.year ?? 0, timeline?.clock ?? null, nav);
      // The years go on meanwhile. Once the hand is off the map, so does what was recorded for those to come.
      clearInterval(joinTimer.current);
      // Locked, a hand that did something keeps the map until the animation is asked for again.
      let busyAt = performance.now();
      joinTimer.current = setInterval(() => {
        const isPlaying = live.current.timeline?.clock && recorder.saved && !recorder.isAstray();
        if (isPlaying && (pointers.current.size > 0 || recorder.isBusy())) { busyAt = performance.now(); return; }
        if (isPlaying && recorder.isLocked() && performance.now() - busyAt < STRAY_MS) return;
        clearInterval(joinTimer.current);
        const year = isPlaying ? recorder.join() : null;
        if (year !== null) show(year, true);
      }, JOIN_MS);
    }
    isOnRef.current = false;
    holdAddress(false);
    claimReplay();
    setReplay(null);
    setPilot(null);
    // Another object, so that the address is written
    handsRef.current.changeNav((nav) => ({ ...nav }));
  }, [show]);

  useEffect(() => {
    const down = (e: PointerEvent) => { pointers.current.add(e.pointerId); };
    const up = (e: PointerEvent) => { pointers.current.delete(e.pointerId); };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      clearInterval(joinTimer.current);
    };
  }, []);

  /** The map goes to where `target` says and follows it, until `leave` */
  const lead = useCallback((target: () => Place, turns: boolean) => {
    clearTimeout(leadTimer.current);
    const from = led.current ?? recorder.place;
    if (!from) return;
    const now = blend(from, target);
    setPilot({ now: () => (led.current = now()), turns, landing: null });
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

  const asked = useRef<NavState | null>(null);
  const isAsked = useCallback((nav: NavState) => asked.current !== null && isSameView(asked.current, nav), []);
  /** The selection recorded for that moment. Another map waits for the dial to stop: it would take the dial away. */
  const showStack = useCallback(({ nav: next }: Stack, year: number, isStill: boolean) => {
    const { nav } = live.current;
    const isOther = !isSameView(next, nav);
    if (isOther && !isStill) return;
    asked.current = next;
    if (showsSame(next, nav)) return;
    handsRef.current.onNav(next);
    handsRef.current.onPanel(next);
    // Without a year, another map would play from its first
    handsRef.current.changeNav((now) => ({ ...next, year: isOther ? year : now.year }));
  }, []);

  /** The dial is turned by hand: the map and the panels show what was recorded for each year, and nothing is recorded */
  const scrub = useCallback((year: number, isStill: boolean) => {
    const { timeline } = live.current;
    if (isOnRef.current || !timeline || recorder.isAstray()) return;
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
    recorder.resume(year, null, null, true);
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

  /** Takes out the keyframe of the year on the dial, or all of them, or puts back what was; the page shows that year without it */
  const amend = useCallback((what: 'erase' | 'eraseAll' | 'undo') => {
    const { nav, timeline } = live.current;
    if (!timeline) return;
    // Asked during a pause of the replay
    if (isOnRef.current) takeOver();
    if (what === 'eraseAll') {
      // Nothing moves on the screen
      leave();
      recorder.clear(nav);
      return;
    }
    const { year } = timeline.frames[timeline.index]!;
    const left = what === 'erase' ? recorder.erase(year) : recorder.undo();
    if (!left) return;
    const replay = restful(left);
    const moment = timeline.isLatest ? Infinity : year;
    scrubbed.current = null;
    showStack(stackAt(replay, moment), year, true);
    const place = placeAt(replay, moment);
    lead(() => place, turnsOf(replay));
    leaveSoon();
  }, [lead, leave, leaveSoon, showStack, takeOver]);

  /** The keyframe of a year goes to another one, and the dial with it. false: it stays where it was. */
  const shift = useCallback((from: number, to: number): boolean => {
    const { timeline } = live.current;
    if (!timeline) return false;
    const left = recorder.shift(from, to);
    if (!left) return false;
    const replay = restful(left);
    const index = timeline.frames.findIndex((f) => f.year === to);
    const moment = index === timeline.frames.length - 1 ? Infinity : to;
    scrubbed.current = null;
    timeline.seek(index);
    showStack(stackAt(replay, moment), to, true);
    const place = placeAt(replay, moment);
    lead(() => place, turnsOf(replay));
    leaveSoon();
    return true;
  }, [lead, leaveSoon, showStack]);

  /** The page was loaded again: the map as it was recorded for the year it stands on, to go on from there */
  const takeBack = useCallback(() => {
    const { timeline } = live.current;
    if (!timeline || !recorder.saved) return;
    const { year } = timeline.frames[timeline.index]!;
    scrubbed.current = null;
    // Locked, the address holds where the visitor went by themselves
    if (recorder.isLocked()) {
      recorder.resume(year, null, null, true);
      recorder.stray();
    } else scrub(year, true);
    if (timeline.isLatest) recorder.finish(year);
  }, [scrub]);

  /** From now on nothing is recorded, or it is again: from what was recorded for the year on the dial. Returns whether it is locked. */
  const toggleLock = useCallback((): boolean => {
    // Under way or over, a replay would take the click that ends the press for a hand on it
    if (replay) takeOver();
    if (recorder.isLocked()) {
      recorder.unlock(live.current.nav);
      takeBack();
    } else recorder.lock();
    return recorder.isLocked();
  }, [replay, takeBack, takeOver]);

  /** The years stop on this one, with what was recorded for it. `isStill`: the dial already stood there. */
  const halt = useCallback((year: number, isStill: boolean) => {
    if (isOnRef.current) takeOver();
    if (isStill) return;
    const { timeline } = live.current;
    const index = timeline?.frames.findIndex((f) => f.year === year) ?? -1;
    if (index === -1) return;
    timeline!.seek(index);
    scrubbed.current = null;
    scrub(year, true);
  }, [scrub, takeOver]);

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
    let step: 'view' | 'dial' | 'clock' | 'playing' | 'over' = begin.current.isJoining ? 'playing' : 'view';
    const isPaused = (timeline: Timeline | null) => !!timeline && !timeline.isPlaying && !timeline.isLatest;
    let since = 0;
    let index = 0;
    let clockBefore: Clock | null = null;
    const change = (nav: NavState) => {
      handsRef.current.onNav(nav);
      handsRef.current.onPanel(nav);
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
        // A country's panel only takes its place once the country is there
        if (next === begin.current.next) handsRef.current.onPanel(start.nav);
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
        at.current = Math.max(at.current, yearAt(clock, now));
      } else if (step === 'playing' && !timeline?.isPlaying && !isPaused(timeline)) {
        step = 'over';
      }
      if (step === 'over') at.current = Infinity;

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
      if (timeline) recorder.finish(timeline.frames[timeline.frames.length - 1]!.year);
      holdAddress(false);
      // The latest year of another map: without one, it would play from its first
      change(viewOf(final) !== view ? { ...final, year: new Date().getFullYear() } : final);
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
    const open = () => { if (!cameFromOutside()) return; if (addressReplay() || rankingIn(window.location.hash)) window.location.reload(); };
    window.addEventListener('hashchange', open);
    return () => {
      window.removeEventListener('hashchange', open);
      holdAddress(false);
    };
  }, []);

  return { replay, isOn, pilot, isLed, live, play, amend, shift, scrub, halt, leave, isAsked, takeBack, toggleLock };
}

/** What the address does not say */
const panelOf = ({ ranking = false, scroll = '', size = 'part' }: NavState) => ({ ranking, scroll, size });
const stackAt = ({ stacks }: Replay, year: number): Stack => stacks.findLast((stack) => stack.year <= year) ?? stacks[0]!;
const placeAt = (replay: Replay, year: number): Place => ({ pose: poseAt(replay.keys, year), frame: stackAt(replay, year).frame });
const turnsOf = ({ keys }: Replay): boolean => keys.some(({ bearing }) => Math.abs(bearing) >= LAID_BEARING);

/** The map ends straight when it was nearly so, as when a hand lets go of it */
function restful({ stacks, keys, rests, notes }: Replay): Replay {
  const last = keys[keys.length - 1]!;
  return { stacks, rests, notes, keys: [...keys.slice(0, -1), { ...last, bearing: restingBearing(last.bearing, true) }] };
}

/** From a place to another that may move meanwhile */
function blend(from: Place, target: () => Place): () => Place {
  const since = performance.now();
  const isBrief = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return () => {
    const t = isBrief ? 1 : Math.min(1, (performance.now() - since) / GLIDE_MS);
    const share = t * t * (3 - 2 * t);
    const mix = (a: number, b: number) => a + (b - a) * share;
    const { pose, frame } = target();
    return {
      pose: { x: mix(from.pose.x, pose.x), y: mix(from.pose.y, pose.y), zoom: mix(from.pose.zoom, pose.zoom), bearing: mix(from.pose.bearing, pose.bearing) },
      frame: { width: mix(from.frame.width, frame.width), height: mix(from.frame.height, frame.height) },
    };
  };
}

/** Without a view of its own to end on: that of the last thing recorded */
const endingOf = ({ stacks }: Replay) => ({ nav: { ...stacks[stacks.length - 1]!.nav, year: null }, isOfLink: false });

function pilotOf(replay: Replay, at: { current: number }): Pilot {
  return { now: () => placeAt(replay, at.current), turns: turnsOf(replay), landing: null };
}
