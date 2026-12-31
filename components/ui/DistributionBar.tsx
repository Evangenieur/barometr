'use client';

import { useState } from 'react';
import { BANDS, BAND_COLORS, WEATHER_CONFIG, mapColor } from '@/lib/scoring';
import { formatPercent, formatValue } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { IndicatorDefinition, Locale, ScoreDistribution } from '@/lib/domains/types';
import { cn } from '@/lib/utils/cn';

interface Slice {
  id: string;
  label: string;
  color: string;
  count: number;
}

const bandSlices = (distribution: ScoreDistribution, locale: Locale): Slice[] =>
  BANDS.map(({ band }) => ({ id: band, label: t(WEATHER_CONFIG[band].label, locale), color: BAND_COLORS[band], count: distribution[band] }));

/** Of a figure that is neither good nor bad: between the marks of the legend, in the figure's unit */
export function valueSlices(values: number[], { thresholds: { poor, fair, good, excellent } }: IndicatorDefinition, locale: Locale): Slice[] {
  const bounds = [-Infinity, poor, fair, good, excellent, Infinity];
  const text = (v: number) => formatValue(v, locale);
  return bounds.slice(0, -1).map((from, i) => {
    const to = bounds[i + 1]!;
    return {
      id: String(i),
      label: from === -Infinity ? `< ${text(to)}` : to === Infinity ? `≥ ${text(from)}` : `${text(from)}–${text(to)}`,
      color: mapColor(i === 4 ? 100 : 12.5 + 25 * i, true),
      count: values.filter((v) => v >= from && v < to).length,
    };
  });
}

interface DistributionBarProps {
  distribution: ScoreDistribution;
  /** Instead of the weather bands */
  slices?: Slice[] | undefined;
  total: number;
  locale: Locale;
}

/** How many countries fall in each weather band, worst to best like the map legend */
export function DistributionBar({ distribution, slices: given, total, locale }: DistributionBarProps) {
  const slices = given ?? bandSlices(distribution, locale);
  const [hovered, setHovered] = useState<string | null>(null);
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  return (
    <div dir="ltr" onMouseLeave={() => setHovered(null)}>
      <div className="flex h-[10px] gap-[2px]" aria-hidden="true">
        {slices.map(({ id, label, color, count }) => {
          if (count === 0) return null;
          return (
            <div
              key={id}
              className="first:rounded-s-sm last:rounded-e-sm transition-opacity duration-100"
              style={{
                flexGrow: count,
                flexBasis: 0,
                minWidth: 3,
                backgroundColor: color,
                opacity: hovered && hovered !== id ? 0.3 : 1,
              }}
              onMouseEnter={() => setHovered(id)}
            />
          );
        })}
      </div>

      <dl className="grid grid-cols-5 gap-1 mt-3">
        {slices.map(({ id, label, color, count }) => {
          return (
            <div
              key={id}
              className={cn('flex flex-col min-w-0 transition-opacity duration-100', hovered && hovered !== id && 'opacity-40')}
              onMouseEnter={() => setHovered(id)}
              title={`${ui('nCountries', locale, { n: count })} · ${formatPercent(pct(count), locale)}`}
            >
              <dt className="order-2 text-2xs text-text-muted truncate">{label}</dt>
              <dd className="order-1 flex items-center gap-1.5 text-sm font-semibold text-text-primary tabular-nums">
                <span className="w-2 h-2 rounded-[2px] flex-shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
                {count}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
