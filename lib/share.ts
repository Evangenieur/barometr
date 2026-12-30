/**
 * What a shared link announces: the view held in the URL, described with the site's own figures.
 * Ids that the site does not know are ignored, and no text is taken from the URL.
 */
import {
  AGGREGATE_DATA,
  computeDomainStats,
  computeGlobalStats,
  computeIndicatorStats,
  getCountryRank,
  getRankedCountries,
} from '@/lib/aggregate';
import { getDomain } from '@/lib/domains/registry';
import { WEATHER_CONFIG, getWeatherBand } from '@/lib/scoring';
import { formatPeriod, formatValue, ordinalSuffix } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { CountryAggregate, DomainDefinition, IndicatorDefinition, Locale } from '@/lib/domains/types';

export type ShareParams = Record<string, string | string[] | undefined>;

export interface ShareView {
  locale: Locale;
  /** Indicator, domain or global score */
  label: string;
  /** Domain of the indicator shown */
  context: string | null;
  domainId: string | null;
  indicatorId: string | null;
  /** World average score */
  average: number;
  /** Countries that have a figure */
  total: number;
  /** Period of the figures shown: '2026', 'déc. 2026', '2021–2026' */
  period: string | null;
  country: {
    code: string;
    name: string;
    /** null: too few figures for a score */
    score: number | null;
    rank: number | null;
    /** Raw figure of an indicator, with its unit */
    value: string | null;
    provisional: boolean;
    /** At least one figure for the view, even if they are too few for a score */
    hasFigures: boolean;
  } | null;
  /** First countries of the ranking; empty when too many share the first place */
  top: Array<{ code: string; name: string; rank: number; score: number; value: string | null }>;
}

const COLON: Record<Locale, string> = { fr: ' : ', en: ': ', es: ': ' };
const TOP = 3;
/** Their long names are administrative ('R.A.S. chinoise de Hong Kong') */
const SHORT_NAMES = new Set(['HK', 'MO', 'PS']);

function countryName(code: string, fallback: string, locale: Locale): string {
  const style = SHORT_NAMES.has(code) ? 'short' : 'long';
  return new Intl.DisplayNames(locale, { type: 'region', style, fallback: 'none' }).of(code) ?? fallback;
}

/** '2026', 'déc. 2026', or '2021–2026' when the figures date from several years */
function periodRange(periods: string[], locale: Locale): string | null {
  const sorted = [...periods].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === undefined || last === undefined) return null;
  if (first === last) return formatPeriod(first, locale);
  const [from, to] = [first.slice(0, 4), last.slice(0, 4)];
  return from === to ? from : `${from}–${to}`;
}

const periodsOf = (agg: CountryAggregate, ids: string[] | null): string[] =>
  (ids ?? Object.keys(agg.rawYears)).flatMap((id) => {
    const period = agg.rawMonths[id] ?? agg.rawYears[id];
    return period === undefined ? [] : [String(period)];
  });

const withUnit = (value: number, indicator: IndicatorDefinition, locale: Locale) =>
  `${formatValue(value, locale)} ${t(indicator.unitLabel, locale)}`;

function scoreOf(agg: CountryAggregate, domain?: DomainDefinition, indicator?: IndicatorDefinition): number | null {
  if (indicator) return agg.indicatorScores[indicator.id] ?? null;
  if (domain) return agg.domainScores[domain.id] ?? null;
  return agg.globalScore === -1 ? null : agg.globalScore;
}

export function readShareView(params: ShareParams): ShareView {
  const get = (key: string) => (typeof params[key] === 'string' ? params[key] : undefined);
  const lang = get('lang');
  const locale: Locale = lang === 'en' || lang === 'es' ? lang : 'fr';
  const domain = getDomain(get('domain') ?? '')?.definition;
  const indicator = domain?.indicators.find((i) => i.id === get('indicator'));
  const domainId = domain?.id ?? null;
  const indicatorId = indicator?.id ?? null;

  const ranked = getRankedCountries(domainId, indicatorId);
  const average = indicator
    ? computeIndicatorStats(indicator.id)?.avgScore
    : domain
    ? computeDomainStats(domain.id)?.avgScore
    : computeGlobalStats().worldAvgScore;

  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === get('country'));
  const ids = indicator ? [indicator.id] : domain ? domain.indicators.map((i) => i.id) : null;
  const rankedCodes = new Set(ranked.map((c) => c.geoCode));
  const periods = (aggregate ? [aggregate] : AGGREGATE_DATA.filter((a) => rankedCodes.has(a.geoCode)))
    .flatMap((a) => periodsOf(a, ids));

  const rawValue = aggregate && indicator ? aggregate.rawValues[indicator.id] : undefined;
  const isTopShared = ranked[TOP]?.rank === 1;

  return {
    locale,
    label: indicator ? t(indicator.label, locale) : domain ? t(domain.label, locale) : ui('globalScore', locale),
    context: indicator && domain ? t(domain.label, locale) : null,
    domainId,
    indicatorId,
    average: average ?? 0,
    total: ranked.length,
    period: periodRange(periods, locale),
    country: aggregate
      ? {
          code: aggregate.geoCode,
          name: countryName(aggregate.geoCode, aggregate.geoName, locale),
          score: scoreOf(aggregate, domain, indicator),
          rank: getCountryRank(aggregate.geoCode, domainId, indicatorId)?.rank ?? null,
          value: rawValue !== undefined && indicator ? withUnit(rawValue, indicator, locale) : null,
          provisional: indicator !== undefined && aggregate.provisional.includes(indicator.id),
          hasFigures: (ids ?? Object.keys(aggregate.rawValues)).some((id) => aggregate.rawValues[id] !== undefined),
        }
      : null,
    top: isTopShared
      ? []
      : ranked.slice(0, TOP).map((c) => ({
          code: c.geoCode,
          name: countryName(c.geoCode, c.geoName, locale),
          rank: c.rank,
          score: c.score,
          value: indicator && c.rawValue !== undefined ? withUnit(c.rawValue, indicator, locale) : null,
        })),
  };
}

/** Shown instead of a rank when a country has no score for the view */
export function missingLabel({ country, locale }: ShareView): string {
  return ui(country?.hasFigures ? 'partialData' : 'noData', locale);
}

export function describeShareView(view: ShareView): { title: string; description: string } {
  const { locale, label, country, total, period, average, top } = view;
  const colon = COLON[locale];
  const observatory = `Barometr, ${ui('observatory', locale).toLowerCase()}`;
  const data = period === null ? [] : [`${ui('data', locale)} ${period}`];

  if (country) {
    const rank = country.rank === null
      ? missingLabel(view)
      : `${country.rank}${ordinalSuffix(country.rank, locale)} ${ui('of', locale)} ${total} ${ui('countries', locale)}`;
    const score = country.score === null
      ? []
      : [`${ui('score100', locale).split(' ')[0]} ${country.score}/100 (${WEATHER_CONFIG[getWeatherBand(country.score)].label[locale]})`];
    const value = country.value === null
      ? []
      : [country.value + (country.provisional ? ` (${ui('provisional', locale)})` : '')];
    return {
      title: `${country.name} · ${label}${colon}${rank}`,
      description: [...value, ...score, ...data, observatory].join(' · '),
    };
  }

  const leaders = top.map((c) => `${c.rank}. ${c.name}`).join(', ');
  return {
    title: `${label}${colon}${total} ${ui('countriesRanked', locale)}`,
    description: [
      ...(leaders ? [leaders] : []),
      `${ui('worldAvg', locale)} ${average}/100`,
      ...data,
      observatory,
    ].join(' · '),
  };
}

/** Address of the image for a view; only the parameters that change it are kept */
export function shareImagePath({ locale, domainId, indicatorId, country }: ShareView): string {
  const params = new URLSearchParams();
  if (country) params.set('country', country.code);
  if (domainId !== null) params.set('domain', domainId);
  if (indicatorId !== null) params.set('indicator', indicatorId);
  if (locale !== 'fr') params.set('lang', locale);
  const query = params.toString();
  return `/og/${query ? `?${query}` : ''}`;
}
