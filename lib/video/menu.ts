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

const canSend = (name: string, type: string) => navigator.canShare({ files: [new File([''], name, { type })] });

/** Phones and tablets that can hand an image to another app */
export const offersMenu = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function' && canSend('barometr.png', 'image/png');

/** And make a video, on a map that has past years */
export const offersVideo = (): boolean => 'VideoEncoder' in window && canSend('barometr.mp4', 'video/mp4') && canFilm();
