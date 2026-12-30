'use client';

import { useState } from 'react';
import { BANDS, BAND_COLORS, WEATHER_CONFIG } from '@/lib/scoring';
import { formatPercent } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { Locale, ScoreDistribution } from '@/lib/domains/types';
import { cn } from '@/lib/utils/cn';

interface DistributionBarProps {
  distribution: ScoreDistribution;
  total: number;
  locale: Locale;
}

/** How many countries fall in each weather band, worst to best like the map legend */
export function DistributionBar({ distribution, total, locale }: DistributionBarProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  return (
    <div dir="ltr" onMouseLeave={() => setHovered(null)}>
      <div className="flex h-[10px] gap-[2px]" aria-hidden="true">
        {BANDS.map(({ band }) => {
          const count = distribution[band];
          if (count === 0) return null;
          return (
            <div
              key={band}
              className="first:rounded-s-sm last:rounded-e-sm transition-opacity duration-100"
              style={{
                flexGrow: count,
                flexBasis: 0,
                minWidth: 3,
                backgroundColor: BAND_COLORS[band],
                opacity: hovered && hovered !== band ? 0.3 : 1,
              }}
              onMouseEnter={() => setHovered(band)}
            />
          );
        })}
      </div>

      <dl className="grid grid-cols-5 gap-1 mt-3">
        {BANDS.map(({ band }) => {
          const count = distribution[band];
          return (
            <div
              key={band}
              className={cn('flex flex-col min-w-0 transition-opacity duration-100', hovered && hovered !== band && 'opacity-40')}
              onMouseEnter={() => setHovered(band)}
              title={`${ui('nCountries', locale, { n: count })} · ${formatPercent(pct(count), locale)}`}
            >
              <dt className="order-2 text-2xs text-text-muted truncate">{t(WEATHER_CONFIG[band].label, locale)}</dt>
              <dd className="order-1 flex items-center gap-1.5 text-sm font-semibold text-text-primary tabular-nums">
                <span className="w-2 h-2 rounded-[2px] flex-shrink-0" style={{ backgroundColor: BAND_COLORS[band] }} aria-hidden="true" />
                {count}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
