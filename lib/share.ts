/**
 * What a shared link announces: the view held in the URL, described with the site's own figures.
 * The texts of its language must be there first: await loadCatalog(readLocale(lang) ?? 'fr').
 * Ids that the site does not know are ignored, and no text is taken from the URL.
 */
import {
  AGGREGATE_DATA,
  computeDomainStats,
  computeGlobalStats,
  computeIndicatorStats,
  computeScoreMap,
  getCountryRank,
  getRankedCountries,
} from '@/lib/aggregate';
import { getDomain, isNeutral } from '@/lib/domains/registry';
import { GLOBAL_PAST, buildGlobalSeries, loadFrames, setSeriesReader } from '@/lib/history';
import type { HistoryFrame } from '@/lib/history';
import { MARK_SEPARATOR, markOfView, readMarks } from '@/lib/marks';
import { ensureMix, markMember } from '@/lib/mix';
import { CARD_PARAM, readCard } from '@/lib/share-params';
import { readSeries } from '@/lib/series-reader';
import { WEATHER_CONFIG, getWeatherBand } from '@/lib/scoring';
import { isTied } from '@/lib/standing';
import type { Position } from '@/lib/standing';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { countryName } from '@/lib/utils/countries';
import { formatPeriod, formatValue, ordinalSuffix } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { CountryAggregate, DomainDefinition, IndicatorDefinition, Locale } from '@/lib/domains/types';

export type ShareParams = Record<string, string | string[] | undefined>;

/** A figure circled in the country panel, other than those of the view itself */
export interface CircledFigure {
  id: string;
  label: string;
  /** Its place, or its value as a text */
  figure: Position | string;
}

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
  /** With its unit: out of 100, or in the unit of a figure that is neither good nor bad */
  averageText: string;
  /** The view shows such a figure: blue scale, no score */
  isNeutral: boolean;
  /** Countries that have a figure */
  total: number;
  /** What the figures rest on: their years, or the domains behind a past global score */
  basis: string | null;
  country: {
    code: string;
    name: string;
    /** null: too few figures for a score, or a figure that is neither good nor bad */
    score: number | null;
    rank: number | null;
    /** Other countries share this rank */
    isTied: boolean;
    /** Raw figure of an indicator, with its unit */
    value: string | null;
    provisional: boolean;
    /** At least one figure for the view, even if they are too few for a score */
    hasFigures: boolean;
    /** Figures of the view circled in red */
    circled: Array<'rank' | 'value' | 'score'>;
    /** The others, as many as the image can hold, the last ones circled first to stay */
    others: CircledFigure[];
    /** As in the address, for the image */
    marks: string[];
    showsValues: boolean;
  } | null;
  /** First countries of the ranking; empty when too many share the first place */
  top: Array<{ code: string; name: string; rank: number; score: number; value: string | null }>;
}

const TOP = 3;
const MAX_CIRCLED = 4;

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

/** What the panel shows in the row of this mark */
async function readCircled(mark: string, agg: CountryAggregate, year: string | undefined, showsValues: boolean, locale: Locale): Promise<CircledFigure | null> {
  const member = markMember(mark);
  if (!member) return null;
  const { domain, indicator } = member;
  const [domainId, indicatorId] = [domain?.id ?? null, indicator?.id ?? null];
  const past = await readPast(year, domainId, indicatorId);
  const label = indicator ? t(indicator.label, locale) : domain ? t(domain.label, locale) : ui('globalScore', locale);
  if (!showsValues) {
    const position = getCountryRank(agg.geoCode, domainId, indicatorId, past ?? undefined);
    return position && { id: mark, label, figure: position };
  }
  if (indicator) {
    const value = past ? past.rawValues[agg.geoCode] : agg.rawValues[indicator.id];
    return value === undefined ? null : { id: mark, label, figure: withUnit(value, indicator, locale) };
  }
  const score = past ? past.scores[agg.geoCode] ?? -1 : scoreOf(agg, domain ?? undefined) ?? -1;
  return score === -1 ? null : { id: mark, label, figure: `${score}/100` };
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

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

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

  // Without a score, the average is the one of the figures
  const neutral = isNeutral(indicatorId);
  const figures = ranked.flatMap((c) => c.rawValue ?? []);
  const averageText = neutral && indicator
    ? withUnit(oneDecimal(figures.reduce((sum, value) => sum + value, 0) / figures.length), indicator, locale)
    : `${average ?? 0}/100`;

  const card = readCard(get(CARD_PARAM));
  // The card speaks for the view that has no country
  const { marks, showsValues } = get('country') === undefined ? card : { marks: readMarks(get('mark') ?? null), showsValues: get('show') === 'value' };
  const countryCode = get('country') ?? card.country;
  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === countryCode);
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
  const own = markOfView(domainId, indicatorId);
  const circled = new Set(marks.flatMap((mark) =>
    mark === 'rank' || mark === 'value' || mark === 'score' ? mark
    : mark !== own ? []
    : !showsValues ? 'rank' : indicator ? 'value' : 'score'));
  const others = !aggregate ? [] : (await Promise.all(
    marks.filter((mark) => mark !== own).map((mark) => readCircled(mark, aggregate, get('year'), showsValues, locale))
  )).flatMap((figure) => figure ?? []).slice(-MAX_CIRCLED);
  const position = aggregate ? getCountryRank(aggregate.geoCode, domainId, indicatorId, past ?? undefined) : null;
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
    averageText,
    isNeutral: neutral,
    total: ranked.length,
    basis,
    country: aggregate
      ? {
          code: aggregate.geoCode,
          name: countryName(aggregate.geoCode, aggregate.geoName, locale),
          score: neutral ? null : past ? (pastScore === -1 ? null : pastScore) : scoreOf(aggregate, domain, indicator),
          rank: position?.rank ?? null,
          isTied: isTied(position),
          value: rawValue !== undefined && indicator ? withUnit(rawValue, indicator, locale) : null,
          provisional: !past && indicator !== undefined && aggregate.provisional.includes(indicator.id),
          hasFigures: !past && (ids ?? Object.keys(aggregate.rawValues)).some((id) => aggregate.rawValues[id] !== undefined),
          circled: [...circled],
          others,
          marks,
          showsValues,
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
  const { locale, label, country, total, basis, averageText, top } = view;
  const colon = localeInfo(locale).colon;
  const observatory = `Barometr, ${ui('observatory', locale).toLowerCase()}`;
  const tie = (isShared: boolean) => (isShared ? ` (${ui('tied', locale)})` : '');
  const data = basis === null ? [] : [basis];

  if (country) {
    const rank = country.rank === null
      ? missingLabel(view)
      : ui('rankOf', locale, { rank: `${country.rank}${ordinalSuffix(country.rank, locale)}`, total }) + tie(country.isTied);
    const score = country.score === null
      ? []
      : [`${ui('score', locale)} ${country.score}/100 (${t(WEATHER_CONFIG[getWeatherBand(country.score)].label, locale)})`];
    const value = country.value === null
      ? []
      : [country.value + (country.provisional ? ` (${ui('provisional', locale)})` : '')];
    const circled = country.others.map(({ label: name, figure }) =>
      `${name}${colon}${typeof figure === 'string' ? figure : `${figure.rank}${ordinalSuffix(figure.rank, locale)}/${figure.total}${tie(isTied(figure))}`}`);
    // A circled value is the news, the rank comes after it
    const isValueFirst = value.length > 0 && country.circled.includes('value') && !country.circled.includes('rank');
    return {
      title: `${country.name} · ${label}${colon}${isValueFirst ? value[0] : rank}`,
      description: [...circled, ...(isValueFirst ? [rank] : value), ...score, ...data, observatory].join(' · '),
    };
  }

  const leaders = top.map((c) => `${c.rank}. ${c.name}`).join(', ');
  return {
    title: `${label}${colon}${ui('nCountriesRanked', locale, { n: total })}`,
    description: [
      ...(leaders ? [leaders] : []),
      `${ui('worldAvg', locale)} ${averageText}`,
      ...data,
      observatory,
    ].join(' · '),
  };
}

/** Address of the image for a view; only the parameters that change it are kept */
export function shareImagePath({ locale, domainId, indicatorId, year, country }: ShareView): string {
  const params = new URLSearchParams();
  if (country) {
    params.set('country', country.code);
    if (country.marks.length > 0) {
      params.set('mark', country.marks.join(MARK_SEPARATOR));
      if (country.showsValues) params.set('show', 'value');
    }
  }
  if (domainId !== null) params.set('domain', domainId);
  if (indicatorId !== null) params.set('indicator', indicatorId);
  if (year !== null) params.set('year', String(year));
  if (locale !== 'fr') params.set('lang', locale);
  const query = params.toString();
  return `/og/${query ? `?${query}` : ''}`;
}
