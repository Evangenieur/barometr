import { useRef } from 'react';
import { SCROLLER, usePanelScroll } from '@/lib/panelScroll';
import type { ReactNode } from 'react';
import type { PanelScroll } from '@/lib/panelScroll';

/** The part of a panel that scrolls, as a replay leads it or as the visitor does. It stays on the same places when the years reorder the rows. */
export function ScrollBox({ scroll, children }: { scroll: PanelScroll; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  usePanelScroll(ref, scroll);
  return <div ref={ref} {...SCROLLER} className="relative flex-1 overflow-y-auto [overflow-anchor:none]">{children}</div>;
}
