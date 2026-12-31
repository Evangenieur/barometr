/** The choice between the link and the video. One for the page, whichever share button opens it. */
import { useSyncExternalStore } from 'react';
import { canFilm } from '@/lib/video/story';

let open: (() => void) | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const set = (next: typeof open) => {
  open = next;
  listeners.forEach((listener) => listener());
};

/** `onLink`: what the button did before there was a choice */
export const openShareMenu = (onLink: () => void): void => set(onLink);
export const closeShareMenu = (): void => set(null);
export const useShareMenu = (): (() => void) | null => useSyncExternalStore(subscribe, () => open, () => null);

/** Phones and tablets that can make a video and hand it to another app, on a map that has past years */
export function offersVideo(): boolean {
  if (!window.matchMedia('(pointer: coarse)').matches || !('VideoEncoder' in window) || typeof navigator.canShare !== 'function') return false;
  return navigator.canShare({ files: [new File([''], 'barometr.mp4', { type: 'video/mp4' })] }) && canFilm();
}
