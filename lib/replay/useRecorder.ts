import { useEffect, useRef } from 'react';
import { recorder } from '@/lib/replay/recorder';
import type { NavState } from '@/lib/domains/types';
import type { HistoryFrame } from '@/lib/history';
import type { Clock, Timeline } from '@/lib/useTimeline';

/** Tells the recorder what happens to the dial and to the view; the map tells it its own moves */
export function useRecorder(timeline: Timeline | null, nav: NavState, isReplaying: boolean): void {
  const view = `${nav.domainId ?? ''}/${nav.indicatorId ?? ''}`;
  const seenView = useRef(view);
  const wasReplaying = useRef(isReplaying);
  useEffect(() => {
    const isOther = seenView.current !== view;
    seenView.current = view;
    // The end of a replay sets the view it came for
    const isLed = isReplaying || wasReplaying.current;
    wasReplaying.current = isReplaying;
    if (isLed) return;
    // The menu opens another map on its first year: a new story. A figure of the panel keeps the year.
    if (isOther && nav.year === null) recorder.forget();
    recorder.follow(performance.now(), nav);
  }, [nav, view, isReplaying]);

  const allFrames = timeline?.frames;
  useEffect(() => { if (allFrames) recorder.setYears(allFrames.map((f) => f.year)); }, [allFrames]);

  const navRef = useRef(nav);
  navRef.current = nav;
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

  useEffect(() => () => recorder.forget(), []);
}
