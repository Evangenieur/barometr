/**
 * What the finger feels, all of it from here. Android only so far: Safari has no such call, and since iOS 26.5 an iPhone
 * only answers a real tap on a native switch, not the page. Every gesture shows its effect too.
 */
const LENGTH_MS = {
  /** A country tapped, a long press that has taken effect */
  done: 20,
  /** A year of the dial goes by, a second is added */
  notch: 7,
};
/** Turned fast, the dial must not buzz */
const NOTCH_EVERY_MS = 45;
let last = 0;

export function feel(what: keyof typeof LENGTH_MS): void {
  const now = performance.now();
  if (what === 'notch' && now - last < NOTCH_EVERY_MS) return;
  last = now;
  // Before the first tap on the page, the browser would only complain
  if (navigator.userActivation?.hasBeenActive === false) return;
  navigator.vibrate?.(LENGTH_MS[what]);
}

/** And what the eye sees of it: a row that gives way under the finger */
export function dip(row: Element): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  row.animate?.([{ transform: 'none' }, { transform: 'scale(0.96)', filter: 'brightness(1.5)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}
/** The year, for a long press that has taken effect */
export function beat(target: Element): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  target.animate?.([{ transform: 'none' }, { transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
}
