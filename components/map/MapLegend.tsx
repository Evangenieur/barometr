import { BANDS, MAP_GRADIENT_CSS, WEATHER_CONFIG, BAND_COLORS } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { formatValue } from '@/lib/utils/format';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

interface MapLegendProps {
  /** What the map shows: "Santé", "Dette publique (% PIB)"… */
  title: string;
  /** Set when the map shows a raw indicator: the scale is then labelled in its unit */
  indicator?: IndicatorDefinition;
  /** Why the map has no past years to show */
  note?: string | undefined;
  locale: Locale;
}

/**
 * The colour always encodes the score, worst on the left. For an indicator, the ticks are the raw
 * values that earn 25, 50, 75 and 100 points, so they decrease when a lower value is better.
 */
export function MapLegend({ title, indicator, note, locale }: MapLegendProps) {
  const ticks: Array<{ at: number; label: string }> = indicator
    ? (() => {
        const { poor, fair, good, excellent } = indicator.thresholds;
        const bound = indicator.direction === 'higher_is_better' ? '≥ ' : '≤ ';
        return [
          { at: 25, label: formatValue(poor, locale) },
          { at: 50, label: formatValue(fair, locale) },
          { at: 75, label: formatValue(good, locale) },
          { at: 100, label: bound + formatValue(excellent, locale) },
        ];
      })()
    : [0, 20, 40, 60, 80, 100].map((v) => ({ at: v, label: String(v) }));

  const unit = indicator ? t(indicator.unitLabel, locale) : ui('score100', locale);
  const worst = WEATHER_CONFIG[BANDS[0]!.band].label[locale];
  const best = WEATHER_CONFIG[BANDS[BANDS.length - 1]!.band].label[locale];

  return (
    <section
      className="w-[264px] max-w-[calc(100vw-96px)] bg-surface/95 border border-border-subtle rounded-lg px-4 py-3 shadow-md"
      aria-label={ui('mapLegend', locale)}
    >
      <h2 className="text-sm font-semibold text-text-primary leading-snug">{title}</h2>
      {!title.includes(unit) && <p className="text-xs text-text-muted">{unit}</p>}

      <div className="h-[8px] rounded-sm mt-2.5" style={{ background: MAP_GRADIENT_CSS }} aria-hidden="true" />
      <div className="relative h-[18px] text-2xs text-text-secondary tabular-nums">
        {ticks.map(({ at, label }) => (
          <span
            key={at}
            className="absolute top-0 flex flex-col"
            style={{
              left: `${at}%`,
              transform: `translateX(${at === 0 ? '0' : at === 100 ? '-100%' : '-50%'})`,
              alignItems: at === 0 ? 'flex-start' : at === 100 ? 'flex-end' : 'center',
            }}
          >
            <span className="w-px h-[4px] bg-text-muted" aria-hidden="true" />
            <span className="whitespace-nowrap leading-[14px]">{label}</span>
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between text-2xs text-text-muted mt-1">
        <span>{worst}</span>
        <span className="flex items-center gap-1.5">
          <span className="w-[10px] h-[10px] rounded-[2px] border border-border-strong" style={{ backgroundColor: BAND_COLORS.nodata }} aria-hidden="true" />
          {ui('noData', locale)}
        </span>
        <span>{best}</span>
      </div>
      {note && <p className="text-2xs text-text-muted mt-1">{note}</p>}
    </section>
  );
}
