import { useEffect, useMemo, useRef, useState } from 'react';
import { PanelSize } from '@/components/panels/PanelSize';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { SheetSize } from '@/lib/mapMemory';
import type { Locale } from '@/lib/domains/types';

/** Share of the map the sheet covers when it opens; the map keeps its selected country above it */
export const SHEET_SHARE = 0.43;
/** Room the enlarged sheet leaves for the year dial, in px */
const DIAL_ROOM = 118;
const DRAG_PX = 30;
/** Pulled this far, the handle goes straight to the last size */
const LONG_DRAG_PX = 260;

interface MobileSheetProps {
  label: string;
  /** Share of the map covered at first */
  share?: number;
  /** Has a size that stops under the year dial, between the first one and the whole screen */
  followsDial?: boolean;
  startSize?: SheetSize;
  onResize?: (size: SheetSize) => void;
  children: ReactNode;
  locale: Locale;
}

/** Floats over the bottom of the map: the year dial and part of the map stay in view, until it fills the screen */
export function MobileSheet({ label, share = SHEET_SHARE, followsDial = true, startSize = 'part', onResize, children, locale }: MobileSheetProps) {
  const [size, setSize] = useState<SheetSize>(startSize);
  useEffect(() => { onResize?.(size); }, [size, onResize]);
  const ref = useRef<HTMLElement>(null);
  const dragStart = useRef<number | null>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);

  const sizes: SheetSize[] = followsDial ? ['part', 'dial', 'full'] : ['part', 'full'];
  const step = (by: number) => setSize((now) => sizes[Math.max(0, Math.min(sizes.length - 1, sizes.indexOf(now) + by))]!);
  const toggle = () => (size === 'part' ? step(1) : setSize('part'));
  const isFull = size === 'full';
  const panelSize = useMemo(() => ({
    isFull,
    toggleFull: () => setSize(isFull ? 'part' : 'full'),
    showMap: () => { setSize('part'); return size !== 'part'; },
  }), [isFull, size]);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className={cn(
        'lg:hidden absolute flex flex-col overflow-hidden !outline-none bg-surface animate-slide-in-up transition-[height,bottom,border-radius] duration-default motion-reduce:transition-none',
        isFull
          // Over the header, and on behind Safari's bar, where only its background goes
          ? 'z-[50] inset-x-0 bottom-[calc(-1*var(--map-under))] pt-[env(safe-area-inset-top,0px)] pb-[calc(var(--map-under)+max(0px,var(--bottom-clear)))]'
          : 'z-20 end-2 start-2 md:start-auto md:w-[360px] bottom-[calc(8px+var(--bottom-clear))] rounded-xl border border-border-default shadow-lg'
      )}
      style={{
        height: isFull ? 'calc(100% + var(--map-under))'
          : size === 'dial' ? `calc(100% - ${DIAL_ROOM}px - var(--map-top) - var(--bottom-clear))`
          : `${share * 100}%`,
      }}
    >
      <button
        className="h-[22px] flex-shrink-0 flex items-center justify-center touch-none"
        aria-label={ui(size === 'part' ? 'enlarge' : 'reduce', locale)}
        aria-expanded={size !== 'part'}
        onPointerDown={(e) => { dragStart.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerUp={(e) => {
          const moved = dragStart.current === null ? 0 : e.clientY - dragStart.current;
          if (Math.abs(moved) > DRAG_PX) step((Math.abs(moved) > LONG_DRAG_PX ? 2 : 1) * (moved < 0 ? 1 : -1));
          else toggle();
          dragStart.current = null;
        }}
        onPointerCancel={() => { dragStart.current = null; }}
        // A keyboard press has no pointer
        onClick={(e) => { if (e.detail === 0) toggle(); }}
      >
        <span className="w-[36px] h-[4px] rounded-full bg-border-strong" aria-hidden="true" />
      </button>
      <PanelSize.Provider value={panelSize}>{children}</PanelSize.Provider>
    </section>
  );
}
