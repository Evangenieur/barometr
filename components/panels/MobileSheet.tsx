import { useEffect, useRef, useState } from 'react';
import { ui } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/domains/types';

/** Share of the map the sheet covers when it opens; the map keeps its selected country above it */
export const SHEET_SHARE = 0.43;
/** Room the enlarged sheet leaves for the year dial, in px */
const DIAL_ROOM = 118;
const DRAG_PX = 30;

interface MobileSheetProps {
  label: string;
  /** Share of the map covered at first */
  share?: number;
  /** Opens enlarged */
  startsLarge?: boolean;
  onResize?: (isLarge: boolean) => void;
  children: ReactNode;
  locale: Locale;
}

/** Floats over the bottom of the map: the year dial and part of the map stay in view and in use */
export function MobileSheet({ label, share = SHEET_SHARE, startsLarge = false, onResize, children, locale }: MobileSheetProps) {
  const [isLarge, setLarge] = useState(startsLarge);
  useEffect(() => { onResize?.(isLarge); }, [isLarge, onResize]);
  const ref = useRef<HTMLElement>(null);
  const dragStart = useRef<number | null>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className="lg:hidden absolute z-20 end-2 start-2 md:start-auto md:w-[360px] bottom-[calc(8px+var(--bottom-clear))] flex flex-col overflow-hidden !outline-none rounded-xl bg-surface border border-border-default shadow-lg animate-slide-in-up transition-[height] duration-default"
      style={{ height: isLarge ? `calc(100% - ${DIAL_ROOM}px - var(--map-top) - var(--bottom-clear))` : `${share * 100}%` }}
    >
      <button
        className="h-[22px] flex-shrink-0 flex items-center justify-center touch-none"
        aria-label={ui(isLarge ? 'reduce' : 'enlarge', locale)}
        aria-expanded={isLarge}
        onPointerDown={(e) => { dragStart.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerUp={(e) => {
          const moved = dragStart.current === null ? 0 : e.clientY - dragStart.current;
          if (Math.abs(moved) > DRAG_PX) setLarge(moved < 0);
          else setLarge((v) => !v);
          dragStart.current = null;
        }}
        // A keyboard press has no pointer
        onClick={(e) => { if (e.detail === 0) setLarge((v) => !v); }}
      >
        <span className="w-[36px] h-[4px] rounded-full bg-border-strong" aria-hidden="true" />
      </button>
      {children}
    </section>
  );
}
