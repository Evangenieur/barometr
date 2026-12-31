import { useContext, useLayoutEffect, useRef } from 'react';
import { MotionContext } from '@/lib/motion';
import type { RefObject } from 'react';

/** Height of a row of the ranking; all have the same */
export const ROW_PX = 32;
/** What stays above the rows while they scroll */
export const HEAD_PX = 39;
/** On the element that scrolls, before the rows are drawn: whoever follows one scrolls first, with `detail` the time of the frame */
export const ROWS_MOVE = 'rowsmove';

/** Rows drawn beyond both ends of the view */
const MARGIN_PX = 160;
/** They get there about when the dial does; a long wait between two editions does not make them crawl */
const SPEED = { of: 3500, min: 3, max: 12 };
const REST = { px: 0.3, perSecond: 4 };

interface Slide {
  /** In px from the top of the list */
  y: number;
  perSecond: number;
  /** Where it goes, which is where the page lays it out */
  to: number;
  /** Shift written on it */
  shift: number;
}
const slides = new WeakMap<Element, Slide>();

/** Where a row shows in its list, on its way or at rest. A whole number of px, for a row that is followed not to tremble. */
export const slideOf = (row: Element): number | undefined => {
  const slide = slides.get(row);
  return slide && Math.round(slide.y);
};

/**
 * Rows slide to their new rank when the years reorder them. Each keeps its speed when the next year sends it elsewhere,
 * so that nothing jerks. The followed one sticks to the edges of the view (see `sticky` on it) rather than leave it.
 */
export function useRankGlide(ref: RefObject<HTMLElement>, rowPx = ROW_PX): void {
  const { ms } = useContext(MotionContext);
  const frame = useRef(0);
  const at = useRef(0);

  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const rows = [...list.children] as HTMLElement[];
    let isMoving = false;
    rows.forEach((row, i) => {
      const to = i * rowPx;
      const slide = slides.get(row);
      if (!slide) { slides.set(row, { y: to, perSecond: 0, to, shift: 0 }); return; }
      slide.to = to;
      if (ms === 0) { slide.y = to; slide.perSecond = 0; }
      if (slide.y !== to || slide.shift !== 0) isMoving = true;
    });
    if (!isMoving) return;

    const box = list.closest<HTMLElement>('[data-scroller]');
    const speed = Math.max(SPEED.min, Math.min(SPEED.max, SPEED.of / Math.max(1, ms)));
    let top = 0;
    for (let el: HTMLElement | null = list; el && el !== box; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
    const height = box?.clientHeight ?? 0;
    const end = (rows.length - 1) * rowPx;

    const draw = (now: number): boolean => {
      const seconds = Math.max(0, now - at.current) / 1000;
      at.current = Math.max(at.current, now);
      const fading = Math.exp(-speed * seconds);
      let isOver = true;
      for (const row of rows) {
        const slide = slides.get(row)!;
        const away = slide.y - slide.to;
        if (away === 0 && slide.perSecond === 0) continue;
        // A spring that never goes past its rest
        const pull = slide.perSecond + speed * away;
        slide.y = slide.to + (away + pull * seconds) * fading;
        slide.perSecond = (slide.perSecond - speed * pull * seconds) * fading;
        if (Math.abs(slide.y - slide.to) < REST.px && Math.abs(slide.perSecond) < REST.perSecond) {
          slide.y = slide.to;
          slide.perSecond = 0;
        } else isOver = false;
      }
      box?.dispatchEvent(new CustomEvent(ROWS_MOVE, { detail: now }));
      const from = (box?.scrollTop ?? 0) - top;
      const [low, high] = [from + HEAD_PX, from + height - rowPx];
      const held = (y: number) => Math.min(end, Math.max(0, Math.min(high, Math.max(low, y))));
      const isSeen = (y: number) => y > low - MARGIN_PX && y < high + MARGIN_PX;
      for (const row of rows) {
        const slide = slides.get(row)!;
        let shift = slide.y - slide.to;
        if (row.dataset.followed !== undefined) shift = held(Math.round(slide.y)) - held(slide.to);
        // Out of sight, before as after: not worth drawing
        else if (shift !== 0 && !isSeen(slide.y) && !isSeen(slide.to + slide.shift)) continue;
        if (shift === slide.shift) continue;
        slide.shift = shift;
        row.style.transform = shift === 0 ? '' : `translateY(${shift.toFixed(2)}px)`;
      }
      return isOver;
    };

    const run = (now: number) => { frame.current = draw(now) ? 0 : requestAnimationFrame(run); };
    // Rows at rest until now have not been moving since the last frame
    if (frame.current === 0) at.current = performance.now();
    cancelAnimationFrame(frame.current);
    run(performance.now());
  });
}
