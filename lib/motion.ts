'use client';

/**
 * Figures that turn from one year to the next. They are written straight to the page, all by the
 * same loop: React only says where to go, and how long it takes.
 * What shows on the way is not a published figure; every turn ends on one.
 */
import { createContext, useContext, useLayoutEffect, useRef } from 'react';

export interface Motion {
  /** Time to reach the new figures; 0 to jump there */
  ms: number;
  /** The years are playing: steady pace, and number formats that do not change width */
  playing: boolean;
}

export const MotionContext = createContext<Motion>({ ms: 0, playing: false });

interface Turn {
  from: number;
  to: number;
  startedAt: number;
  motion: Motion;
  write: (value: number, isSettled: boolean) => void;
}

const turns = new Set<Turn>();
let loop = 0;
/** Digits are written every other refresh: no eye reads them faster, and the page is laid out half as often */
const WRITE_MS = 30;
let writtenAt = 0;

function run(now: number) {
  const isWriting = now - writtenAt >= WRITE_MS;
  if (isWriting) writtenAt = now;
  for (const turn of turns) {
    const { from, to, startedAt, motion, write } = turn;
    const t = Math.min(1, Math.max(0, now - startedAt) / motion.ms);
    if (t === 1) turns.delete(turn);
    else if (!isWriting) continue;
    write(t === 1 ? to : from + (to - from) * (motion.playing ? t : 1 - (1 - t) ** 3), t === 1 && !motion.playing);
  }
  loop = turns.size > 0 ? requestAnimationFrame(run) : 0;
}

/** Calls `write` with each value on the way to `target`. null: no figure, the last one stays as it is. */
export function useTurn(target: number | null, write: (value: number, isSettled: boolean) => void) {
  const motion = useContext(MotionContext);
  const writeRef = useRef(write);
  writeRef.current = write;
  const shown = useRef<number | null>(null);
  const turn = useRef<Turn | null>(null);

  // `write` changes with the language or the unit: written again even without a new target
  useLayoutEffect(() => {
    const current = turn.current;
    if (current && turns.has(current) && current.to === target && current.motion.playing === motion.playing) return;
    if (current) turns.delete(current);
    if (target === null) { shown.current = null; return; }
    const put = (value: number, isSettled: boolean) => {
      shown.current = value;
      writeRef.current(value, isSettled);
    };
    // Nothing to turn from: a figure that comes back after a gap does not start from the one before the gap
    if (shown.current === null || shown.current === target || motion.ms === 0) {
      put(target, !motion.playing);
      return;
    }
    turn.current = { from: shown.current, to: target, startedAt: performance.now(), motion, write: put };
    turns.add(turn.current);
    if (loop === 0) loop = requestAnimationFrame(run);
  });

  useLayoutEffect(() => () => {
    if (turn.current) turns.delete(turn.current);
    shown.current = null;
  }, []);
}

/** The same pace for what CSS moves: bars, needle, colours */
export function useGlide(): string {
  const { ms, playing } = useContext(MotionContext);
  return `${ms || 300}ms ${playing ? 'linear' : 'ease-out'}`;
}
