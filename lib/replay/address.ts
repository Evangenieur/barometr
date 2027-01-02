/** The replay held by the address of the page */
import { recordingIn, refreshAddress, setWork } from '@/lib/address';
import { decodeReplay } from '@/lib/replay/codec';
import { recorder } from '@/lib/replay/recorder';
import type { Work } from '@/lib/address';
import type { Replay } from '@/lib/replay/codec';

/** That of a link. null for the visitor's own work, which does not play by itself, and for visitors who asked for
    reduced motion: they get the view it ends on */
export function addressReplay(): Replay | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const mark = (window.history.state as { barometr?: Work } | null)?.barometr;
  return mark && mark.recording === recordingIn(window.location.hash) ? null : decodeReplay(window.location.hash);
}

/** During a replay the address stays the one of the link, whatever the page shows */
let isHeld = false;
export const holdAddress = (held: boolean): void => { isHeld = held; };
export const isAddressHeld = (): boolean => isHeld;

/** The replay of a link, until the visitor goes on by themselves: from then on it is their work */
let isOfLink = false;
export const isLinkReplay = (): boolean => isOfLink;
export const beginLinkReplay = (): void => { isOfLink = true; };
export function claimReplay(): void {
  if (!isOfLink) return;
  isOfLink = false;
  const recording = recordingIn(window.location.hash);
  if (!recording) return;
  setWork({ recording, ...(recorder.isLocked() && { isLocked: true }) });
  refreshAddress();
}
