import { useCallback, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { OrientationContext, pointIn } from '@/lib/orientation';
import { EraseAll } from '@/components/map/EraseButton';
import { feel } from '@/lib/haptics';
import { recorder } from '@/lib/replay/recorder';
import { dialDots } from '@/lib/shareFlight';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { HistoryFrame } from '@/lib/history';
import { colorOn, mixColors, valueOn } from '@/lib/curve';
import { yearAt } from '@/lib/clock';
import type { Clock } from '@/lib/clock';
import type { Curve } from '@/lib/curve';
import type { Locale } from '@/lib/domains/types';

interface YearDialProps {
  frames: HistoryFrame[];
  index: number;
  /** Figures of the selected country: the graduations rise to them */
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
/** Room above the highest figure, for the dot of the year on the dial */
const CURVE_TOP = 7;
/** The lowest one is still a graduation */
const CURVE_LEAST = 5;
/** Below the graduations: the decades, and the dots of the keyframes */
const CURVE_FOOT = 10;
const CURVE_MARK = 8;
const CURVE_FADE_MS = 300;
/** Between two dots that touch */
const CURVE_EDGE = '#0B1219';
const INK = '#EAF0F6';
const NEEDLE = '#5CA4F5';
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
/** On the parent of the dial and of the sheets: what the graduations take to rise to the figures of a country */
export const CURVE_ROOM = '[--curve:18px] low:[--curve:10px]';
/** Several countries: their lines need room to part */
export const CURVES_ROOM = '[--curve:38px] low:[--curve:22px]';
export const NO_CURVE_ROOM = '[--curve:0px]';
/** DIAL_HEIGHT and that room */
const CANVAS_HEIGHT = 'h-[48px] low:h-[40px]';
const CANVAS_HEIGHT_MANY = 'h-[68px] low:h-[52px]';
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
  /** From the plain graduations (0) to those that carry the figures (1), and back */
  const blend = useRef({ from: 0, to: 0, since: -Infinity });
  const blended = () => {
    const { from, to, since } = blend.current;
    const left = (1 - Math.min(1, (performance.now() - since) / CURVE_FADE_MS)) ** 3;
    return to + (from - to) * left;
  };
  const grabTimer = useRef<ReturnType<typeof setTimeout>>();

  const spacing = useCallback((width: number) => Math.min(22, Math.max(6, width / Math.max(1, last - first))), [first, last]);

  /** Across the dial, null when turned out of sight */
  const placeOf = useCallback((y: number, width: number): number | null => {
    const radius = width / 2;
    const angle = ((Math.min(last, y) - position.current) * spacing(width)) / radius;
    return Math.abs(angle) >= Math.PI / 2 ? null : radius + (radius - MARK_PX) * Math.sin(angle);
  }, [last, spacing]);

  /** The dots of the keyframes stay on the free side of the graduations, whichever way these go */
  const markYOf = useCallback((height: number) => MARK_Y + (height - CURVE_MARK - MARK_Y) * (curveRef.current ? blended() : 0), []);

  /** The graduations rise to the figures of the country, in its colours on the map. The years to come are fainter than those already past. */
  const drawCurve = useCallback((ctx: CanvasRenderingContext2D, { runs, low, high, others = [] }: Curve, width: number, height: number, published: Set<number>, shown: number) => {
    const radius = width / 2;
    const angleOf = (y: number) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, ((y - position.current) * spacing(width)) / radius));
    const xOf = (y: number) => radius + radius * Math.sin(angleOf(y));
    const base = height - CURVE_FOOT;
    const yOf = (value: number) => base - CURVE_LEAST - ((value - low) / (high - low)) * (base - CURVE_LEAST - CURVE_TOP);
    const strengthOf = (y: number) => (y <= position.current + 0.01 ? 1 : 0.7) * Math.cos(angleOf(y));

    // Decades and half-decades go on below the line the graduations stand on
    for (let y = first; y <= last; y++) {
      if (Math.abs(angleOf(y)) >= Math.PI / 2) continue;
      const value = valueOn({ runs, low, high }, y);
      const x = xOf(y);
      const top = value === null ? base - 3 : base - (base - yOf(value)) * shown;
      ctx.fillStyle = value === null ? INK : colorOn({ runs }, y) ?? INK;
      ctx.globalAlpha = Math.cos(angleOf(y)) * (value === null ? 0.3 : (published.has(y) ? 0.75 : 0.3) * (others.length > 0 ? 0.35 : 1)) * (y <= position.current + 0.01 ? 1 : 0.8);
      ctx.fillRect(x - 0.75, top, 1.5, base - top);
      if (y % 5 !== 0) continue;
      ctx.fillStyle = INK;
      ctx.globalAlpha = Math.cos(angleOf(y)) * 0.9;
      ctx.fillRect(x - 0.75, base + 2, 1.5, y % 10 === 0 ? CURVE_FOOT - 2 : 4);
    }

    ctx.lineCap = 'butt';
    ctx.lineWidth = 2.25;
    // The country of the panel over the others
    for (const run of [...others, { runs }].flatMap((one) => one.runs)) {
      run.forEach((to, i) => {
        const from = run[i - 1];
        if (!from) {
          // A figure alone still shows
          if (run.length > 1) return;
          ctx.globalAlpha = strengthOf(to.year) * shown;
          ctx.fillStyle = to.color;
          ctx.beginPath();
          ctx.arc(xOf(to.year), yOf(to.value), 2.5, 0, 2 * Math.PI);
          ctx.fill();
          return;
        }
        // Year by year: the wheel is round, a long line across it is not straight. Cut at the needle, where it changes strength.
        const stops = [from.year];
        for (let k = from.year + 1; k < to.year; k++) stops.push(k);
        stops.push(to.year);
        const cut = position.current;
        if (cut > from.year && cut < to.year && !stops.includes(cut)) stops.push(cut);
        stops.sort((a, b) => a - b);
        const heightAt = (y: number) => yOf(from.value + ((to.value - from.value) * (y - from.year)) / (to.year - from.year));
        for (let k = 1; k < stops.length; k++) {
          const [y0, y1] = [stops[k - 1]!, stops[k]!];
          const [x0, x1] = [xOf(y0), xOf(y1)];
          if (x1 - x0 < 0.05) continue;
          ctx.strokeStyle = mixColors(from.color, to.color, ((y0 + y1) / 2 - from.year) / (to.year - from.year));
          ctx.globalAlpha = (strengthOf(y0) + strengthOf(y1)) / 2 * (to.isHeld ? 0.4 : 1) * shown;
          ctx.beginPath();
          ctx.moveTo(x0, heightAt(y0));
          ctx.lineTo(x1, heightAt(y1));
          ctx.stroke();
        }
      });
    }

    // The needle, and the figure of the moment
    ctx.globalAlpha = shown;
    ctx.fillStyle = NEEDLE;
    ctx.fillRect(radius - 1.5, 0, 3, height - 2);
    for (const other of others) {
      const at = valueOn(other, position.current);
      if (at === null) continue;
      ctx.fillStyle = CURVE_EDGE;
      ctx.beginPath();
      ctx.arc(radius, yOf(at), 5.25, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = other.tone ?? INK;
      ctx.beginPath();
      ctx.arc(radius, yOf(at), 4, 0, 2 * Math.PI);
      ctx.fill();
    }
    const value = valueOn({ runs, low, high }, position.current);
    if (value === null) { ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = shown;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(radius, yOf(value), 6, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = colorOn({ runs }, position.current) ?? INK;
    ctx.beginPath();
    ctx.arc(radius, yOf(value), 4.25, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }, [first, last, spacing]);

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
    const radius = width / 2;
    const published = new Set(frames.map((f) => f.year));
    const shown = curveRef.current ? blended() : 0;
    const plain = 1 - shown;
    if (curveRef.current && shown > 0) drawCurve(ctx, curveRef.current, width, height, published, shown);
    ctx.fillStyle = INK;
    for (let y = first; y <= last; y++) {
      const angle = ((y - position.current) * spacing(width)) / radius;
      if (Math.abs(angle) >= Math.PI / 2) continue;
      const height = y % 10 === 0 ? 18 : y % 5 === 0 ? 13 : 8;
      ctx.globalAlpha = Math.cos(angle) * (published.has(y) ? 0.9 : 0.3) * plain;
      ctx.fillRect(radius + radius * Math.sin(angle) - 0.75, DIAL_ABOVE ? 0 : DIAL_HEIGHT - height, 1.5, height);
    }
    ctx.globalAlpha = plain;
    ctx.fillStyle = NEEDLE;
    // Longer than the graduations, on the side of the year
    ctx.fillRect(radius - 1.5, DIAL_ABOVE ? 0 : 2, 3, DIAL_HEIGHT - 2);
    ctx.globalAlpha = 1;
    const markY = markYOf(height);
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
      const y = markY + (fear / 2) * Math.sin(performance.now() / 11 + mark * 1.7);
      if (held?.to === mark) {
        // A finger hides the dot: its graduation shows on either side
        ctx.fillStyle = MARK_COLOR;
        ctx.fillRect(x - 1, 0, 2, plain === 1 ? DIAL_HEIGHT : height);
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
  }, [frames, first, last, spacing, placeOf, drawCurve, markYOf]);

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

  // A country is chosen, another one, or none any more
  useEffect(() => {
    if (!curve && blend.current.to === 0) return;
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    blend.current = { from: Math.min(blended(), curve ? 0.4 : 1), to: curve ? 1 : 0, since: isStill ? -Infinity : performance.now() };
    let frame = 0;
    const run = () => {
      draw();
      if (performance.now() - blend.current.since < CURVE_FADE_MS) frame = requestAnimationFrame(run);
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
        const down = markYOf(canvas.clientHeight) - canvas.clientHeight / 2;
        const [x, y] = quarter === 90 ? [down, -across] : quarter === -90 ? [-down, across] : [across, down];
        return { x: box.left + box.width / 2 + x, y: box.top + box.height / 2 + y };
      });
    };
    return () => { dialDots.current = null; };
  }, [placeOf, quarter, markYOf]);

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
    feel('done');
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
      const to = closest(free, held.x, Infinity) ?? held.to;
      if (to !== held.to) feel('notch');
      held.to = to;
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
    if (next !== held.index) { held.index = next; feel('notch'); onSeek(next); }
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
          <canvas ref={canvasRef} className={cn('block w-full', curveRef.current?.others ? CANVAS_HEIGHT_MANY : CANVAS_HEIGHT)} />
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
