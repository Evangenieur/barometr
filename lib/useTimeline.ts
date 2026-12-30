'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { hasHistory, loadFrames } from '@/lib/history';
import type { HistoryFrame } from '@/lib/history';

/** The whole animation lasts about this long, however many years it covers */
const DURATION_MS = 8000;
const MIN_FRAME_MS = 110;
const MAX_FRAME_MS = 900;
/** The first year stays a little longer, so that it can be read */
const FIRST_FRAME_MS = 900;
/** Longest colour fade: with few years to show, each one then stays still for a moment */
const MAX_FADE_MS = 600;
/** Fade when a view opens, starts again or follows the slider */
const JUMP_FADE_MS = 300;

function stepMs(last: number): number {
  return Math.min(MAX_FRAME_MS, Math.max(MIN_FRAME_MS, DURATION_MS / last));
}

export interface Timeline {
  frames: HistoryFrame[];
  index: number;
  frame: HistoryFrame;
  isLatest: boolean;
  isPlaying: boolean;
  /** Time for the colours to reach this year: they are blended on the way, the figures never are */
  fadeMs: number;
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
 * Plays the years of a view when it opens, from the first to the latest.
 * `hidden`: the map is covered by a panel, the animation waits.
 */
export function useTimeline(domainId: string | null, indicatorId: string | null, hidden: boolean): TimelineState {
  const view = `${domainId ?? ''}/${indicatorId ?? ''}`;
  const available = hasHistory(domainId, indicatorId);
  const [loaded, setLoaded] = useState<{ view: string; frames: HistoryFrame[] | null }>({ view: '', frames: null });
  const [index, setIndex] = useState(0);
  const [isPlaying, setPlaying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!available) return;
    let stale = false;
    loadFrames(domainId, indicatorId).then(
      (frames) => {
        if (stale) return;
        const autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setLoaded({ view, frames });
        setIndex(autoplay ? 0 : frames.length - 1);
        setPlaying(autoplay && frames.length > 1);
      },
      () => { if (!stale) setLoaded({ view, frames: null }); }
    );
    return () => {
      stale = true;
      setPlaying(false);
      setLoaded({ view: '', frames: null });
    };
  }, [view, available, domainId, indicatorId, attempt]);

  const frames = loaded.view === view ? loaded.frames : null;
  const last = (frames?.length ?? 0) - 1;

  // When each year should appear, so that a slow phone skips years rather than play for longer
  const startRef = useRef<{ time: number; index: number } | null>(null);
  useEffect(() => {
    if (!isPlaying || hidden || last < 1) { startRef.current = null; return; }
    if (index >= last) { setPlaying(false); return; }
    const step = stepMs(last);
    const now = performance.now();
    startRef.current ??= { time: now + (index === 0 ? Math.max(0, FIRST_FRAME_MS - step) : 0), index };
    const { time, index: from } = startRef.current;
    const timer = setTimeout(() => {
      const due = from + Math.floor((performance.now() - time) / step + 0.05);
      setIndex(Math.min(last, Math.max(index + 1, due)));
    }, Math.max(0, time + (index + 1 - from) * step - now));
    return () => clearTimeout(timer);
  }, [isPlaying, hidden, index, last]);

  const seek = useCallback((next: number) => {
    setPlaying(false);
    setIndex(next);
  }, []);

  const toggle = useCallback(() => {
    if (!isPlaying && index >= last) setIndex(0);
    setPlaying(!isPlaying);
  }, [isPlaying, index, last]);

  if (!available) return { status: 'none', timeline: null, retry };
  if (loaded.view !== view) return { status: 'loading', timeline: null, retry };
  if (!frames) return { status: 'error', timeline: null, retry };
  const frame = frames[Math.min(index, last)];
  if (last < 1 || !frame) return { status: 'none', timeline: null, retry };
  const fadeMs = isPlaying && index > 0 ? Math.min(MAX_FADE_MS, stepMs(last)) : JUMP_FADE_MS;
  return { status: 'ready', retry, timeline: { frames, index, frame, isLatest: index >= last, isPlaying, fadeMs, seek, toggle } };
}
