import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * How far a panel is scrolled, said by the row at its top and not in pixels, so that it reads the same on another
 * screen: 'r12.1' is the 13th row of the ranking, a sixteenth of it gone; 'd-fiscal.0' or 'i-pisa_score.8' a row of the
 * country panel; 'h.8' half of what comes before the first row. '' at the very top.
 */
const ROWS = '[data-row]';
const TOP_PX = 4;
export const SCROLL_HEAD = 'h';
export const SCROLL_PARTS = 16;
/** On the element that scrolls: a finger there takes over from a replay */
export const SCROLLER = { 'data-scroller': '' };

/** Time to cover two thirds of the way */
const EASE_MS = 150;
/** Rows can come late, or move while the panel takes its shape */
const SETTLE_MS = 1500;
const PATIENCE_MS = 6000;
/** Between two scroll events of the same gesture, its momentum included */
const GESTURE_MS = 400;
const REPORT_MS = 150;

/** In the box's own direction, even when the interface is laid on its side */
function topOf(row: HTMLElement, box: HTMLElement): number {
  let top = 0;
  for (let at: HTMLElement | null = row; at && at !== box; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  return top;
}
const rowsOf = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(ROWS)];
const partOf = (share: number) => Math.max(0, Math.min(SCROLL_PARTS - 1, Math.floor(share * SCROLL_PARTS)));

function readScroll(box: HTMLElement): string {
  const top = box.scrollTop + 1;
  if (top <= TOP_PX) return '';
  const rows = rowsOf(box);
  const next = rows.findIndex((row) => topOf(row, box) > top);
  const row = rows[(next === -1 ? rows.length : next) - 1];
  if (!row) return rows[0] ? `${SCROLL_HEAD}.${partOf(top / topOf(rows[0], box))}` : '';
  return `${row.dataset.row}.${partOf((top - topOf(row, box)) / row.offsetHeight)}`;
}

/** null: that row is not there, or not yet */
function findScroll(box: HTMLElement, scroll: string): number | null {
  if (scroll === '') return 0;
  const [name, part] = scroll.split('.');
  const share = Number(part) / SCROLL_PARTS;
  const rows = rowsOf(box);
  if (name === SCROLL_HEAD) return rows[0] ? topOf(rows[0], box) * share : null;
  const row = rows.find(({ dataset }) => dataset.row === name)
    // A shorter ranking ends before
    ?? (/^r\d+$/.test(name!) ? rows[rows.length - 1] : undefined);
  return row ? topOf(row, box) + row.offsetHeight * share : null;
}

export interface PanelScroll {
  /** Where a replay takes it; null: it is in the visitor's hands. Another object for each order. */
  order: { to: string } | null;
  /** The visitor scrolled there */
  onScroll: (scroll: string) => void;
  /** Each time a hand moves it, before `onScroll` says where to */
  onHand: () => void;
}

export function usePanelScroll(ref: RefObject<HTMLElement>, { order, onScroll, onHand }: PanelScroll): void {
  const report = useRef({ onScroll, onHand });
  report.current = { onScroll, onHand };

  // Only what a hand does: the panel also scrolls by itself, to show a figure just circled
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let handAt = -Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tell = () => { timer = undefined; report.current.onScroll(readScroll(box)); };
    const hand = () => { handAt = performance.now(); report.current.onHand(); };
    // On the scroll bar
    const press = (e: PointerEvent) => { if (e.target === box) hand(); };
    const key = (e: KeyboardEvent) => { if (/^(Arrow|Page|Home|End| $)/.test(e.key)) hand(); };
    const scroll = () => {
      if (performance.now() - handAt > GESTURE_MS) return;
      hand();
      timer ??= setTimeout(tell, REPORT_MS);
    };
    box.addEventListener('wheel', hand, { passive: true });
    box.addEventListener('touchmove', hand, { passive: true });
    box.addEventListener('pointerdown', press);
    box.addEventListener('keydown', key);
    box.addEventListener('scroll', scroll, { passive: true });
    return () => {
      clearTimeout(timer);
      box.removeEventListener('wheel', hand);
      box.removeEventListener('touchmove', hand);
      box.removeEventListener('pointerdown', press);
      box.removeEventListener('keydown', key);
      box.removeEventListener('scroll', scroll);
    };
  }, [ref]);

  useEffect(() => {
    const box = ref.current;
    if (!box || !order) return;
    const isBrief = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const since = performance.now();
    let before = since;
    let at = box.scrollTop;
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const run = () => {
      const now = performance.now();
      const found = findScroll(box, order.to);
      if (found !== null) {
        const to = Math.min(found, box.scrollHeight - box.clientHeight);
        at = isBrief ? to : to + (at - to) * Math.exp((before - now) / EASE_MS);
        if (Math.abs(at - to) < 0.5) at = to;
        if (Math.abs(box.scrollTop - at) >= 0.5) box.scrollTop = at;
        if (at === to && now - since > SETTLE_MS) return;
      } else if (now - since > PATIENCE_MS) return;
      before = now;
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    box.addEventListener('wheel', stop, { passive: true });
    box.addEventListener('touchmove', stop, { passive: true });
    box.addEventListener('pointerdown', stop);
    return () => {
      stop();
      box.removeEventListener('wheel', stop);
      box.removeEventListener('touchmove', stop);
      box.removeEventListener('pointerdown', stop);
    };
  }, [ref, order]);
}
