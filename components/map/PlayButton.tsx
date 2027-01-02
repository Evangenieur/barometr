import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { MAX_REST_S, yearAt } from '@/lib/clock';
import { feel } from '@/lib/haptics';
import { recorder } from '@/lib/replay/recorder';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Timeline } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

/** Longer, it is no tap: the dot is there, and the seconds begin to count */
const HOLD_MS = 450;
/** Each second takes a little less than one to come */
const SECOND_MS = 700;
/** For the dial to have stopped before it sets off again */
const RESUME_MS = 80;

/** The pause being chosen. 0 second: the one there was goes. */
export interface Resting { year: number; seconds: number }

/** Beside the year, on the other side from the finger that hides the button */
export function RestCount({ seconds, locale }: { seconds: number; locale: Locale }) {
  return (
    <span role="status" className="erase-all flex items-center gap-1.5 whitespace-nowrap text-text-primary pointer-events-none [text-shadow:0_0_4px_#0B1219]">
      {seconds === 0 ? <span className="text-sm font-semibold" dir="auto">{ui('noRest', locale)}</span> : (
        <>
          <Pause size={22} className="text-[#F0445A] fill-[#F0445A]" aria-label={ui('rest', locale, { n: seconds })} />
          <span className="text-[28px] low:text-[22px] leading-none font-extrabold tabular-nums">{seconds}</span>
          <span className="text-sm font-semibold">s</span>
        </>
      )}
    </span>
  );
}

interface PlayButtonProps {
  timeline: Timeline;
  isRecording: boolean;
  /** No pause can be added */
  isLocked: boolean;
  /** The one of the year on the dial, in seconds; 0 without */
  rest: number;
  /** The years stop on this one; `isStill`: the dial already stood there */
  onHalt: (year: number, isStill: boolean) => void;
  onResting: (resting: Resting | null) => void;
  onHint: (text: string) => void;
  className: string;
  iconClass: string;
  locale: Locale;
}

/** A tap plays or pauses. Held, it puts a pause on the year: the longer the press, the longer the pause. */
export function PlayButton({ timeline, isRecording, isLocked, rest, onHalt, onResting, onHint, className, iconClass, locale }: PlayButtonProps) {
  const { frames, index, isLatest, isPlaying, clock, toggle } = timeline;
  const latest = useRef({ toggle, onResting });
  latest.current = { toggle, onResting };
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const chosen = useRef<(Resting & { wasPlaying: boolean }) | null>(null);
  const [isHeld, setHeld] = useState(false);
  /** The press has done its work: the click that ends it must not count as a tap */
  const isDone = useRef(false);
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (chosen.current) latest.current.onResting(null);
  }, []);

  const press = () => {
    isDone.current = false;
    clearTimeout(timer.current);
    // The year under the needle when the finger came, not when it has stayed long enough
    const now = isPlaying && clock ? yearAt(clock, performance.now()) : frames[index]!.year;
    const { year } = frames.reduce((best, f) => (Math.abs(f.year - now) < Math.abs(best.year - now) ? f : best));
    timer.current = setTimeout(() => {
      isDone.current = true;
      if (isLocked) { onHint(ui('editOff', locale)); return; }
      // The animation already stops there
      if (year === frames[frames.length - 1]!.year) { onHint(ui('noRestAtEnd', locale)); return; }
      const before = recorder.rests().some((other) => other.year === year);
      onHalt(year, !isPlaying);
      feel('done');
      setHeld(true);
      const show = (seconds: number) => {
        chosen.current = { year, seconds, wasPlaying: isPlaying };
        latest.current.onResting({ year, seconds });
        if (seconds < MAX_REST_S) timer.current = setTimeout(() => { feel('notch'); show(seconds + 1); }, SECOND_MS);
      };
      show(before ? 0 : 1);
    }, HOLD_MS);
  };
  const release = (isKept: boolean) => {
    clearTimeout(timer.current);
    const { current } = chosen;
    if (!current) return;
    chosen.current = null;
    setHeld(false);
    latest.current.onResting(null);
    if (isKept) recorder.rest(current.year, current.seconds);
    if (current.wasPlaying) timer.current = setTimeout(() => latest.current.toggle(), RESUME_MS);
  };
  const click = () => {
    if (isDone.current) { isDone.current = false; return; }
    clearTimeout(timer.current);
    toggle();
  };

  const control = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const label = [control, isRecording && ui('recording', locale), rest > 0 && ui('rest', locale, { n: rest }), !isLatest && !isLocked && ui('holdToRest', locale)].filter(Boolean).join(' · ');
  const Icon = isPlaying || isHeld ? Pause : isLatest ? RotateCcw : Play;
  const isKey = (e: React.KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <button
      data-play
      data-recording={isRecording ? '' : undefined}
      aria-label={label}
      title={label}
      className={cn('touch-none select-none [-webkit-touch-callout:none]', className)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(false)}
      onContextMenu={(e) => e.preventDefault()}
      // The key held down does what the finger does; its click comes on release
      onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(); } }}
      onKeyUp={(e) => { if (isKey(e)) { e.preventDefault(); release(true); click(); } }}
      onBlur={() => release(false)}
      onClick={click}
    >
      <Icon size={20} className={iconClass} aria-hidden="true" />
      {rest > 0 && !isPlaying && !isHeld && (
        <span className="absolute -bottom-0.5 -right-1 px-1.5 py-px rounded-full bg-[#C92A42] ring-2 ring-void text-[10px] leading-[14px] font-bold text-white tabular-nums whitespace-nowrap" aria-hidden="true">{rest} s</span>
      )}
    </button>
  );
}
