/**
 * The interface goes from one side of the screen to the other in one movement with the map: a copy of
 * the old one turns away as it fades, while the new one turns into place from where the old one was.
 */
import type { Quarter } from '@/lib/orientation';

const TURN_MS = 620;
const AWAY_MS = 780;
/** Leaves at once, lands softly */
const EASE = 'cubic-bezier(0.22, 0.8, 0.2, 1)';
/** What is laid over the map; the map itself does not take part */
const PARTS = '[data-turns]';

let ghost: HTMLElement | null = null;
const dropGhost = () => { ghost?.remove(); ghost = null; };

/** The same drawing, out of reach of the visitor and of the page's own code */
function copyOf(part: HTMLElement): HTMLElement {
  const copy = part.cloneNode(true) as HTMLElement;
  const drawings = part.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, i) => {
    const drawn = drawings[i];
    if (drawn && drawn.width > 0) canvas.getContext('2d')?.drawImage(drawn, 0, 0);
  });
  [copy, ...copy.querySelectorAll('[id]')].forEach((el) => el.removeAttribute('id'));
  copy.removeAttribute('data-turns');
  copy.style.animation = 'none';
  return copy;
}

/** change: lays the page out for its new side, before it returns */
export function turnWith(from: Quarter, to: Quarter, change: () => void): void {
  const shell = document.querySelector<HTMLElement>('.app-shell');
  const stage = shell?.parentElement;
  if (!shell || !stage || typeof shell.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }

  dropGhost();
  const old = shell.cloneNode(false) as HTMLElement;
  const scrolls: Array<[Element, number]> = [];
  for (const part of shell.querySelectorAll<HTMLElement>(PARTS)) {
    // In a frame the size of what it was placed in: the map can start beside the menu
    const frame = part.offsetParent as HTMLElement | null;
    if (!frame) continue;
    const place = document.createElement('div');
    const [left, top] = offsetIn(shell, frame);
    Object.assign(place.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${frame.clientWidth}px`, height: `${frame.clientHeight}px` });
    const copy = copyOf(part);
    place.append(copy);
    old.append(place);
    const [scrollers, copies] = [part, copy].map((el) => el.querySelectorAll('.overflow-y-auto')) as [NodeListOf<Element>, NodeListOf<Element>];
    scrollers.forEach((el, i) => { if (el.scrollTop > 0 && copies[i]) scrolls.push([copies[i]!, el.scrollTop]); });
  }

  change();

  old.dataset.turning = '';
  shell.dataset.turning = '';
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  Object.assign(layer.style, { position: 'absolute', inset: '0', zIndex: '60', pointerEvents: 'none' });
  layer.append(old);
  stage.append(layer);
  scrolls.forEach(([el, top]) => { el.scrollTop = top; });
  ghost = layer;

  // The interface turns against the bearing of the map
  const angle = from - to;
  const leave = layer.animate(
    [{ transform: 'none', opacity: 1 }, { opacity: 0, offset: 0.45 }, { transform: `rotate(${angle}deg) scale(0.92)`, opacity: 0 }],
    { duration: TURN_MS, easing: EASE, fill: 'forwards' }
  );
  leave.onfinish = () => {
    layer.remove();
    // Another turn may have begun meanwhile
    if (ghost !== layer) return;
    ghost = null;
    delete shell.dataset.turning;
  };

  for (const part of shell.querySelectorAll<HTMLElement>(PARTS)) {
    if (part.dataset.turns === 'away') {
      // A panel that steps aside: seen for a moment on its new side, on its way to the edge
      part.animate([{ translate: '0px', opacity: 0 }, { translate: '0px', opacity: 0.9, offset: 0.3 }, { opacity: 1 }], { duration: AWAY_MS, easing: 'ease-in-out' });
      continue;
    }
    const [left, top] = offsetIn(shell, part);
    // Every part around the centre of the screen, as one sheet
    const transformOrigin = `${shell.clientWidth / 2 - left}px ${shell.clientHeight / 2 - top}px`;
    part.animate(
      [{ transform: `rotate(${-angle}deg) scale(0.92)`, transformOrigin, opacity: 0 }, { opacity: 0, offset: 0.12 }, { transform: 'none', transformOrigin, opacity: 1 }],
      { duration: TURN_MS, easing: EASE }
    );
  }
}

/** From the left and the top of one of the elements it is placed in; blind to transforms, unlike its rectangle */
export function offsetIn(ancestor: HTMLElement, el: HTMLElement): [left: number, top: number] {
  let [left, top] = [0, 0];
  for (let at: HTMLElement | null = el; at && at !== ancestor; at = at.offsetParent as HTMLElement | null) {
    left += at.offsetLeft;
    top += at.offsetTop;
  }
  return [left, top];
}
