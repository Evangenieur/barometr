import { useEffect, useRef, useState } from 'react';
import { hasHistory } from '@/lib/history';
import { viewOf } from '@/lib/replay/carry';
import { recorder } from '@/lib/replay/recorder';
import type { NavState } from '@/lib/domains/types';
import type { HistoryFrame } from '@/lib/history';
import type { Clock } from '@/lib/clock';
import type { Timeline } from '@/lib/useTimeline';

/** Tells the recorder what happens to the dial and to the view; the map tells it its own moves. Returns whether what was recorded on another map is to be played on this one. */
export function useRecorder(timeline: Timeline | null, nav: NavState, isReplaying: boolean): [isAwaited: boolean, setAwaited: (is: boolean) => void] {
  const [isAwaited, setAwaited] = useState(false);
  const view = viewOf(nav);
  const seenNav = useRef(nav);
  const wasReplaying = useRef(isReplaying);
  /** Past year the visitor left the dial on */
  const stood = useRef<number | null>(null);
  useEffect(() => {
    const before = seenNav.current;
    const isOther = viewOf(before) !== view;
    seenNav.current = nav;
    // The end of a replay sets the view it came for
    const isLed = isReplaying || (wasReplaying.current && recorder.isFinished());
    wasReplaying.current = isReplaying;
    if (isLed) return;
    // The menu opens another map: what was recorded goes with it. A figure of the panel does the same once the
    // years have played; before, going to its map is part of the story, if it has years to tell it with.
    if (isOther && (nav.year === null || recorder.isFinished() || !hasHistory(nav.domainId, nav.indicatorId))) {
      setAwaited(false);
      recorder.leave(before, stood.current);
    }
    recorder.follow(performance.now(), nav);
  }, [nav, view, isReplaying]);

  const allFrames = timeline?.frames;
  const navRef = useRef(nav);
  navRef.current = nav;
  const seekRef = useRef(timeline?.seek);
  seekRef.current = timeline?.seek;
  const shownYear = useRef(0);
  shownYear.current = timeline?.frames[timeline.index]?.year ?? 0;
  useEffect(() => {
    if (!allFrames) return;
    const years = allFrames.map((f) => f.year);
    if (recorder.enter(years, shownYear.current, navRef.current)) setAwaited(true);
    if (recorder.setYears(years, navRef.current)) seekRef.current?.(0);
  }, [allFrames]);

  const seen = useRef<{ clock: Clock | null; frames: HistoryFrame[] | null; year: number | null }>({ clock: null, frames: null, year: null });
  const clock = timeline?.clock ?? null;
  const frames = timeline?.frames ?? null;
  const year = timeline?.frames[timeline.index]?.year ?? null;
  const isLatest = timeline?.isLatest ?? false;
  const isPlaying = timeline?.isPlaying ?? false;
  useEffect(() => {
    const before = seen.current;
    seen.current = { clock, frames, year };
    if (isReplaying || !frames || year === null) return;
    if (clock) {
      if (clock !== before.clock) recorder.play(clock, clock.from === frames[0]!.year, navRef.current);
    } else if (before.frames !== frames) {
      // Another view, on the year it opens on
    } else if (before.clock) {
      recorder.stop(year, isLatest);
    } else if (year !== before.year && !isPlaying) {
      recorder.stop(year, isLatest);
    }
    if (!clock && !isPlaying) recorder.arm(frames[0]!.year, year, navRef.current);
  }, [clock, frames, year, isLatest, isPlaying, isReplaying]);

  // Once the effects above have run: the view can change before the dial does
  useEffect(() => { if (timeline) stood.current = isAwaited || timeline.isPlaying || timeline.isLatest ? null : year; }, [timeline, year, isAwaited]);

  useEffect(() => () => recorder.forget(), []);
  return [isAwaited, setAwaited];
}
