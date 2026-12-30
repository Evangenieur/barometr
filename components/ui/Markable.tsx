'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { MotionContext } from '@/lib/motion';
import { circlePath } from '@/lib/marks';
import { cn } from '@/lib/utils/cn';
import type { ReactNode } from 'react';

interface Marks {
  marks: string[];
  /** The visitor is choosing what to circle */
  isPenOn: boolean;
  /** The circles wait for the map, so that they are drawn before the eyes of the visitor */
  isReady: boolean;
}

export const MarksContext = createContext<Marks>({ marks: [], isPenOn: false, isReady: false });

/** Widths are rounded up to this, in px: digits that turn do not make the circle tremble */
const WIDTH_STEP = 6;

function Circle({ id, isTight }: { id: string; isTight: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { playing } = useContext(MotionContext);

  // While the years play, the circle only grows; it fits the figure again once they stop
  useLayoutEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    let widest = 0;
    const measure = () => {
      const width = Math.ceil(box.offsetWidth / WIDTH_STEP) * WIDTH_STEP;
      const height = box.offsetHeight;
      if (width === 0) return;
      widest = playing ? Math.max(widest, width) : width;
      setSize((prev) => {
        const next = { width: playing && prev ? Math.max(prev.width, widest) : widest, height };
        return prev && prev.width === next.width && prev.height === next.height ? prev : next;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [playing]);

  return (
    <svg
      ref={ref}
      className="absolute z-[1] top-0 left-1/2 -translate-x-1/2 overflow-visible pointer-events-none"
      width={size?.width ?? 0}
      height={size?.height ?? 0}
      aria-hidden="true"
    >
      {size && <path d={circlePath(id, size.width, size.height, isTight)} pathLength={1} className="hand-circle" strokeWidth={isTight ? 2 : 2.75} />}
    </svg>
  );
}

interface MarkableProps {
  id: string;
  /** In a row of the list: little room around it, and the row itself takes the tap */
  isRow?: boolean;
  /** Takes the size of its parent */
  fills?: boolean;
  className?: string;
  children?: ReactNode;
}

/** A figure that can be circled in red, as with a pen */
export function Markable({ id, isRow = false, fills = false, className, children }: MarkableProps) {
  const { marks, isPenOn, isReady } = useContext(MarksContext);
  const isMarked = marks.includes(id);
  return (
    <span
      className={cn('markable relative', fills ? 'block w-full h-full' : 'inline-block', className)}
      {...(isRow ? {} : { 'data-mark': id })}
      {...(isPenOn && !isRow ? { role: 'button', tabIndex: 0, 'aria-pressed': isMarked } : {})}
    >
      {children}
      {isMarked && isReady && <Circle id={id} isTight={isRow} />}
    </span>
  );
}
