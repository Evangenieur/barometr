import { useContext, useLayoutEffect, useRef } from 'react';
import { MotionContext } from '@/lib/motion';
import type { RefObject } from 'react';

interface Ranked { geoCode: string; rank: number | null }

/** Clear on the panel as on the row of the followed country */
const COLORS = { up: '#7ACB9C', down: '#F4717A' };
/** text-muted, the colour of the ranks */
const REST = '#8397AC';
const mixed = (color: string, share: number) => `rgb(${[1, 3, 5].map((i) => {
  const [from, to] = [parseInt(REST.slice(i, i + 2), 16), parseInt(color.slice(i, i + 2), 16)];
  return Math.round(from + (to - from) * share);
}).join(' ')})`;
const FADE_MS = 1100;
/** From this many places on, the colour is at its strongest. One place is hardly a tint: most countries move by one each year. */
const FULL_PLACES = 6;
const LEAST = 0.2;

/** Ranks among these countries only: the ones that enter or leave the ranking push the others without any merit of theirs */
function ranksAmong(ranking: Ranked[], codes: Set<string>): Map<string, number> {
  const kept = ranking.filter(({ geoCode, rank }) => rank !== null && codes.has(geoCode)).sort((a, b) => a.rank! - b.rank!);
  const ranks = new Map<string, number>();
  let first = 0;
  kept.forEach(({ geoCode, rank }, i) => {
    if (rank !== kept[first]!.rank) first = i;
    ranks.set(geoCode, first + 1);
  });
  return ranks;
}

/** Places won since the last ranking, negative when lost; only the countries that moved */
export function movesBetween(before: Ranked[], after: Ranked[]): Map<string, number> {
  const known = new Set(before.flatMap(({ geoCode, rank }) => (rank === null ? [] : geoCode)));
  const both = new Set(after.flatMap(({ geoCode, rank }) => (rank !== null && known.has(geoCode) ? geoCode : [])));
  const [was, is] = [ranksAmong(before, both), ranksAmong(after, both)];
  return new Map([...both].map((code) => [code, was.get(code)! - is.get(code)!] as const).filter(([, places]) => places !== 0));
}

/**
 * While the years play, the rank of a country that wins places turns green for a moment, red when it loses some, with an
 * arrow beside it. The more places, the stronger. `view`: what is ranked; another one is not a move.
 * Not `isTinted`: more is neither better nor worse, and the colours would say otherwise.
 */
export function useRankMoves(ref: RefObject<HTMLOListElement>, entries: Ranked[], ranking: Ranked[], view: string, isTinted = true): void {
  const { playing } = useContext(MotionContext);
  const seen = useRef({ ranking, view, playing });

  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { ranking, view, playing };
    // The first step comes from wherever the dial stood
    if (!isTinted || !playing || !before.playing || before.view !== view || before.ranking === ranking) return;
    const moves = movesBetween(before.ranking, ranking);
    entries.forEach(({ geoCode }, i) => {
      const places = moves.get(geoCode);
      const row = ref.current?.children[i];
      const figure = places && row?.querySelector<HTMLElement>('[data-rank]');
      if (!figure || row!.checkVisibility?.({ contentVisibilityAuto: true }) === false) return;
      const strength = Math.min(1, LEAST + ((1 - LEAST) * (Math.abs(places) - 1)) / (FULL_PLACES - 1));
      const color = COLORS[places > 0 ? 'up' : 'down'];
      figure.dataset.rank = places > 0 ? 'up' : 'down';
      figure.getAnimations?.({ subtree: true }).forEach((animation) => { if (animation.id === 'move') animation.cancel(); });
      const timing = { duration: FADE_MS, easing: 'ease-in', id: 'move' };
      figure.animate([{ color: mixed(color, strength) }, { color: REST }], timing);
      figure.animate([{ opacity: strength }, { opacity: 0 }], { ...timing, pseudoElement: '::before' });
    });
  });
}
