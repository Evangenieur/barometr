import { useCallback, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { OrientationContext, pointIn } from '@/lib/orientation';
import { EraseAll } from '@/components/map/EraseButton';
import { recorder } from '@/lib/replay/recorder';
import { dialDots } from '@/lib/shareFlight';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { HistoryFrame } from '@/lib/history';
import { valueOn } from '@/lib/curve';
import { yearAt } from '@/lib/clock';
import type { Clock } from '@/lib/clock';
import type { Curve } from '@/lib/curve';
import type { Locale } from '@/lib/domains/types';

interface YearDialProps {
  frames: HistoryFrame[];
  index: number;
  /** Figures of the selected country, under the graduations: each year is right below its own */
  curve: Curve | null;
  onSeek: (index: number) => void;
  /** While a hand turns the dial, with the fraction of the year; `isStill` once it has stopped */
  onScrub: (year: number, isStill: boolean) => void;
  /** Moves a keyframe from a year to another; false: it cannot go there */
  onShift: (from: number, to: number) => boolean;
  /** A tap went to a keyframe */
  onKeyframe: () => void;
  /** A tap on the year in large type, null when it does nothing */
  onYearTap: (() => void) | null;
  /** All the keyframes are about to be erased: they tremble */
  isThreatened: boolean;
  /** A pause is being chosen for that year: its dot is there already */
  resting: { year: number; seconds: number } | null;
  /** Time to turn to a new year, 0 to jump there */
  turnMs: number;
  /** Set while playing: the dial then turns by itself, without a stop */
  clock: Clock | null;
  locale: Locale;
  /** Sits to the left of the year */
  children: React.ReactNode;
  /** And to its right */
  side: React.ReactNode;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
const PLACES = [1000, 100, 10, 1];
/** The graduations sit above the year; false puts them back below it */
export const DIAL_ABOVE = true;
const DIAL_HEIGHT = 30;
/** Under the dots of the keyframes, and above the year */
const CURVE_TOP = 38;
const CURVE_BOTTOM = 5;
const CURVE_FADE_MS = 300;
const INK = '#EAF0F6';
const NEEDLE = '#5CA4F5';
const SHADE = '#0B1219';
/** Keyframes, which the link will show again: on the free side of the graduations */
const MARK_COLOR = '#F0445A';
const MARK_PX = 3;
/** Around the dot of a year with a pause */
const RING_PX = 7;
const MARK_Y = DIAL_ABOVE ? 24 : 6;
const SHAKE_PX = 2.6;
const SHAKE_GROWS_MS = 600;
/** A tap this close to a keyframe is for it: on a long series the years are narrower than a finger */
const MARK_REACH = 10;
/** And past the ends of the dial, for its first or latest year */
const END_REACH = 22;
/** A finger that moves further turns the dial */
const TAP_PX = 6;
/** A press that long on a keyframe takes hold of it */
const GRAB_MS = 350;
const GRAB_REACH = 16;
/** Held this close to the end of the dial, it turns the dial */
const EDGE_PX = 40;
const EDGE_PX_PER_S = 170;
/** The whole strip at the top of the map, behind the year and the header's buttons: nothing there reaches the countries.
    As wide as the screen on a phone, as the dial on a computer. It ends where the shade starts to fade. */
export const TOP_STRIP = 'pointer-events-auto touch-none absolute -z-10 top-0 bottom-10 inset-x-0 md:mx-auto md:max-w-[552px]';
/** On the parent of the dial and of the sheets: the room of the curve, which pushes them down */
export const CURVE_ROOM = '[--curve:44px] low:[--curve:32px]';
export const NO_CURVE_ROOM = '[--curve:0px]';
/** DIAL_HEIGHT and that room */
const CANVAS_HEIGHT = 'h-[74px] low:h-[62px]';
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
export function YearDial({ frames, index, curve, onSeek, onScrub, onShift, onKeyframe, onYearTap, isThreatened, resting, turnMs, clock, locale, children, side }: YearDialProps) {
  const first = frames[0]!.year;
  const last = frames[frames.length - 1]!.year;
  const year = frames[index]!.year;

  const { quarter } = useContext(OrientationContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelsRef = useRef<Array<HTMLSpanElement | null>>([]);
  /** Year under the needle, with its fraction while the dial turns */
  const position = useRef(year);
  const drag = useRef<{ x: number; from: number; index: number; heading: number; isTap: boolean } | null>(null);

  /** The keyframe in hand: the year it comes from, the one it would go to, and where the finger is across the dial */
  const grabbed = useRef<{ from: number; to: number; x: number } | null>(null);
  const restingRef = useRef(resting);
  restingRef.current = resting;
  const shaking = useRef<number | null>(null);
  /** The last one stays while its place closes */
  const curveRef = useRef(curve);
  if (curve) curveRef.current = curve;
  const curveSince = useRef(-Infinity);
  const grabTimer = useRef<ReturnType<typeof setTimeout>>();

  const spacing = useCallback((width: number) => Math.min(22, Math.max(6, width / Math.max(1, last - first))), [first, last]);

  /** Across the dial, null when turned out of sight */
  const placeOf = useCallback((y: number, width: number): number | null => {
    const radius = width / 2;
    const angle = ((Math.min(last, y) - position.current) * spacing(width)) / radius;
    return Math.abs(angle) >= Math.PI / 2 ? null : radius + (radius - MARK_PX) * Math.sin(angle);
  }, [last, spacing]);

  /** The years to come are fainter than those already past */
  const drawCurve = useCallback((ctx: CanvasRenderingContext2D, { runs, low, high }: Curve, width: number, height: number) => {
    const radius = width / 2;
    const xOf = (y: number) => {
      const angle = ((y - position.current) * spacing(width)) / radius;
      return radius + radius * Math.sin(Math.max(-Math.PI / 2, Math.min(Math.PI / 2, angle)));
    };
    const yOf = (value: number) => height - CURVE_BOTTOM - ((value - low) / (high - low)) * (height - CURVE_BOTTOM - CURVE_TOP);
    const shown = Math.min(1, (performance.now() - curveSince.current) / CURVE_FADE_MS);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Growth or decline, surplus or deficit
    if (low < 0 && high > 0) {
      ctx.globalAlpha = 0.3 * shown;
      ctx.fillStyle = INK;
      ctx.fillRect(0, yOf(0) - 0.5, width, 1);
    }
    const dots: Array<[number, number]> = [];
    const [lines, faint] = [new Path2D(), new Path2D()];
    for (const run of runs) {
      run.forEach(({ year: y, value, isHeld }, i) => {
        const before = run[i - 1];
        const path = isHeld ? faint : lines;
        if (!before || isHeld) path.moveTo(xOf(before?.year ?? y), yOf(before?.value ?? value));
        // Year by year: the wheel is round, a long line across it is not straight
        for (let k = (before?.year ?? y) + 1; before && k <= y; k++) path.lineTo(xOf(k), yOf(before.value + ((value - before.value) * (k - before.year)) / (y - before.year)));
        // A figure alone, or far from the others, shows where it is
        const next = run[i + 1];
        if (!isHeld && (!before || y - before.year > 1) && (!next || next.isHeld || next.year - y > 1)) dots.push([xOf(y), yOf(value)]);
      });
    }
    const side = (from: number, to: number, alpha: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(from, DIAL_HEIGHT, to - from, height - DIAL_HEIGHT);
      ctx.clip();
      const stroke = (path: Path2D, strength: number) => {
        ctx.globalAlpha = strength * 0.6 * shown;
        ctx.strokeStyle = SHADE;
        ctx.lineWidth = 5;
        ctx.stroke(path);
        ctx.globalAlpha = strength * shown;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke(path);
      };
      stroke(faint, alpha * 0.4);
      stroke(lines, alpha);
      ctx.fillStyle = INK;
      for (const [x, y] of dots) {
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    };
    side(0, radius, 0.95);
    side(radius, width, 0.45);

    // It goes out of sight as the graduations do
    const mask = ctx.createLinearGradient(0, 0, width, 0);
    for (let i = 0; i <= 12; i++) mask.addColorStop(i / 12, `rgba(0, 0, 0, ${Math.sqrt(1 - (i / 6 - 1) ** 2)})`);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';

    const value = valueOn({ runs, low, high }, position.current);
    if (value === null) return;
    ctx.globalAlpha = shown;
    ctx.fillStyle = NEEDLE;
    ctx.strokeStyle = SHADE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(radius, yOf(value), 4.5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fill();
    ctx.globalAlpha = 1;
  }, [spacing]);

  const draw = useCallback(() => {
    const held = grabbed.current;
    PLACES.forEach((place, i) => {
      const wheel = wheelsRef.current[i];
      if (wheel) wheel.style.transform = `translateY(${-wheelPosition(held?.to ?? position.current, place) * DIGIT_EM}em)`;
    });

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (curveRef.current) drawCurve(ctx, curveRef.current, width, height);
    const radius = width / 2;
    const published = new Set(frames.map((f) => f.year));
    ctx.fillStyle = INK;
    for (let y = first; y <= last; y++) {
      const angle = ((y - position.current) * spacing(width)) / radius;
      if (Math.abs(angle) >= Math.PI / 2) continue;
      const height = y % 10 === 0 ? 18 : y % 5 === 0 ? 13 : 8;
      ctx.globalAlpha = Math.cos(angle) * (published.has(y) ? 0.9 : 0.3);
      ctx.fillRect(radius + radius * Math.sin(angle) - 0.75, DIAL_ABOVE ? 0 : DIAL_HEIGHT - height, 1.5, height);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = NEEDLE;
    // Longer than the graduations, on the side of the year
    ctx.fillRect(radius - 1.5, DIAL_ABOVE ? 0 : 2, 3, DIAL_HEIGHT - 2);
    const { current: chosen } = restingRef;
    const dotted = held ? [...recorder.marks.filter((mark) => mark !== held.from), held.to]
      : chosen && chosen.seconds > 0 && !recorder.marks.includes(chosen.year) ? [...recorder.marks, chosen.year] : recorder.marks;
    const rested = new Set(recorder.rests().map((rest) => (rest.year === held?.from ? held.to : rest.year)));
    if (chosen) rested[chosen.seconds > 0 ? 'add' : 'delete'](chosen.year);
    const fear = shaking.current === null ? 0 : Math.min(1, (performance.now() - shaking.current) / SHAKE_GROWS_MS) * SHAKE_PX;
    for (const mark of dotted) {
      const place = placeOf(mark, width);
      if (place === null) continue;
      // Each on its own beat
      const x = place + fear * Math.sin(performance.now() / 14 + mark * 2.3);
      const y = MARK_Y + (fear / 2) * Math.sin(performance.now() / 11 + mark * 1.7);
      if (held?.to === mark) {
        // A finger hides the dot: its graduation shows on either side
        ctx.fillStyle = MARK_COLOR;
        ctx.fillRect(x - 1, 0, 2, DIAL_HEIGHT);
      }
      // The one the dial stands on is larger
      const nearness = held?.to === mark ? 1.6 : Math.max(0, 1 - Math.abs(mark - position.current) * 2);
      const dot = (color: string, size: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, 2 * Math.PI);
        ctx.fill();
      };
      dot(nearness > 0.9 ? '#FFFFFF' : '#0B1219', MARK_PX + 1.2 + nearness * 1.3);
      dot(MARK_COLOR, MARK_PX + nearness);
      if (!rested.has(mark)) continue;
      // The animation stops there for a while
      ctx.strokeStyle = MARK_COLOR;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, RING_PX, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }, [frames, first, last, spacing, placeOf, drawCurve]);

  // Turn to the current year, unless a finger holds the dial
  const scrubRef = useRef(onScrub);
  scrubRef.current = onScrub;
  /** Turned by hand, not by the page */
  const isByHand = useRef(false);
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
      if (isByHand.current) scrubRef.current(position.current, t === 1);
      if (t === 1) isByHand.current = false;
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
    isByHand.current = false;
    const step = (now: number) => {
      if (now >= clock.startedAt) position.current = Math.min(last, yearAt(clock, now));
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

  useEffect(draw, [resting, draw]);

  // Another country, or the first one
  useEffect(() => {
    if (!curve) return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) curveSince.current = performance.now();
    let frame = 0;
    const run = () => {
      draw();
      if (performance.now() - curveSince.current < CURVE_FADE_MS) frame = requestAnimationFrame(run);
    };
    run();
    return () => cancelAnimationFrame(frame);
  }, [curve, draw]);

  useEffect(() => {
    if (!isThreatened || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    shaking.current = performance.now();
    let frame = 0;
    const run = () => { draw(); frame = requestAnimationFrame(run); };
    run();
    return () => {
      cancelAnimationFrame(frame);
      shaking.current = null;
      draw();
    };
  }, [isThreatened, draw]);

  useEffect(() => {
    dialDots.current = () => {
      const canvas = canvasRef.current;
      if (!canvas) return [];
      const box = canvas.getBoundingClientRect();
      const width = canvas.clientWidth;
      return [...recorder.marks].sort((a, b) => a - b).map((mark) => {
        const across = (placeOf(mark, width) ?? (mark < position.current ? 0 : width)) - width / 2;
        const down = MARK_Y - canvas.clientHeight / 2;
        const [x, y] = quarter === 90 ? [down, -across] : quarter === -90 ? [-down, across] : [across, down];
        return { x: box.left + box.width / 2 + x, y: box.top + box.height / 2 + y };
      });
    };
    return () => { dialDots.current = null; };
  }, [placeOf, quarter]);

  /** Across the dial, from the left */
  const acrossOf = (e: { clientX: number; clientY: number }): number => {
    const canvas = canvasRef.current!;
    const box = canvas.getBoundingClientRect();
    const middle = pointIn(quarter, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
    return pointIn(quarter, e).x - middle.x + canvas.clientWidth / 2;
  };
  const closest = (years: number[], x: number, reach: number): number | null => {
    let best: { year: number; away: number } | null = null;
    for (const y of years) {
      const away = Math.abs((placeOf(y, canvasRef.current!.clientWidth) ?? Infinity) - x);
      if (away <= (best?.away ?? reach)) best = { year: y, away };
    }
    return best && best.year;
  };

  const grab = (x: number) => {
    // What was just done becomes a keyframe too
    recorder.settle();
    const from = closest(recorder.keyframes(), x, GRAB_REACH);
    if (from === null || !drag.current) return;
    grabbed.current = { from, to: from, x };
    navigator.vibrate?.(12);
    const taken = new Set(recorder.keyframes().filter((mark) => mark !== from));
    const free = frames.map((f) => f.year).filter((y) => !taken.has(y));
    let before = performance.now();
    const step = (now: number) => {
      const held = grabbed.current;
      const width = canvasRef.current?.clientWidth;
      if (!held || !width) return;
      const past = held.x < EDGE_PX ? held.x - EDGE_PX : Math.max(0, held.x - width + EDGE_PX);
      const push = Math.max(-1, Math.min(1, past / EDGE_PX));
      position.current = Math.min(last, Math.max(first, position.current + (push * EDGE_PX_PER_S * (now - before)) / 1000 / spacing(width)));
      before = now;
      // A year without figures, or that has its own keyframe, is passed over
      held.to = closest(free, held.x, Infinity) ?? held.to;
      draw();
      frameRef.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(step);
  };
  const dropGrab = () => {
    clearTimeout(grabTimer.current);
    cancelAnimationFrame(frameRef.current);
    const held = grabbed.current;
    grabbed.current = null;
    return held;
  };
  useEffect(() => () => clearTimeout(grabTimer.current), []);

  const nearest = (target: number) =>
    frames.reduce((best, f, i) => (Math.abs(f.year - target) < Math.abs(frames[best]!.year - target) ? i : best), 0);

  // The interface turns under the finger, which would now read as elsewhere on the dial: it lets go, until pressed again.
  // On to the year it was heading for: the one behind could turn the interface back.
  const letGo = () => {
    const held = drag.current;
    if (!held) return;
    drag.current = null;
    dropGrab();
    const { heading } = held;
    const ahead = heading > 0 ? frames.findIndex((f) => f.year >= position.current)
      : heading < 0 ? frames.findLastIndex((f) => f.year <= position.current) : -1;
    const next = ahead === -1 ? nearest(position.current) : ahead;
    if (next !== held.index) onSeek(next);
    turnTo(frames[next]!.year);
  };
  const letGoRef = useRef(letGo);
  letGoRef.current = letGo;
  useLayoutEffect(() => letGoRef.current(), [quarter]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(frameRef.current);
    drag.current = { x: pointIn(quarter, e).x, from: position.current, index, heading: 0, isTap: !clock };
    onSeek(nearest(position.current));
    clearTimeout(grabTimer.current);
    if (e.currentTarget.getAttribute('role') === 'slider') {
      const x = acrossOf(e);
      grabTimer.current = setTimeout(() => { if (drag.current?.isTap) grab(x); }, GRAB_MS);
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held) return;
    if (grabbed.current) { grabbed.current.x = acrossOf(e); return; }
    const shift = pointIn(quarter, e).x - held.x;
    if (Math.abs(shift) > TAP_PX) held.isTap = false;
    // A finger that trembles still taps
    if (held.isTap) return;
    const moved = shift / spacing(canvasRef.current?.clientWidth ?? 0);
    const before = position.current;
    position.current = Math.min(last, Math.max(first, held.from - moved));
    held.heading = Math.sign(position.current - before) || held.heading;
    draw();
    isByHand.current = true;
    onScrub(position.current, false);
    const next = nearest(position.current);
    if (next !== held.index) { held.index = next; onSeek(next); }
  };
  /** Goes to the year under the finger, or the keyframe next to it; false: there is none, or the dial is already there */
  const tap = (e: React.PointerEvent): boolean => {
    if (!canvasRef.current) return false;
    recorder.settle();
    const width = canvasRef.current.clientWidth;
    const x = acrossOf(e);
    const mark = closest(recorder.marks, x, MARK_REACH);
    if (mark !== null) onKeyframe();
    const wanted = mark ?? closest(frames.map((f) => f.year), x, Math.max(END_REACH, spacing(width)));
    if (wanted === null) return false;
    const next = nearest(wanted);
    isByHand.current = true;
    if (next === index) return false;
    onSeek(next);
    return true;
  };
  const onRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { isTap } = drag.current;
    isYearTap.current = isTap && e.type === 'pointerup';
    drag.current = null;
    const held = dropGrab();
    if (held && held.to !== held.from) {
      const isMoved = e.type === 'pointerup' && onShift(held.from, held.to);
      turnTo(isMoved ? held.to : frames[nearest(position.current)]!.year);
      return;
    }
    if (isTap && e.type === 'pointerup' && e.currentTarget.getAttribute('role') === 'slider' && tap(e)) return;
    turnTo(frames[nearest(position.current)]!.year);
  };

  /** The press just released on the year was a tap, not a turn of the dial */
  const isYearTap = useRef(false);
  /** The year in large type turns the dial as the graduations do */
  const hold = { onPointerDown, onPointerMove, onPointerUp: onRelease, onPointerCancel: onRelease };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const end = frames.length - 1;
    if (e.key === 'Enter' && onYearTap) { e.preventDefault(); onYearTap(); return; }
    if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      recorder.settle();
      const marks = recorder.keyframes();
      const isFree = (f: HistoryFrame) => !marks.includes(f.year);
      const to = e.key === 'ArrowRight' ? frames.find((f) => f.year > year && isFree(f)) : frames.findLast((f) => f.year < year && isFree(f));
      if (to && marks.includes(year)) onShift(year, to.year);
      return;
    }
    const next = {
      ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1,
      PageUp: index + 10, PageDown: index - 10, Home: 0, End: end,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    isByHand.current = true;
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
        {/* The place of the curve opens and closes; the canvas keeps its size */}
        <div data-dial={DIAL_HEIGHT} className="overflow-hidden transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `calc(${DIAL_HEIGHT}px + var(--curve, 0px))` }}>
          <canvas ref={canvasRef} className={cn('block w-full', CANVAS_HEIGHT)} />
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center">
        <span className={cn('flex justify-end pe-2.5 transition-opacity duration-150', isThreatened && 'opacity-0')}>{children}</span>
        <span className="relative">
          <span
            {...hold}
            data-year
            // A field being written keeps the focus: losing it closes it, and the click would open it again
            onMouseDown={(e) => e.preventDefault()}
            // On the click, not on release: an iPhone only opens its keyboard then
            onClick={() => { if (isYearTap.current) onYearTap?.(); isYearTap.current = false; }}
            className={cn('pointer-events-auto touch-none cursor-grab active:cursor-grabbing flex overflow-hidden text-[44px] md:text-[56px] low:text-[34px] font-extrabold tabular-nums text-text-primary select-none [text-shadow:none] [mask-image:linear-gradient(transparent,#000_16%,#000_84%,transparent)] transition-opacity duration-150', isThreatened && 'opacity-0')}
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
          {isThreatened && <EraseAll locale={locale} />}
        </span>
        <span className="flex ps-2.5">{side}</span>
      </div>
    </div>
  );
}
