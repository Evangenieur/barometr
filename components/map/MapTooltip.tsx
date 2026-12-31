'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flag } from '@/components/ui/Flag';
import { RankText } from '@/components/ui/RankText';
import { WeatherBadge } from '@/components/ui/WeatherBadge';
import { t, ui } from '@/lib/utils/i18n';
import { formatValue } from '@/lib/utils/format';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

interface MapTooltipProps {
  /** Pointer position in the viewport */
  x: number;
  y: number;
  countryName: string;
  countryCode: string;
  score: number;
  rank: number;
  totalRanked: number;
  isTied: boolean;
  rawValue?: number | undefined;
  /** Year of the figure, when the map shows a past one */
  year?: number | undefined;
  indicator?: IndicatorDefinition | undefined;
  locale: Locale;
}

const OFFSET = 14;
const MARGIN = 8;

export function MapTooltip({ x, y, countryName, countryCode, score, rank, totalRanked, isTied, rawValue, year, indicator, locale }: MapTooltipProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x + OFFSET, top: y + OFFSET });

  // Flip to the other side of the pointer rather than leave the viewport
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      left: x + OFFSET + width + MARGIN > window.innerWidth ? x - OFFSET - width : x + OFFSET,
      top: y + OFFSET + height + MARGIN > window.innerHeight ? y - OFFSET - height : y + OFFSET,
    });
  }, [x, y, countryCode]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={ref}
      className="fixed z-[999] pointer-events-none select-none bg-overlay border border-border-strong rounded-lg shadow-lg px-3 py-2.5 min-w-[168px] max-w-[260px]"
      style={pos}
    >
      <div className="flex items-center gap-2 mb-1.5">
        {!countryCode.startsWith('X') && countryCode !== '-99' && <Flag code={countryCode} />}
        <span className="text-sm font-semibold text-text-primary truncate">{countryName}</span>
      </div>

      {score === -1 ? (
        <span className="text-xs text-text-secondary">{ui('noData', locale)}</span>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-4">
            {indicator && rawValue !== undefined ? (
              <span className="text-lg text-text-primary tabular-nums">
                {formatValue(rawValue, locale)} <span className="text-xs font-normal text-text-secondary">{t(indicator.unitLabel, locale)}</span>
              </span>
            ) : (
              <span dir="ltr" className="text-lg text-text-primary tabular-nums">
                {score}<span className="text-xs font-normal text-text-muted"> /100</span>
              </span>
            )}
            {!indicator?.neutral && <WeatherBadge score={score} locale={locale} className="self-center" />}
          </div>
          {year !== undefined && <p className="text-xs text-text-muted tabular-nums mt-0.5">{year}</p>}
          {rank > 0 && (
            <p className="text-xs text-text-muted tabular-nums mt-0.5">
              <RankText rank={rank} total={totalRanked} locale={locale} />{isTied && ` · ${ui('tied', locale)}`}
            </p>
          )}
        </>
      )}
    </div>,
    document.body
  );
}
