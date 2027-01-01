import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PanelSize } from '@/components/panels/PanelSize';
import { OrientationContext, pointIn } from '@/lib/orientation';
import { localeInfo } from '@/lib/i18n/locales';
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
/** Beside the map on a low screen: what it takes of its width, gap included */
const SIDE_PX = 348;
const SIDE_PERCENT = 46;
export const SIDE_SHEET = `min(${SIDE_PX}px, ${SIDE_PERCENT}%)`;
/** The same in px */
export const sideSheetWidth = (mapWidth: number) => Math.min(SIDE_PX, (mapWidth * SIDE_PERCENT) / 100);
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
  /** Decided by the page rather than here */
  held?: { size: SheetSize; setSize: (size: SheetSize) => void };
  /** On a low screen, only its tab shows, at the edge of the map */
  isTucked: boolean;
  onTuck: (isTucked: boolean) => void;
  /** What the tab carries */
  tab: ReactNode;
  children: ReactNode;
  locale: Locale;
}

/** Floats over the bottom of the map: the year dial and part of the map stay in view, until it fills the screen */
export function MobileSheet({ label, share = SHEET_SHARE, followsDial = true, startSize = 'part', onResize, held, isTucked, onTuck, tab, children, locale }: MobileSheetProps) {
  const [ownSize, setOwnSize] = useState<SheetSize>(startSize);
  const { size, setSize } = held ?? { size: ownSize, setSize: setOwnSize };
  useEffect(() => { onResize?.(size); }, [size, onResize]);
  const { quarter, isLow } = useContext(OrientationContext);
  const ref = useRef<HTMLElement>(null);
  const dragStart = useRef<number | null>(null);
  const wasDragged = useRef(false);
  const startsAway = useRef(isLow && isTucked);
  useEffect(() => {
    // Opened by the dial, under the keys that turn it: they stay with it
    const isTurning = document.activeElement?.getAttribute('role') === 'slider';
    if (!startsAway.current && !isTurning) ref.current?.focus({ preventScroll: true });
  }, []);

  const sizes: SheetSize[] = followsDial ? ['part', 'dial', 'full'] : ['part', 'full'];
  const step = (by: number) => setSize(sizes[Math.max(0, Math.min(sizes.length - 1, sizes.indexOf(size) + by))]!);
  const toggle = () => (size === 'part' ? step(1) : setSize('part'));
  const isFull = size === 'full';
  const panelSize = useMemo(() => ({
    isFull,
    toggleFull: () => setSize(isFull ? 'part' : 'full'),
    showMap: () => { setSize('part'); return size !== 'part'; },
  }), [isFull, size, setSize]);

  const isBeside = isLow && !isFull;
  const isAway = isBeside && isTucked;
  useEffect(() => { if (ref.current) ref.current.inert = isAway; }, [isAway]);
  const outwards = localeInfo(locale).dir === 'rtl' ? -1 : 1;
  const side = outwards === 1 ? 'right' : 'left';
  const TabIcon = (outwards === 1) === isTucked ? ChevronLeft : ChevronRight;

  return (
    // On a low screen, the sheet and its tab slide together past the edge
    <div
      data-turns={isBeside ? (isTucked ? 'away' : '') : undefined}
      className={isBeside ? 'absolute z-[46] top-2 bottom-[calc(8px+max(0px,var(--bottom-clear)))] transition-[translate] duration-[420ms] ease-[cubic-bezier(0.22,0.8,0.2,1)] motion-reduce:transition-none' : 'contents'}
      style={isBeside ? { [side]: `calc(8px + var(--side-${side}))`, width: `calc(${SIDE_SHEET} - 8px)`, translate: isTucked ? `calc(${outwards} * (100% + 8px + var(--side-${side})))` : '0px' } : undefined}
    >
      {isBeside && (
        <button
          className="absolute end-full top-1/2 -translate-y-1/2 -me-px h-[76px] transition-[width,padding] duration-[420ms] motion-reduce:transition-none flex flex-col items-center justify-center gap-2 rounded-s-xl border border-e-0 border-border-default bg-surface shadow-lg text-text-secondary touch-none before:absolute before:-inset-2 before:end-0 before:content-['']"
          // Alone, it goes on to the edge of the screen, under the home bar
          style={isTucked ? { width: `calc(34px + var(--side-${side}))`, paddingInlineEnd: `var(--side-${side})` } : { width: '34px' }}
          aria-label={isTucked ? label : ui('reduce', locale)}
          aria-expanded={!isTucked}
          onPointerDown={(e) => { wasDragged.current = false; dragStart.current = pointIn(quarter, e).x; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerUp={(e) => {
            const moved = dragStart.current === null ? 0 : (pointIn(quarter, e).x - dragStart.current) * outwards;
            dragStart.current = null;
            wasDragged.current = Math.abs(moved) > DRAG_PX;
            if (wasDragged.current) onTuck(moved > 0);
          }}
          onPointerCancel={() => { dragStart.current = null; }}
          // Not before the click: the tab gone, it would fall on the country behind
          onClick={() => { if (!wasDragged.current) onTuck(!isTucked); }}
        >
          {tab}
          <TabIcon size={16} aria-hidden="true" />
        </button>
      )}
      <section
        ref={ref}
        tabIndex={-1}
        data-turns={isBeside ? undefined : ''}
        aria-label={label}
        className={cn(
          'lg:hidden absolute flex flex-col overflow-hidden !outline-none bg-surface animate-slide-in-up transition-[height,bottom,border-radius] duration-default motion-reduce:transition-none',
          isFull
            // Over the header, and on behind Safari's bar, where only its background goes
            ? 'z-[50] inset-x-0 pl-[var(--side-left)] pr-[var(--side-right)] bottom-[calc(-1*var(--map-under))] pt-[env(safe-area-inset-top,0px)] pb-[calc(var(--map-under)+max(0px,var(--bottom-clear)))]'
            : isLow
            // Over the buttons of the header: it has its own
            ? cn('inset-0 pt-1 rounded-xl border border-border-default shadow-lg !transition-[visibility] !duration-0 !animate-none', isAway && 'invisible !delay-[780ms]')
            : 'z-20 end-2 start-2 md:start-auto md:w-[360px] bottom-[calc(8px+var(--bottom-clear))] rounded-xl border border-border-default shadow-lg'
        )}
        style={isBeside ? undefined : {
          height: isFull ? 'calc(100% + var(--map-under))'
            : size === 'dial' ? `calc(100% - ${DIAL_ROOM}px - var(--curve, 0px) - var(--map-top) - var(--bottom-clear))`
            : `${share * 100}%`,
        }}
      >
        <button
          className="low:hidden h-[22px] flex-shrink-0 flex items-center justify-center touch-none"
          aria-label={ui(size === 'part' ? 'enlarge' : 'reduce', locale)}
          aria-expanded={size !== 'part'}
          onPointerDown={(e) => { dragStart.current = pointIn(quarter, e).y; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerUp={(e) => {
            const moved = dragStart.current === null ? 0 : pointIn(quarter, e).y - dragStart.current;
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
    </div>
  );
}
