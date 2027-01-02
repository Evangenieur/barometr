import { recorder } from '@/lib/replay/recorder';

/**
 * Red dots that leave the year dial for the share button: what was recorded goes with the link.
 * Drawn over the whole page and gone once they land; nothing waits for them but the phone's share sheet.
 */
export interface Point { x: number; y: number }

/** Where the keyframes are on the screen, those turned out of sight at the ends of the dial. The dial sets it. */
export const dialDots: { current: (() => Point[]) | null } = { current: null };

const COLOR = '#F0445A';
const SIZE_PX = 14;
/** The first one, alone, takes its time; together they leave one after the other, faster when the phone's share sheet waits for them */
const FLIGHTS = { first: { lasts: 1200, leave: 0 }, end: { lasts: 1000, leave: 500 }, share: { lasts: 600, leave: 250 } };
const MAX_DOTS = 12;

const middleOf = (target: Element): Point => {
  const box = target.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** Returns when the last one lands, in ms; 0 when nothing flies, as for a visitor who is not editing the animation */
export function flyToShare(target: Element, when: keyof typeof FLIGHTS): number {
  if (recorder.isLocked()) return 0;
  const all = dialDots.current?.() ?? [];
  if (all.length === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  const dots = when === 'first' ? all.slice(0, 1) : all.slice(0, MAX_DOTS);
  const to = middleOf(target);
  const { lasts: duration, leave } = FLIGHTS[when];
  const gap = dots.length > 1 ? Math.min(90, leave / (dots.length - 1)) : 0;
  dots.forEach((from, i) => {
    const dot = document.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    dot.dataset.flight = '';
    Object.assign(dot.style, {
      position: 'fixed', zIndex: '190', left: `${-SIZE_PX / 2}px`, top: `${-SIZE_PX / 2}px`, width: `${SIZE_PX}px`, height: `${SIZE_PX}px`,
      borderRadius: '50%', background: COLOR, boxShadow: '0 0 0 2px #FFFFFF, 0 0 18px 5px rgba(240, 68, 90, 0.8)', pointerEvents: 'none',
    });
    document.body.append(dot);
    // Dips away from the button first, then swings to it
    const bend = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.35, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.35 };
    const steps = 12;
    const frames = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const at = (axis: 'x' | 'y') => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * bend[axis] + t * t * to[axis];
      return { transform: `translate(${at('x')}px, ${at('y')}px) scale(${0.7 + 0.9 * Math.sin(Math.PI * t) - 0.1 * t})` };
    });
    dot.animate(frames, { duration, delay: i * gap, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'both' }).onfinish = () => dot.remove();
  });
  return duration + gap * (dots.length - 1);
}
