import { BANDS, MAP_GRADIENT_CSS, NEUTRAL_GRADIENT_CSS, WEATHER_CONFIG } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { formatValue } from '@/lib/utils/format';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

interface MapLegendProps {
  /** What the map shows: "Santé", "Dette publique (% PIB)"… */
  title: string;
  /** Set when the map shows a raw indicator: the scale is then labelled in its unit */
  indicator?: IndicatorDefinition;
  /** Set when the colours follow the ranking: number of countries ranked */
  ranked: number | null;
  locale: Locale;
}

/** Along the scale, in % */
export function legendTicks(indicator: IndicatorDefinition | undefined, ranked: number | null, locale: Locale): Array<{ at: number; label: string }> {
  return ranked !== null
    ? [0, 25, 50, 75, 100].map((at) => ({ at, label: String(Math.round(ranked - ((ranked - 1) * at) / 100)) }))
    : indicator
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
}

/**
 * The colour always encodes the score, worst on the left. For an indicator, the ticks are the raw
 * values that earn 25, 50, 75 and 100 points, so they decrease when a lower value is better.
 */
export function MapLegend({ title, indicator, ranked, locale }: MapLegendProps) {
  const ticks = legendTicks(indicator, ranked, locale);

  const unit = ranked !== null ? ui('rank', locale) : indicator ? t(indicator.unitLabel, locale) : ui('score100', locale);
  const isNeutral = indicator?.neutral === true;
  const worst = isNeutral ? ui('lowest', locale) : t(WEATHER_CONFIG[BANDS[0]!.band].label, locale);
  const best = isNeutral ? ui('highest', locale) : t(WEATHER_CONFIG[BANDS[BANDS.length - 1]!.band].label, locale);

  return (
    <section
      className="w-[52vw] max-w-[232px]"
      aria-label={ui('mapLegend', locale)}
    >
      {/* The name of the view is read at the top of the screen */}
      <h2 className="sr-only">{title}</h2>
      <p className="text-xs text-text-secondary">{unit}</p>

      {/* A scale reads from left to right in every language, like the dial of the panels */}
      <div className="h-[8px] rounded-sm mt-2" style={{ background: isNeutral ? NEUTRAL_GRADIENT_CSS : MAP_GRADIENT_CSS }} aria-hidden="true" />
      <div dir="ltr" className="relative h-[18px] text-2xs text-text-secondary tabular-nums">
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
            <span className="w-px h-[4px] bg-text-secondary" aria-hidden="true" />
            <span className="whitespace-nowrap leading-[14px]">{label}</span>
          </span>
        ))}
      </div>

      <p className="sr-only">{worst} – {best}</p>
    </section>
  );
}
