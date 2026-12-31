/**
 * The favourites of whoever shared the link, when their ranking showed them: after the # sign, next to the recording.
 * 'f=FRDEJP', or 'f=FRDEJP.1' when nothing was recorded, to open the ranking at that size on a phone.
 * They only serve on this link: the visitor's own stay as they are.
 */
import { useSyncExternalStore } from 'react';
import { addFavorites, readFavorites } from '@/lib/favorites';
import type { SheetSize } from '@/lib/mapMemory';

const PARAM = 'f=';
const SIZES: SheetSize[] = ['part', 'dial', 'full'];
/** A list that long says nothing any more, and makes a long link */
const MAX = 60;

interface LinkRanking { codes: string[]; opensAt: SheetSize | null }

/** The parts of what follows the # sign */
export const recordingIn = (hash: string): string => hash.replace(/^#/, '').split('&').find((part) => !part.startsWith(PARAM)) ?? '';
export function rankingIn(hash: string): LinkRanking | null {
  const text = hash.replace(/^#/, '').split('&').find((part) => part.startsWith(PARAM))?.slice(PARAM.length);
  if (!text || !/^([A-Z]{2})+(\.[0-2])?$/.test(text)) return null;
  const [letters, size] = text.split('.');
  return { codes: [...new Set(letters!.match(/../g)!)].slice(0, MAX), opensAt: size === undefined ? null : SIZES[Number(size)]! };
}

let held: LinkRanking | null | undefined;
let isOpen = true;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const tell = () => listeners.forEach((listener) => listener());

/** That of the link the page opened on */
export function linkRanking(): LinkRanking | null {
  if (held === undefined) held = rankingIn(window.location.hash);
  return held;
}
export const useLinkFavorites = (): string[] | null => useSyncExternalStore(subscribe, () => linkRanking()?.codes ?? null, () => null);
export const useLinkFavoritesOpen = (): boolean => useSyncExternalStore(subscribe, () => isOpen, () => true);
export function toggleLinkFavorites(): void { isOpen = !isOpen; tell(); }

/** Back to those of the visitor, with or without the ones of the link */
export function leaveLinkFavorites(keeps: boolean): void {
  const codes = linkRanking()?.codes ?? [];
  held = null;
  if (keeps) addFavorites(codes);
  const recording = recordingIn(window.location.hash);
  if (rankingIn(window.location.hash)) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + (recording && `#${recording}`));
  }
  tell();
}

/** The ranking as it is on the screen, null when it is not. `size`: that of its sheet, null beside the map. */
export const shownRanking: { current: { size: SheetSize | null } | null } = { current: null };

/** What a link says of the favourites; '' when they are folded, or when nobody would see them */
export function writeLinkRanking(hasRecording: boolean, isRankingRecorded: boolean): string {
  const shown = shownRanking.current;
  if (!shown && !isRankingRecorded) return '';
  const own = readFavorites();
  const [codes, isUnfolded] = linkRanking() ? [linkRanking()!.codes, isOpen] : [own.codes, own.isOpen];
  const known = codes.filter((code) => /^[A-Z]{2}$/.test(code)).slice(0, MAX);
  if (known.length === 0 || !isUnfolded) return '';
  return PARAM + known.join('') + (!hasRecording && shown?.size ? `.${SIZES.indexOf(shown.size)}` : '');
}
