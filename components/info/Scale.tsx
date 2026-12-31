import { MAP_GRADIENT_CSS, NEUTRAL_GRADIENT_CSS } from '@/lib/scoring';
import { formatValue } from '@/lib/utils/format';
import type { ReactNode } from 'react';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

interface ScaleProps {
  indicator: IndicatorDefinition;
  /** Score of the figure pointed at, and what to write above it */
  at: number | null;
  children?: ReactNode;
  locale: Locale;
}

/** The colours of the map, with the figures that earn 25, 50, 75 and 100 points, and one figure placed on them */
export function Scale({ indicator, at, children, locale }: ScaleProps) {
  const { poor, fair, good, excellent } = indicator.thresholds;
  const bound = indicator.direction === 'higher_is_better' ? '≥ ' : '≤ ';
  const ticks = [
    { x: 25, label: formatValue(poor, locale) },
    { x: 50, label: formatValue(fair, locale) },
    { x: 75, label: formatValue(good, locale) },
    { x: 100, label: bound + formatValue(excellent, locale) },
  ];
  return (
    // Left to right in every language, like the legend of the map
    <div dir="ltr" className="text-2xs text-text-secondary tabular-nums">
      {at !== null && (
        <div className="relative h-[30px]">
          <span
            className="absolute top-0 whitespace-nowrap text-xs text-text-primary flex items-center gap-1.5"
            style={{ left: `${at}%`, transform: `translateX(-${at}%)` }}
          >
            {children}
          </span>
          <span className="absolute bottom-[2px] w-[2px] h-[7px] -ms-px rounded-full bg-text-primary" style={{ left: `clamp(1px, ${at}%, 100% - 1px)` }} aria-hidden="true" />
        </div>
      )}
      <div className="h-[8px] rounded-sm" style={{ background: indicator.neutral ? NEUTRAL_GRADIENT_CSS : MAP_GRADIENT_CSS }} aria-hidden="true" />
      <div className="relative h-[20px]">
        {ticks.map(({ x, label }) => (
          <span key={x} className="absolute top-[4px] whitespace-nowrap" style={{ left: `${x}%`, transform: `translateX(${x === 100 ? '-100%' : '-50%'})` }}>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
