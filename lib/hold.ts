import { useEffect, useRef } from 'react';
import { dip, feel } from '@/lib/haptics';

/** A press that long, without moving */
const HOLD_MS = 420;
/** A finger that trembles still holds */
const MOVE_PX = 8;

/** The click that ends a long press is not a tap */
function swallowClick(): void {
  const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); stop(); };
  const stop = () => {
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerdown', stop, true);
  };
  window.addEventListener('click', swallow, true);
  // Some browsers send none
  window.addEventListener('pointerdown', stop, true);
}

/** Calls back when a finger, or the button of a mouse, stays down on the same place */
export function watchHold(target: HTMLElement, onHold: (e: PointerEvent) => boolean): () => void {
  let held: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let isTouch = false;
  const drop = () => { if (held) clearTimeout(held.timer); held = null; };
  const down = (e: PointerEvent) => {
    // A second finger zooms
    const isAlone = held === null && e.isPrimary && e.button === 0;
    drop();
    isTouch = e.pointerType !== 'mouse';
    if (!isAlone) return;
    const timer = setTimeout(() => {
      held = null;
      if (!onHold(e)) return;
      feel('done');
      swallowClick();
    }, HOLD_MS);
    held = { x: e.clientX, y: e.clientY, timer };
  };
  const move = (e: PointerEvent) => { if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > MOVE_PX) drop(); };
  // The menu a phone opens on a long press
  const menu = (e: Event) => { if (isTouch) e.preventDefault(); };
  const events = { pointerdown: down, pointermove: move, pointerup: drop, pointercancel: drop, pointerleave: drop, contextmenu: menu } as Record<string, EventListener | ((e: PointerEvent) => void)>;
  for (const [name, listener] of Object.entries(events)) target.addEventListener(name, listener as EventListener);
  return () => {
    drop();
    for (const [name, listener] of Object.entries(events)) target.removeEventListener(name, listener as EventListener);
  };
}

/** With a mouse or a keyboard, the same in one go */
export const isAdding = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean => e.shiftKey || e.ctrlKey || e.metaKey;

/** Same, for a list: the row with a data-country under the finger */
export function useHoldCountry<T extends HTMLElement>(onHold: (code: string) => void) {
  const ref = useRef<T>(null);
  const onHoldRef = useRef(onHold);
  onHoldRef.current = onHold;
  useEffect(() => {
    const list = ref.current;
    return list ? watchHold(list, (e) => {
      const row = (e.target as Element).closest<HTMLElement>('[data-country]');
      const code = row?.dataset.country;
      if (code) { dip(row); onHoldRef.current(code); }
      return !!code;
    }) : undefined;
  }, []);
  return ref;
}
