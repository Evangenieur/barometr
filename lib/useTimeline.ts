'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasHistory, loadFrames } from '@/lib/history';
import { dueAt, isResting, yearAt } from '@/lib/clock';
import type { Clock, Rest } from '@/lib/clock';
import type { HistoryFrame } from '@/lib/history';
import type { Motion } from '@/lib/motion';

/** The whole animation lasts about this long, however many years it covers */
const DURATION_MS = 8000;
const MIN_YEAR_MS = 110;
const MAX_YEAR_MS = 900;
/** The first year stays a little longer, so that it can be read */
const FIRST_FRAME_MS = 900;
/** Fade when a view opens, starts again or follows the slider */
const JUMP_FADE_MS = 300;
/** Shortest time between two years in the panels: they cost more than the map, and nobody reads faster */
const PANEL_MS = 240;
/** The dial settles before the address changes: Safari refuses more than a hundred changes in 30 s */
const ADDRESS_MS = 300;
/** Before past years that could not be downloaded are asked for again; twice as long after each failure */
const RETRY_MS = 3000;
const RETRY_MAX_MS = 60000;

interface Position {
  /** Year reached: its figures are the ones on screen */
  index: number;
  /** Year whose colours are being blended in: the next one while playing, otherwise the same */
  toward: number;
  /** Year the panels turn to. The same object until the next one, so that they are not drawn again for nothing. */
  panel: { index: number } & Motion;
  fadeMs: number;
}

function settled(index: number): Position {
  return { index, toward: index, panel: { index, ms: JUMP_FADE_MS, playing: false }, fadeMs: JUMP_FADE_MS };
}

/** Figures the panels turn to while the dial goes there: both arrive together */
export interface PanelStep extends Motion {
  frame: HistoryFrame;
}

export interface Timeline {
  frames: HistoryFrame[];
  index: number;
  /** What the map turns to */
  mapFrame: HistoryFrame;
  /** What the panels turn to, and how */
  panel: PanelStep;
  isLatest: boolean;
  isPlaying: boolean;
  /** Time for the colours to reach this year: they are blended on the way, the figures never are */
  fadeMs: number;
  /** Set while playing */
  clock: Clock | null;
  seek: (index: number) => void;
  /** Pauses, resumes, or starts again from the first year */
  toggle: () => void;
}

export interface TimelineState {
  /** none: this view has no comparable past */
  status: 'none' | 'loading' | 'ready' | 'error';
  timeline: Timeline | null;
  /** Downloads the past years again after an error */
  retry: () => void;
}

/**
 * Plays the years of a view when it opens, from the first to the latest. On arrival with a link to a year,
 * it stops there; a year asked for later shows at once.
 * `hidden`: the map is covered by a panel or not drawn yet, the animation waits.
 */
export function useTimeline(
  domainId: string | null,
  indicatorId: string | null,
  hidden: boolean,
  address: { year: number | null; setYear: (year: number | null) => void },
  /** Takes the dial up again where the visitor left it, instead of playing from the start */
  left: { view: string; year: number; isPlaying: boolean } | null = null,
  /** `isDriven`: someone else turns the dial, nothing plays by itself when a view opens. `heldYear`: the year to stand on then.
      `rests`: the pauses recorded. */
  opening: { isDriven: () => boolean; heldYear: () => number | null; rests: () => Rest[] } = { isDriven: () => false, heldYear: () => null, rests: () => [] }
): TimelineState {
  const view = `${domainId ?? ''}/${indicatorId ?? ''}`;
  const available = hasHistory(domainId, indicatorId);
  const [loaded, setLoaded] = useState<{ view: string; frames: HistoryFrame[] | null }>({ view: '', frames: null });
  const [position, setPosition] = useState<Position>(settled(0));
  const [isPlaying, setPlaying] = useState(false);
  const [clock, setClock] = useState<Clock | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const { year: askedYear, setYear } = address;
  const leftRef = useRef(left);
  const isArrival = useRef(left === null);
  const openingRef = useRef(opening);
  openingRef.current = opening;
  /** Where the animation stops, before the latest year */
  const [stopAt, setStopAt] = useState<number | null>(null);
  const stopRef = useRef(stopAt);
  stopRef.current = stopAt;
  const askedRef = useRef(askedYear);
  askedRef.current = askedYear;

  useEffect(() => {
    if (!available) return;
    let stale = false;
    loadFrames(domainId, indicatorId).then(
      (frames) => {
        if (stale) return;
        const back = leftRef.current?.view === view ? leftRef.current : null;
        leftRef.current = null;
        const wanted = back?.year ?? askedRef.current ?? openingRef.current.heldYear();
        // Not every year has an edition: the one before stands for it, as in the country panel
        const found = wanted === null ? -1 : frames.findLastIndex((f) => f.year <= wanted);
        // From another map, on a year before this one begins: on its first
        const asked = wanted !== null && !isArrival.current ? Math.max(0, found) : found;
        const arrives = isArrival.current && asked > 0;
        isArrival.current = false;
        const isDriven = openingRef.current.isDriven();
        const autoplay = !isDriven && (back?.isPlaying ?? (asked === -1 || arrives)) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setLoaded({ view, frames });
        const plays = autoplay && arrives;
        setStopAt(plays ? asked : null);
        setPosition(settled(asked !== -1 && !plays ? asked : autoplay || isDriven ? 0 : frames.length - 1));
        setPlaying(autoplay && frames.length > 1);
      },
      () => { if (!stale) setLoaded({ view, frames: null }); }
    );
    return () => {
      stale = true;
      setPlaying(false);
      setStopAt(null);
      setLoaded({ view: '', frames: null });
    };
  }, [view, available, domainId, indicatorId, attempt]);

  // A lost connection comes back: further and further apart, and as soon as the phone says so
  const isFailed = available && loaded.view === view && loaded.frames === null;
  const failures = useRef({ view, count: 0 });
  useEffect(() => {
    if (!isFailed) return;
    if (failures.current.view !== view) failures.current = { view, count: 0 };
    const timer = setTimeout(retry, Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** failures.current.count++));
    window.addEventListener('online', retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', retry);
    };
  }, [isFailed, view, retry]);

  const frames = loaded.view === view ? loaded.frames : null;
  const last = (frames?.length ?? 0) - 1;
  const { index } = position;
  const indexRef = useRef(index);
  indexRef.current = index;

  /** The next year, while playing: called off at once by a stop, or it could still pass before the page is drawn again */
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  // A slow phone skips years rather than play for longer
  useEffect(() => {
    if (!isPlaying || hidden || !frames || last < 1) return;
    const start = indexRef.current;
    const end = stopAt ?? last;
    if (start >= end) { setPlaying(false); return; }
    const from = frames[start]!.year;
    const span = frames[last]!.year - frames[0]!.year;
    const setAt = performance.now();
    const running: Clock = {
      setAt,
      startedAt: setAt + (start === 0 ? FIRST_FRAME_MS : 0),
      from,
      yearMs: Math.min(MAX_YEAR_MS, Math.max(MIN_YEAR_MS, DURATION_MS / span)),
      // Set off by hand from a year in the middle, it goes at once
      rests: openingRef.current.rests().filter(({ year }) => (year > from || (start === 0 && year === from)) && year < frames[end]!.year)
        .sort((a, b) => a.year - b.year),
    };
    const due = (i: number) => dueAt(running, frames[i]!.year);
    const restOf = (i: number) => running.rests.find(({ year }) => year === frames[i]!.year);
    let panelDue = -Infinity;
    const advance = () => {
      const now = performance.now();
      const reached = yearAt(running, now) + 0.02;
      let next = start;
      while (next < end && frames[next + 1]!.year <= reached) next++;
      if (next === end) {
        setPosition({ ...settled(end), fadeMs: 0 });
        setPlaying(false);
        setStopAt(null);
        return;
      }
      const rest = restOf(next);
      if (rest && isResting(running, now + 8)) {
        // Everything stands still on that year, its own colours and figures
        const ends = due(next) + rest.seconds * 1000;
        setPosition({ index: next, toward: next, panel: { index: next, ms: PANEL_MS, playing: true }, fadeMs: 0 });
        panelDue = ends;
        timerRef.current = setTimeout(advance, ends - now);
        return;
      }
      const nextDue = due(next + 1);
      let panel: Position['panel'] | null = null;
      if (now >= panelDue - 8) {
        // The first year far enough ahead: the figures set off for it now, and get there with the dial
        let ahead = next + 1;
        while (ahead < end && !restOf(ahead) && due(ahead) - now < PANEL_MS) ahead++;
        panelDue = due(ahead);
        panel = { index: ahead, ms: panelDue - now, playing: true };
      }
      setPosition((p) => ({ index: next, toward: next + 1, panel: panel ?? p.panel, fadeMs: nextDue - now }));
      timerRef.current = setTimeout(advance, nextDue - now);
    };
    setClock(running);
    timerRef.current = setTimeout(advance, Math.max(0, running.startedAt - performance.now()));
    return () => {
      clearTimeout(timerRef.current);
      setClock(null);
    };
  }, [isPlaying, hidden, frames, last, stopAt]);

  const seek = useCallback((next: number) => {
    clearTimeout(timerRef.current);
    setPlaying(false);
    setStopAt(null);
    setPosition(settled(next));
  }, []);

  const toggle = useCallback(() => {
    if (isPlaying) {
      clearTimeout(timerRef.current);
      // Stops on the nearest year with figures
      const year = clock ? yearAt(clock, performance.now()) : -Infinity;
      setPosition((p) => {
        const [before, after] = [frames?.[p.index]?.year, frames?.[p.toward]?.year];
        return settled(before !== undefined && after !== undefined && after - year < year - before ? p.toward : p.index);
      });
    } else if (index >= last) setPosition(settled(0));
    setPlaying(!isPlaying);
    setStopAt(null);
  }, [isPlaying, clock, frames, index, last]);

  // The address carries the year the visitor stopped on, so that it can be shared; never the latest one,
  // for the link to stay current
  const shownYear = !frames ? null : stopAt !== null ? frames[stopAt]!.year : isPlaying || index >= last ? null : frames[index]!.year;
  const isSettled = !available || frames !== null;
  const written = useRef<number | null>(null);
  useEffect(() => {
    if (!isSettled) return;
    const timer = setTimeout(() => {
      written.current = shownYear;
      setYear(shownYear);
    }, ADDRESS_MS);
    return () => clearTimeout(timer);
  }, [isSettled, shownYear, setYear]);

  // Back or Forward to the same view, on another year
  useEffect(() => {
    // Its own writing can come back once the dial has gone on
    if (askedYear === null || askedYear === written.current || !frames || stopRef.current !== null) return;
    const asked = frames.findIndex((f) => f.year === askedYear);
    if (asked !== -1 && asked !== indexRef.current) seek(asked);
  }, [askedYear, frames, seek]);

  const panelFrame = frames?.[Math.min(position.panel.index, last)];
  const panel = useMemo(
    () => (panelFrame ? { frame: panelFrame, ms: position.panel.ms, playing: position.panel.playing } : null),
    [panelFrame, position.panel]
  );

  if (!available) return { status: 'none', timeline: null, retry };
  if (loaded.view !== view) return { status: 'loading', timeline: null, retry };
  if (!frames) return { status: 'error', timeline: null, retry };
  const at = (i: number) => frames[Math.min(i, last)];
  const mapFrame = at(position.toward);
  if (last < 1 || !mapFrame || !panel) return { status: 'none', timeline: null, retry };
  return {
    status: 'ready',
    retry,
    timeline: { frames, index: Math.min(index, last), mapFrame, panel, isLatest: index >= last, isPlaying, fadeMs: position.fadeMs, clock, seek, toggle },
  };
}
