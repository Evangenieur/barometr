/**
 * Turned to about 90° with two fingers, the map is meant to be read with the phone on its side: the
 * whole interface turns with it, even where the phone keeps its screen upright. The map itself stays
 * in the frame of the screen (its touches are read there); only what is laid over it turns.
 */
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { Margins } from '@/lib/mapMargins';

/** Bearing of the map the interface is straight for. 90: its top is the left edge of the screen */
export type Quarter = 0 | 90 | -90;

/** From this bearing on, the interface lies on its side */
const TURN_AT = 60;
/** While the fingers still turn the map, the interface does not hesitate between the two */
const HOLD = 5;
/** Let go this close to straight, the map ends up straight. Wide: about 20 degrees of a gesture pass before the map starts to turn. */
const MAGNET = 25;
/** Lower than that, a screen on its side has no room for the layout of an upright phone, nor for that of a computer */
const LOW_PX = 500;

export const isLowScreen = ({ width, height }: { width: number; height: number }) => height < LOW_PX && width > height;

export const quarterAt = (bearing: number): Quarter => (Math.abs(bearing) < TURN_AT ? 0 : bearing > 0 ? 90 : -90);

export function quarterWhileTurning(bearing: number, now: Quarter): Quarter {
  const size = Math.abs(bearing);
  if (Math.abs(size - TURN_AT) < HOLD || (now !== 0 && size > 180 - HOLD)) return now;
  return quarterAt(bearing);
}

/**
 * Where the map comes to rest. A screen already wider than high needs no turning: what others see
 * by laying their phone down is shown upright there.
 */
export function restingBearing(bearing: number, canTurn: boolean): number {
  const kept = canTurn ? bearing : bearing - quarterAt(bearing);
  if (!canTurn && quarterAt(kept) !== 0) return 0;
  const straight = ([0, 90, -90] as const).find((quarter) => Math.abs(kept - quarter) <= (quarter === 0 ? MAGNET : 90 - TURN_AT));
  return straight ?? kept;
}

/** From the edges of the interface to those of the screen */
export function toScreen({ top, bottom, left, right }: Margins, quarter: Quarter): Margins {
  if (quarter === 90) return { left: top, right: bottom, bottom: left, top: right };
  if (quarter === -90) return { right: top, left: bottom, top: left, bottom: right };
  return { top, bottom, left, right };
}

export function toInterface({ top, bottom, left, right }: Margins, quarter: Quarter): Margins {
  if (quarter === 90) return { top: left, bottom: right, left: bottom, right: top };
  if (quarter === -90) return { top: right, bottom: left, left: top, right: bottom };
  return { top, bottom, left, right };
}

/** Where a finger is, along the lines of the interface and down it */
export function pointIn(quarter: Quarter, { clientX, clientY }: { clientX: number; clientY: number }): { x: number; y: number } {
  if (quarter === 90) return { x: -clientY, y: clientX };
  if (quarter === -90) return { x: clientY, y: -clientX };
  return { x: clientX, y: clientY };
}

/** How far down the interface the middle of one thing is from the middle of another */
export function middleGap(quarter: Quarter, inner: DOMRect, outer: DOMRect): number {
  const middle = (box: DOMRect) => pointIn(quarter, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }).y;
  return middle(inner) - middle(outer);
}

export interface Orientation {
  quarter: Quarter;
  /** Wide and low, whether the phone or only the map was turned: the panels open beside the map */
  isLow: boolean;
}
export const OrientationContext = createContext<Orientation>({ quarter: 0, isLow: false });

const readScreen = () => ({ width: window.innerWidth, height: window.innerHeight });
export const isUpright = () => window.innerHeight > window.innerWidth;

export function useOrientation(startBearing: number) {
  const [asked, setQuarter] = useState<Quarter>(() => (isUpright() ? quarterAt(startBearing) : 0));
  const [screen, setScreen] = useState(readScreen);
  useEffect(() => {
    const update = () => {
      // The keyboard of some phones takes its room from the page: the screen was not turned
      if (document.activeElement?.matches('input, select, textarea')) return;
      setScreen(readScreen());
    };
    window.addEventListener('resize', update);
    document.addEventListener('focusout', update);
    return () => {
      window.removeEventListener('resize', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  const canTurn = screen.height > screen.width;
  const quarter = canTurn ? asked : 0;
  const isLow = isLowScreen(quarter === 0 ? screen : { width: screen.height, height: screen.width });
  const orientation = useMemo<Orientation>(() => ({ quarter, isLow }), [quarter, isLow]);
  return { orientation, canTurn, setQuarter: useCallback((next: Quarter) => setQuarter(next), []) };
}
