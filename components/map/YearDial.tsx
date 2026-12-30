import { useCallback, useContext, useEffect, useRef } from 'react';
import { OrientationContext, pointIn } from '@/lib/orientation';
import { recorder } from '@/lib/replay/recorder';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { HistoryFrame } from '@/lib/history';
import type { Clock } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

interface YearDialProps {
  frames: HistoryFrame[];
  index: number;
  onSeek: (index: number) => void;
  /** Time to turn to a new year, 0 to jump there */
  turnMs: number;
  /** Set while playing: the dial then turns by itself, without a stop */
  clock: Clock | null;
  locale: Locale;
  /** Sits to the left of the year */
  children: React.ReactNode;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
const PLACES = [1000, 100, 10, 1];
/** The graduations sit above the year; false puts them back below it */
export const DIAL_ABOVE = true;
const DIAL_HEIGHT = 30;
/** What the visitor did meanwhile, and the link will show again: on the free side of the graduations */
const TRACE_COLOR = '#F0445A';
const TRACE_PX = 4;
const TRACE_Y = DIAL_ABOVE ? 24 : 6;
/** The whole strip at the top of the map, behind the year and the header's buttons: nothing there reaches the countries.
    As wide as the screen on a phone, as the dial on a computer. It ends where the shade starts to fade. */
export const TOP_STRIP = 'pointer-events-auto touch-none absolute -z-10 top-0 bottom-10 inset-x-0 md:mx-auto md:max-w-[552px]';
/** Height of one digit in the year, in em */
const DIGIT_EM = 1.15;

/** Where the wheel of one digit stands: it turns with the one on its right, from 9 to 0 */
function wheelPosition(value: number, place: number): number {
  const digit = Math.floor(value / place) % 10;
  const rest = value % place;
  return digit + (place === 1 ? value % 1 : Math.max(0, rest - (place - 1)));
}

/**
 * A graduated wheel seen from the front, turning under a fixed needle, with the year in rolling digits.
 * One graduation per calendar year; the faint ones have no published figures.
 */
export function YearDial({ frames, index, onSeek, turnMs, clock, locale, children }: YearDialProps) {
  const first = frames[0]!.year;
  const last = frames[frames.length - 1]!.year;
  const year = frames[index]!.year;

  const { quarter } = useContext(OrientationContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelsRef = useRef<Array<HTMLSpanElement | null>>([]);
  /** Year under the needle, with its fraction while the dial turns */
  const position = useRef(year);
  const drag = useRef<{ x: number; from: number; index: number } | null>(null);

  const spacing = useCallback((width: number) => Math.min(22, Math.max(6, width / Math.max(1, last - first))), [first, last]);

  const draw = useCallback(() => {
    PLACES.forEach((place, i) => {
      const wheel = wheelsRef.current[i];
      if (wheel) wheel.style.transform = `translateY(${-wheelPosition(position.current, place) * DIGIT_EM}em)`;
    });

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const width = canvas.clientWidth;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(DIAL_HEIGHT * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, DIAL_HEIGHT);
    const radius = width / 2;
    const published = new Set(frames.map((f) => f.year));
    ctx.fillStyle = '#EAF0F6';
    for (let y = first; y <= last; y++) {
      const angle = ((y - position.current) * spacing(width)) / radius;
      if (Math.abs(angle) >= Math.PI / 2) continue;
      const height = y % 10 === 0 ? 18 : y % 5 === 0 ? 13 : 8;
      ctx.globalAlpha = Math.cos(angle) * (published.has(y) ? 0.9 : 0.3);
      ctx.fillRect(radius + radius * Math.sin(angle) - 0.75, DIAL_ABOVE ? 0 : DIAL_HEIGHT - height, 1.5, height);
    }
    // Round ends: a choice is a dot, a move of the map a line as long as it lasted
    ctx.strokeStyle = TRACE_COLOR;
    ctx.lineWidth = TRACE_PX;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 1;
    const edge = radius - TRACE_PX;
    const placeOf = (y: number) => {
      const angle = ((Math.min(last, y) - position.current) * spacing(width)) / radius;
      return radius + edge * Math.sin(Math.min(Math.PI / 2, Math.max(-Math.PI / 2, angle)));
    };
    for (const { from, to } of recorder.traces) {
      const [start, end] = [placeOf(from), placeOf(to)];
      // Turned out of sight, on either side
      if (end <= radius - edge || start >= radius + edge) continue;
      ctx.beginPath();
      ctx.moveTo(start, TRACE_Y);
      ctx.lineTo(end + 0.01, TRACE_Y);
      ctx.stroke();
    }
    ctx.fillStyle = '#5CA4F5';
    // Longer than the graduations, on the side of the year
    ctx.fillRect(radius - 1.5, DIAL_ABOVE ? 0 : 2, 3, DIAL_HEIGHT - 2);
  }, [frames, first, last, spacing]);

  // Turn to the current year, unless a finger holds the dial
  const turnMsRef = useRef(turnMs);
  turnMsRef.current = turnMs;
  const frameRef = useRef(0);
  const turnTo = useCallback((target: number) => {
    cancelAnimationFrame(frameRef.current);
    const duration = turnMsRef.current;
    const from = position.current;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
      position.current = t === 1 ? target : from + (target - from) * (1 - (1 - t) ** 3);
      draw();
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    if (duration > 0 && from !== target) frameRef.current = requestAnimationFrame(step);
    else step(0);
  }, [draw]);

  useEffect(() => {
    if (!drag.current && !clock) turnTo(year);
  }, [year, clock, turnTo]);

  // Playing: straight from the clock at each screen refresh, without React in between
  useEffect(() => {
    if (!clock) return;
    cancelAnimationFrame(frameRef.current);
    const step = (now: number) => {
      if (now >= clock.startedAt) position.current = Math.min(last, clock.from + (now - clock.startedAt) / clock.yearMs);
      // Starting again: back to the first year during the time it stays
      else position.current += (clock.from - position.current) * 0.25;
      draw();
      frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [clock, last, draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const unsubscribe = recorder.subscribe(draw);
    // Safari can drop the drawing of a page left in the background
    const redraw = () => { if (!document.hidden) draw(); };
    document.addEventListener('visibilitychange', redraw);
    window.addEventListener('pageshow', redraw);
    return () => {
      observer.disconnect();
      unsubscribe();
      document.removeEventListener('visibilitychange', redraw);
      window.removeEventListener('pageshow', redraw);
      cancelAnimationFrame(frameRef.current);
    };
  }, [draw]);

  const nearest = (target: number) =>
    frames.reduce((best, f, i) => (Math.abs(f.year - target) < Math.abs(frames[best]!.year - target) ? i : best), 0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(frameRef.current);
    drag.current = { x: pointIn(quarter, e).x, from: position.current, index };
    onSeek(nearest(position.current));
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held) return;
    const moved = (pointIn(quarter, e).x - held.x) / spacing(canvasRef.current?.clientWidth ?? 0);
    position.current = Math.min(last, Math.max(first, held.from - moved));
    draw();
    const next = nearest(position.current);
    if (next !== held.index) { held.index = next; onSeek(next); }
  };
  const onRelease = () => {
    if (!drag.current) return;
    drag.current = null;
    turnTo(frames[nearest(position.current)]!.year);
  };

  /** The year in large type turns the dial as the graduations do */
  const hold = { onPointerDown, onPointerMove, onPointerUp: onRelease, onPointerCancel: onRelease };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const end = frames.length - 1;
    const next = {
      ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1,
      PageUp: index + 10, PageDown: index - 10, Home: 0, End: end,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onSeek(Math.min(end, Math.max(0, next)));
  };

  // Time runs from left to right in every language: the digits and the drag depend on it
  return (
    <div dir="ltr" className={cn('flex', DIAL_ABOVE ? 'flex-col' : 'flex-col-reverse')}>
      <div {...hold} data-year-strip className={cn(TOP_STRIP, 'cursor-grab active:cursor-grabbing')} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={ui('year', locale)}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuenow={year}
        onKeyDown={onKeyDown}
        {...hold}
        className="pointer-events-auto touch-none cursor-grab active:cursor-grabbing py-2 -my-1 rounded-md"
      >
        <canvas ref={canvasRef} className="block w-full" style={{ height: DIAL_HEIGHT }} />
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <span className="flex justify-end pe-2.5">{children}</span>
        <span
          {...hold}
          className="pointer-events-auto touch-none cursor-grab active:cursor-grabbing flex overflow-hidden text-[44px] md:text-[56px] low:text-[34px] font-extrabold tabular-nums text-text-primary select-none [text-shadow:none] [mask-image:linear-gradient(transparent,#000_16%,#000_84%,transparent)]"
          style={{ height: `${DIGIT_EM}em`, lineHeight: DIGIT_EM }}
          aria-hidden="true"
        >
          {PLACES.map((place, i) => (
            <span
              key={place}
              ref={(el) => { wheelsRef.current[i] = el; }}
              className="block"
              style={{ transform: `translateY(${-wheelPosition(position.current, place) * DIGIT_EM}em)` }}
            >
              {DIGITS.map((digit, k) => <span key={k} className="block">{digit}</span>)}
            </span>
          ))}
        </span>
        <span aria-hidden="true" />
      </div>
    </div>
  );
}
