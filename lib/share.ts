/**
 * What a shared link announces: the view held in the URL, described with the site's own figures.
 * The texts of its language must be there first: await loadCatalog(readLocale(lang) ?? 'fr').
 * Ids that the site does not know are ignored, and no text is taken from the URL.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AGGREGATE_DATA,
  computeDomainStats,
  computeGlobalStats,
  computeIndicatorStats,
  computeScoreMap,
  getRankedCountries,
} from '@/lib/aggregate';
import { getDomain } from '@/lib/domains/registry';
import { GLOBAL_PAST, buildGlobalSeries, loadFrames, setSeriesReader } from '@/lib/history';
import type { HistoryFrame, SeriesFile } from '@/lib/history';
import { ensureMix } from '@/lib/mix';
import { WEATHER_CONFIG, getWeatherBand } from '@/lib/scoring';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { countryName } from '@/lib/utils/countries';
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
  /** Year in the link, when it is not the latest */
  year: number | null;
  /** Score of each country, -1 without data */
  scores: Record<string, number>;
  /** World average score */
  average: number;
  /** Countries that have a figure */
  total: number;
  /** What the figures rest on: their years, or the domains behind a past global score */
  basis: string | null;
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

const TOP = 3;

const readSeries = (id: string) => JSON.parse(readFileSync(join(process.cwd(), `public/history/${id}.json`), 'utf8')) as SeriesFile;
setSeriesReader(async (id) => (id === 'global' ? buildGlobalSeries(readSeries) : readSeries(id)));

/** Figures of the year in the link; null for the latest year, an unknown one, or a view without a past */
async function readPast(year: string | undefined, domainId: string | null, indicatorId: string | null): Promise<HistoryFrame | null> {
  if (year === undefined || !/^\d{4}$/.test(year)) return null;
  try {
    return (await loadFrames(domainId, indicatorId)).slice(0, -1).find((frame) => frame.year === Number(year)) ?? null;
  } catch {
    return null; // the link still shows the latest figures
  }
}

function averageScore(scores: Record<string, number>): number {
  const known = Object.values(scores).filter((score) => score !== -1);
  return Math.round(known.reduce((sum, score) => sum + score, 0) / known.length);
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

export async function readShareView(params: ShareParams): Promise<ShareView> {
  const get = (key: string) => (typeof params[key] === 'string' ? params[key] : undefined);
  const locale = readLocale(get('lang')) ?? 'fr';
  ensureMix(get('domain'));
  const domain = getDomain(get('domain') ?? '')?.definition;
  const indicator = domain?.indicators.find((i) => i.id === get('indicator'));
  const domainId = domain?.id ?? null;
  const indicatorId = indicator?.id ?? null;

  const past = await readPast(get('year'), domainId, indicatorId);

  const ranked = getRankedCountries(domainId, indicatorId, past ?? undefined);
  const average = past
    ? averageScore(past.scores)
    : indicator
    ? computeIndicatorStats(indicator.id)?.avgScore
    : domain
    ? computeDomainStats(domain.id)?.avgScore
    : computeGlobalStats().worldAvgScore;

  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === get('country'));
  const ids = indicator ? [indicator.id] : domain ? domain.indicators.map((i) => i.id) : null;
  const rankedCodes = new Set(ranked.map((c) => c.geoCode));
  const shown = aggregate ? [aggregate] : AGGREGATE_DATA.filter((a) => rankedCodes.has(a.geoCode));
  const periods = past
    ? shown.flatMap((a) => (past.valueYears[a.geoCode] === undefined ? [] : [String(past.valueYears[a.geoCode])]))
    : shown.flatMap((a) => periodsOf(a, ids));
  const period = periodRange(periods, locale);
  // Said by the label already when it is the year of the link
  const shownPeriod = past && period === String(past.year) ? null : period;
  const basis = past && domainId === null
    ? ui('globalPast', locale, { n: GLOBAL_PAST.domains, year: GLOBAL_PAST.from })
    : shownPeriod === null ? null : ui('dataYears', locale, { years: shownPeriod });
  const label = indicator ? t(indicator.label, locale) : domain ? t(domain.label, locale) : ui('globalScore', locale);

  const rawValue = !aggregate || !indicator ? undefined : past ? past.rawValues[aggregate.geoCode] : aggregate.rawValues[indicator.id];
  const pastScore = aggregate && past ? past.scores[aggregate.geoCode] ?? -1 : -1;
  const isTopShared = ranked[TOP]?.rank === 1;

  return {
    locale,
    label: past ? `${label} (${past.year})` : label,
    context: indicator && domain ? t(domain.label, locale) : null,
    domainId,
    indicatorId,
    year: past?.year ?? null,
    scores: past?.scores ?? computeScoreMap(domainId, indicatorId),
    average: average ?? 0,
    total: ranked.length,
    basis,
    country: aggregate
      ? {
          code: aggregate.geoCode,
          name: countryName(aggregate.geoCode, aggregate.geoName, locale),
          score: past ? (pastScore === -1 ? null : pastScore) : scoreOf(aggregate, domain, indicator),
          rank: ranked.find((c) => c.geoCode === aggregate.geoCode)?.rank ?? null,
          value: rawValue !== undefined && indicator ? withUnit(rawValue, indicator, locale) : null,
          provisional: !past && indicator !== undefined && aggregate.provisional.includes(indicator.id),
          hasFigures: !past && (ids ?? Object.keys(aggregate.rawValues)).some((id) => aggregate.rawValues[id] !== undefined),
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
  const { locale, label, country, total, basis, average, top } = view;
  const colon = localeInfo(locale).colon;
  const observatory = `Barometr, ${ui('observatory', locale).toLowerCase()}`;
  const data = basis === null ? [] : [basis];

  if (country) {
    const rank = country.rank === null
      ? missingLabel(view)
      : ui('rankOf', locale, { rank: `${country.rank}${ordinalSuffix(country.rank, locale)}`, total });
    const score = country.score === null
      ? []
      : [`${ui('score', locale)} ${country.score}/100 (${t(WEATHER_CONFIG[getWeatherBand(country.score)].label, locale)})`];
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
    title: `${label}${colon}${ui('nCountriesRanked', locale, { n: total })}`,
    description: [
      ...(leaders ? [leaders] : []),
      `${ui('worldAvg', locale)} ${average}/100`,
      ...data,
      observatory,
    ].join(' · '),
  };
}

/** Address of the image for a view; only the parameters that change it are kept */
export function shareImagePath({ locale, domainId, indicatorId, year, country }: ShareView): string {
  const params = new URLSearchParams();
  if (country) params.set('country', country.code);
  if (domainId !== null) params.set('domain', domainId);
  if (indicatorId !== null) params.set('indicator', indicatorId);
  if (year !== null) params.set('year', String(year));
  if (locale !== 'fr') params.set('lang', locale);
  const query = params.toString();
  return `/og/${query ? `?${query}` : ''}`;
}
