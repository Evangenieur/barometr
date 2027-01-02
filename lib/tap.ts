/** Taps on the map, told apart from a slide, a zoom with two fingers and a double tap */

/** A finger that trembles still taps: the map's own limit, 3 px, took some of them for a slide */
export const TREMBLE_PX = 9;
/** Until then, a second tap may still make it a double tap, which zooms */
const WAIT_MS = 300;
/** The map takes two taps that close for a double tap */
const DOUBLE_MS = 500;
const DOUBLE_PX = 30;

type Spot = { x: number; y: number; at: number };
const isNear = (a: Spot, b: Spot, px: number) => Math.hypot(a.x - b.x, a.y - b.y) <= px;

/**
 * @param maxMs longer, the finger was resting there, or it is a long press
 * @param onTap at once, to show that the tap was felt. What it returns is done once it is sure to be a single one.
 */
export function watchTap(target: HTMLElement, maxMs: number, onTap: (e: PointerEvent) => (() => void) | null): () => void {
  const fingers = new Set<number>();
  let press: Spot | null = null;
  let last: Spot | null = null;
  let waiting: { timer: ReturnType<typeof setTimeout>; act: () => void } | null = null;

  const drop = () => { if (waiting) clearTimeout(waiting.timer); waiting = null; };
  const actNow = () => { const act = waiting?.act; drop(); act?.(); };

  const down = (e: PointerEvent) => {
    if (e.isPrimary) fingers.clear();
    fingers.add(e.pointerId);
    const spot = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    const isSecond = last !== null && spot.at - last.at < DOUBLE_MS && isNear(spot, last, DOUBLE_PX);
    if (isSecond || fingers.size > 1) drop();
    // Elsewhere: two countries, one after the other
    else actNow();
    press = isSecond || fingers.size > 1 || e.button !== 0 ? null : spot;
    last = null;
  };
  const move = (e: PointerEvent) => {
    if (press && !isNear(press, { x: e.clientX, y: e.clientY, at: 0 }, TREMBLE_PX)) press = null;
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    const spot = press;
    press = null;
    if (!spot || e.timeStamp - spot.at > maxMs) return;
    last = { ...spot, at: e.timeStamp };
    const act = onTap(e);
    if (act) waiting = { act, timer: setTimeout(actNow, WAIT_MS) };
  };
  const cancel = (e: PointerEvent) => { fingers.delete(e.pointerId); press = null; };

  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, pointerleave: cancel };
  const names = Object.keys(events) as (keyof typeof events)[];
  for (const name of names) target.addEventListener(name, events[name]);
  return () => {
    drop();
    for (const name of names) target.removeEventListener(name, events[name]);
  };
}
