import type { IndicatorDefinition, SourceLocale } from '@/lib/domains/types';

/**
 * Piecewise-linear interpolation.
 * stops must be sorted ascending by x value.
 */
function piecewiseLinear(x: number, stops: Array<[number, number]>): number {
  if (stops.length === 0) return 0;
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (first === undefined || last === undefined) return 0;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];

  for (let i = 0; i < stops.length - 1; i++) {
    const s0 = stops[i];
    const s1 = stops[i + 1];
    if (s0 === undefined || s1 === undefined) continue;
    if (x >= s0[0] && x <= s1[0]) {
      const range = s1[0] - s0[0];
      if (range === 0) return s0[1];
      const t = (x - s0[0]) / range;
      return s0[1] + t * (s1[1] - s0[1]);
    }
  }
  return 0;
}

/**
 * Converts a raw indicator value to a 0–100 score.
 *
 * For higher_is_better: stops are [min→0, poor→25, fair→50, good→75, excellent→100, max→100]
 * For lower_is_better:  stops are [min→100, excellent→100, good→75, fair→50, poor→25, max→0]
 *
 * Thresholds for lower_is_better must satisfy: excellent < good < fair < poor
 */
export function computeScore(rawValue: number, indicator: IndicatorDefinition): number {
  const { direction, thresholds, minValue, maxValue } = indicator;
  const clamped = Math.max(minValue, Math.min(maxValue, rawValue));

  let score: number;

  if (direction === 'higher_is_better') {
    const stops: Array<[number, number]> = [
      [minValue, 0],
      [thresholds.poor, 25],
      [thresholds.fair, 50],
      [thresholds.good, 75],
      [thresholds.excellent, 100],
      [maxValue, 100],
    ];
    score = piecewiseLinear(clamped, stops);
  } else {
    // lower_is_better: excellent < good < fair < poor (in value terms)
    const stops: Array<[number, number]> = [
      [minValue, 100],
      [thresholds.excellent, 100],
      [thresholds.good, 75],
      [thresholds.fair, 50],
      [thresholds.poor, 25],
      [maxValue, 0],
    ];
    score = piecewiseLinear(clamped, stops);
  }

  return Math.round(Math.max(0, Math.min(100, score)));
}

// ─── Score → weather band ─────────────────────────────────────────────────────

export type WeatherBand = 'excellent' | 'good' | 'fair' | 'poor' | 'critical' | 'nodata';

export function getWeatherBand(score: number): WeatherBand {
  if (score === -1) return 'nodata';
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  if (score >= 20) return 'poor';
  return 'critical';
}

/**
 * Band colours — the single source used by the map, the legend and the panels.
 * Red → amber → yellow → sea green → deep green, stepped so that neighbours stay
 * distinguishable with red-green colour blindness (ΔE ≥ 9).
 * Keep `score-*` in tailwind.config.ts in sync.
 */
export const BAND_COLORS: Record<WeatherBand, string> = {
  excellent: '#129E84',
  good:      '#7ACB9C',
  fair:      '#F0CB57',
  poor:      '#F0863A',
  critical:  '#DB3F49',
  nodata:    '#1E2A37',
};

/** Bands from worst to best, with their score range */
export const BANDS: ReadonlyArray<{ band: Exclude<WeatherBand, 'nodata'>; min: number; max: number }> = [
  { band: 'critical',  min: 0,  max: 20  },
  { band: 'poor',      min: 20, max: 40  },
  { band: 'fair',      min: 40, max: 60  },
  { band: 'good',      min: 60, max: 80  },
  { band: 'excellent', min: 80, max: 100 },
];

export const WEATHER_CONFIG: Record<WeatherBand, { color: string; label: Record<SourceLocale, string> }> = {
  excellent: { color: BAND_COLORS.excellent, label: { fr: 'Excellent',    en: 'Excellent', es: 'Excelente' } },
  good:      { color: BAND_COLORS.good,      label: { fr: 'Bon',          en: 'Good',      es: 'Bueno'     } },
  fair:      { color: BAND_COLORS.fair,      label: { fr: 'Passable',     en: 'Fair',      es: 'Regular'   } },
  poor:      { color: BAND_COLORS.poor,      label: { fr: 'Faible',       en: 'Poor',      es: 'Bajo'      } },
  critical:  { color: BAND_COLORS.critical,  label: { fr: 'Critique',     en: 'Critical',  es: 'Crítico'   } },
  nodata:    { color: BAND_COLORS.nodata,    label: { fr: 'Sans données', en: 'No data',   es: 'Sin datos' } },
};

export function getScoreColor(score: number): string {
  return WEATHER_CONFIG[getWeatherBand(score)].color;
}

/**
 * Continuous scale for the map: each band colour sits at the middle of its band,
 * so a country reads as the same colour on the map and in the panels.
 */
export const MAP_COLOR_STOPS: ReadonlyArray<readonly [score: number, color: string]> = [
  [0,   BAND_COLORS.critical],
  [10,  BAND_COLORS.critical],
  [30,  BAND_COLORS.poor],
  [50,  BAND_COLORS.fair],
  [70,  BAND_COLORS.good],
  [90,  BAND_COLORS.excellent],
  [100, BAND_COLORS.excellent],
];

/** The map scale as a CSS gradient, worst on the left */
export const MAP_GRADIENT_CSS = `linear-gradient(to right, ${MAP_COLOR_STOPS.map(([v, c]) => `${c} ${v}%`).join(', ')})`;
