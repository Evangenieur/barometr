/** The replay held by the address of the page */
import { decodeReplay } from '@/lib/replay/codec';
import type { Replay } from '@/lib/replay/codec';

/** null too for visitors who asked for reduced motion: they get the view it ends on */
export function addressReplay(): Replay | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return decodeReplay(window.location.hash);
}

/** During a replay the address stays the one of the link, whatever the page shows */
let isHeld = false;
export const holdAddress = (held: boolean): void => { isHeld = held; };
export const isAddressHeld = (): boolean => isHeld;

export function dropReplay(): void {
  if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
