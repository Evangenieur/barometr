/**
 * Past years of the map. The series are built by scripts/fetch-history.mjs and fetched when a map opens.
 *
 * Nothing is interpolated. A country without a figure for a year keeps its last one for `hold` years
 * (as long as the current map does) and is counted as such on screen, then goes back to "no data".
 *
 * A domain score is only computed for the countries that have, that year, every indicator behind their
 * current score: otherwise a colour could change because the data did, not the country.
 * The global score of past years rests on the same domains every year (GLOBAL_PAST), fewer than today's:
 * the two are never presented as one series.
 */
import historyIndex from '@/lib/data/history-index.json';
import { AGGREGATE_DATA, getCountryRank, getSoleIndicator } from '@/lib/aggregate';
import { computeScore } from '@/lib/scoring';
import { getAllDomains, getDomain, getDomainForIndicator } from '@/lib/domains/registry';
import { averageOfAll, getMix } from '@/lib/mix';
import type { MixMember } from '@/lib/mix';
import { t } from '@/lib/utils/i18n';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export type HistoryNote = 'yearlyMean' | 'currentPrices' | 'tenYearMean';

export interface SeriesInfo {
  from: number;
  to: number;
  hold: number;
  source: string;
  url: string;
  note?: HistoryNote;
}

export interface SeriesFile {
  years: number[];
  values: Record<string, Array<number | null>>;
}

export interface HistoryFrame {
  year: number;
  /** Every country of the site, -1 without data */
  scores: Record<string, number>;
  /** Of the indicator shown, or of the only one behind the domain shown; empty otherwise */
  rawValues: Record<string, number>;
  /** Year of each raw value, when the map shows an indicator */
  valueYears: Record<string, number>;
  countries: number;
  /** Countries shown with a figure from an earlier year */
  older: number;
}

const INDEX = historyIndex as Record<string, SeriesInfo>;

export function getSeriesInfo(indicatorId: string | null): SeriesInfo | undefined {
  return indicatorId === null ? undefined : INDEX[indicatorId];
}

const SOURCE_NAMES: Record<string, Record<'en' | 'es', string>> = {
  'Banque mondiale':       { en: 'World Bank',       es: 'Banco Mundial'       },
  'Banque mondiale (WGI)': { en: 'World Bank (WGI)', es: 'Banco Mundial (WGI)' },
  FMI:                     { en: 'IMF',              es: 'FMI'                 },
  OCDE:                    { en: 'OECD',             es: 'OCDE'                },
  'OCDE (PISA)':           { en: 'OECD (PISA)',      es: 'OCDE (PISA)'         },
  'Penn World Table, OCDE': { en: 'Penn World Table, OECD', es: 'Penn World Table, OCDE' },
  OMS:                     { en: 'WHO',              es: 'OMS'                 },
  ONU:                     { en: 'UN',               es: 'ONU'                 },
  PNUD:                    { en: 'UNDP',             es: 'PNUD'                },
  UICN:                    { en: 'IUCN',             es: 'UICN'                },
};

export function sourceRecord(source: string): Record<string, string> {
  return { fr: source, ...(SOURCE_NAMES[source] ?? { en: source.replace(' et ', ' and '), es: source.replace(' et ', ' y ') }) };
}

export const sourceName = (source: string, locale: Locale): string => t(sourceRecord(source), locale);

/** Figures of an average with a past: one without must not take the years away from the others */
function pastMembers(mix: MixMember[]): MixMember[] {
  return mix.filter(({ domain, indicator }) => hasHistory(domain?.id ?? null, indicator?.id ?? null));
}
/** How many of the averaged figures the past years rest on; null when it is all of them, or not an average */
export function pastShareOfMix(domainId: string | null): { past: number; all: number } | null {
  const mix = domainId === null ? undefined : getMix(domainId);
  const past = mix ? pastMembers(mix).length : 0;
  return mix && past > 0 && past < mix.length ? { past, all: mix.length } : null;
}

/** Indicators that make up the score of the view, the past one for an average */
function scoredIndicators(domainId: string): IndicatorDefinition[] {
  const all = getMix(domainId);
  const mix = all && pastMembers(all);
  if (mix) return [...new Set(mix.flatMap(({ domain, indicator }) => (indicator ? [indicator] : domain ? scoredIndicators(domain.id) : [])))];
  return getDomain(domainId)?.definition.indicators.filter((i) => i.weight > 0) ?? [];
}

export function hasHistory(domainId: string | null, indicatorId: string | null): boolean {
  if (indicatorId !== null) return INDEX[indicatorId] !== undefined;
  if (domainId === null) return true;
  const mix = getMix(domainId);
  if (mix) return pastMembers(mix).length > 0;
  const indicators = scoredIndicators(domainId);
  return indicators.length > 0 && indicators.every((i) => INDEX[i.id] !== undefined);
}

/** Years of the figures on the current map */
export function getCurrentYears(domainId: string | null, indicatorId: string | null): { from: number; to: number } | null {
  const ids = indicatorId !== null ? [indicatorId] : domainId !== null ? scoredIndicators(domainId).map((i) => i.id) : null;
  let from = Infinity;
  let to = -Infinity;
  for (const { rawYears } of AGGREGATE_DATA) {
    for (const year of ids ? ids.map((id) => rawYears[id]) : Object.values(rawYears)) {
      if (year === undefined) continue;
      from = Math.min(from, year);
      to = Math.max(to, year);
    }
  }
  return to === -Infinity ? null : { from, to };
}

// ─── Global score of past years ──────────────────────────────────────────────

/** Domains with a history that starts too late, or for too few countries: each would cost most of the map */
const SHORT_DOMAINS = [
  'commodities',        // food insecurity: 2015
  'water-biodiversity', // protected areas: 2013
  'education',          // PISA: some fifty countries in 2010
];

const GLOBAL_DOMAINS = getAllDomains()
  .filter(({ definition }) => definition.inGlobalScore !== false)
  .map(({ definition }) => definition.id);
const PAST_DOMAINS = GLOBAL_DOMAINS.filter((id) => hasHistory(id, null) && !SHORT_DOMAINS.includes(id));

export const GLOBAL_PAST = {
  /** First year with a score for more than half of today's countries, on every domain kept */
  from: 2010,
  domains: PAST_DOMAINS.length,
  allDomains: GLOBAL_DOMAINS.length,
};

/**
 * Same domains, same scales and, for a given country, same figures every year. As for the current score,
 * a country needs 60% of the domains. Written once, when the site is built (app/history/global.json).
 */
export function buildGlobalSeries(seriesOf: (id: string) => SeriesFile): SeriesFile {
  const last = Math.max(...PAST_DOMAINS.map(domainLastYear).filter((year) => year < getCurrentYears(null, null)!.to));
  const years = Array.from({ length: last - GLOBAL_PAST.from + 1 }, (_, i) => GLOBAL_PAST.from + i);
  const frames = years.map((year) => new Map(PAST_DOMAINS.map((id) => [id, pastDomainFrame(id, seriesOf, year)])));
  const values: SeriesFile['values'] = {};
  for (const { geoCode, globalScore, domainScores } of AGGREGATE_DATA) {
    const domains = PAST_DOMAINS.filter((id) => domainScores[id] !== undefined);
    if (globalScore === -1 || domains.length < Math.ceil(PAST_DOMAINS.length * 0.6)) continue;
    values[geoCode] = frames.map((frame) => {
      const scores = domains.map((id) => frame.get(id)!.scores[geoCode]!);
      return scores.includes(-1) ? null : Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    });
  }
  return { years, values };
}

/** Empty for a year it does not cover */
function pastGlobalFrame({ years, values }: SeriesFile, year: number): HistoryFrame {
  const frame = emptyFrame(year);
  const i = years.indexOf(year);
  for (const [geoCode, scores] of Object.entries(values)) {
    const score = scores[i];
    if (score === null || score === undefined) continue;
    frame.scores[geoCode] = score;
    frame.countries++;
  }
  return frame;
}

async function globalFrames(): Promise<HistoryFrame[]> {
  const series = await loadSeries('global');
  const past = series.years.map((year) => pastGlobalFrame(series, year));
  const current = emptyFrame(getCurrentYears(null, null)!.to);
  for (const { geoCode, globalScore } of AGGREGATE_DATA) {
    if (globalScore === -1) continue;
    current.scores[geoCode] = globalScore;
    current.countries++;
  }
  return [...past, current];
}

const files = new Map<string, Promise<SeriesFile>>();

/** A phone on the move loses a request now and then: two more tries, and none waits forever */
async function download<T = SeriesFile>(id: string, triesLeft = 2): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 25000);
  try {
    const res = await fetch(`${BASE_PATH}/history/${id}.json`, { signal: abort.signal });
    if (!res.ok) throw new Error(`${res.status} history/${id}.json`);
    return await (res.json() as Promise<T>);
  } catch (error) {
    if (triesLeft === 0) throw error;
  } finally {
    clearTimeout(timer);
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
  return download<T>(id, triesLeft - 1);
}

let readSeries: (id: string) => Promise<SeriesFile> = (id) => download(id);

/** The server has no address to fetch from: it reads the same files from its disk (lib/share.ts) */
export function setSeriesReader(read: (id: string) => Promise<SeriesFile>): void {
  readSeries = read;
}

function loadSeries(id: string): Promise<SeriesFile> {
  let file = files.get(id);
  if (!file) {
    file = readSeries(id);
    // A failed download is tried again the next time the map opens
    file.catch(() => files.delete(id));
    files.set(id, file);
  }
  return file;
}

/** Last figure published by that year, unless it is too old */
function valueAt(file: SeriesFile, code: string, year: number, hold: number): { value: number; year: number } | null {
  const values = file.values[code];
  if (!values) return null;
  for (let i = file.years.length - 1; i >= 0; i--) {
    const y = file.years[i]!;
    if (y > year) continue;
    if (year - y > hold) return null;
    const value = values[i];
    if (value !== null && value !== undefined) return { value, year: y };
  }
  return null;
}

function emptyFrame(year: number): HistoryFrame {
  const scores = Object.fromEntries(AGGREGATE_DATA.map((a) => [a.geoCode, -1]));
  return { year, scores, rawValues: {}, valueYears: {}, countries: 0, older: 0 };
}

/** One indicator, one year before its latest */
function pastIndicatorFrame(file: SeriesFile, indicator: IndicatorDefinition, year: number): HistoryFrame {
  const frame = emptyFrame(year);
  const { hold } = INDEX[indicator.id]!;
  for (const { geoCode } of AGGREGATE_DATA) {
    const found = valueAt(file, geoCode, year, hold);
    if (!found) continue;
    frame.scores[geoCode] = computeScore(found.value, indicator);
    frame.rawValues[geoCode] = found.value;
    frame.valueYears[geoCode] = found.year;
    frame.countries++;
    if (found.year < year) frame.older++;
  }
  return frame;
}

function currentIndicatorFrame(id: string, year: number): HistoryFrame {
  const frame = emptyFrame(year);
  for (const { geoCode, indicatorScores, rawValues, rawYears } of AGGREGATE_DATA) {
    const value = rawValues[id];
    if (value === undefined) continue;
    frame.scores[geoCode] = indicatorScores[id]!;
    frame.rawValues[geoCode] = value;
    frame.valueYears[geoCode] = rawYears[id]!;
    frame.countries++;
    if (rawYears[id]! < year) frame.older++;
  }
  return frame;
}

async function indicatorFrames(id: string): Promise<HistoryFrame[]> {
  const info = INDEX[id];
  const indicator = getDomainForIndicator(id)?.definition.indicators.find((i) => i.id === id);
  if (!info || !indicator) return [];
  const file = await loadSeries(id);
  return [
    ...file.years.filter((y) => y >= info.from && y < info.to).map((year) => pastIndicatorFrame(file, indicator, year)),
    // The animation ends on the map as it is without it
    currentIndicatorFrame(id, info.to),
  ];
}

function domainLastYear(domainId: string): number {
  // The latest map is the average of all of them, those without a past too
  const mix = getMix(domainId);
  const others = mix && pastShareOfMix(domainId)
    ? mix.map(({ domain, indicator }) => getCurrentYears(domain?.id ?? null, indicator?.id ?? null)?.to ?? 0) : [];
  return Math.max(...scoredIndicators(domainId).map((i) => INDEX[i.id]!.to), ...others);
}

function pastDomainFrame(domainId: string, seriesOf: (id: string) => SeriesFile, year: number): HistoryFrame {
  const frame = emptyFrame(year);
  const mix = getMix(domainId);
  if (mix) {
    // Past the last edition of a series, its latest figures stand, as for a domain
    const parts = pastMembers(mix).map(({ domain, indicator }) =>
      !domain ? pastGlobalFrame(seriesOf('global'), year)
      : !indicator ? pastDomainFrame(domain.id, seriesOf, year)
      : year >= INDEX[indicator.id]!.to ? currentIndicatorFrame(indicator.id, year)
      : pastIndicatorFrame(seriesOf(indicator.id), indicator, year));
    for (const { geoCode } of AGGREGATE_DATA) {
      const score = averageOfAll(parts.map(({ scores }) => scores[geoCode]));
      if (score === undefined) continue;
      frame.scores[geoCode] = score;
      frame.countries++;
    }
    return frame;
  }
  const indicators = scoredIndicators(domainId);
  const sole = getSoleIndicator(domainId);
  for (const { geoCode, rawValues, domainScores } of AGGREGATE_DATA) {
    if (domainScores[domainId] === undefined) continue;
    let total = 0;
    let weight = 0;
    const complete = indicators.every((indicator) => {
      if (rawValues[indicator.id] === undefined) return true; // not part of the current score either
      const { to, hold } = INDEX[indicator.id]!;
      // Past the last edition of a series, its latest figures stand, as on the current map
      const found = valueAt(seriesOf(indicator.id), geoCode, Math.min(year, to), hold);
      if (!found) return false;
      if (indicator === sole) frame.rawValues[geoCode] = found.value;
      total += computeScore(found.value, indicator) * indicator.weight;
      weight += indicator.weight;
      return true;
    });
    if (!complete || weight === 0) continue;
    frame.scores[geoCode] = Math.round(total / weight);
    frame.countries++;
  }
  return frame;
}

function currentDomainFrame(domainId: string, year: number): HistoryFrame {
  const frame = emptyFrame(year);
  const sole = getSoleIndicator(domainId);
  for (const { geoCode, domainScores, rawValues } of AGGREGATE_DATA) {
    const score = domainScores[domainId];
    if (score === undefined) continue;
    frame.scores[geoCode] = score;
    if (sole) frame.rawValues[geoCode] = rawValues[sole.id]!;
    frame.countries++;
  }
  return frame;
}

/** A third of today's countries can be compared: a handful of colours is not a map, nor a ranking */
function isWideEnough(frame: HistoryFrame, domainId: string): boolean {
  return frame.countries >= currentDomainFrame(domainId, frame.year).countries / 3;
}

async function domainFrames(domainId: string): Promise<HistoryFrame[]> {
  const ids = [...scoredIndicators(domainId).map((i) => i.id), ...(getMix(domainId)?.some(({ domain }) => domain === null) ? ['global'] : [])];
  const series = new Map(await Promise.all(ids.map(async (id) => [id, await loadSeries(id)] as const)));
  const lastYear = domainLastYear(domainId);
  const years = [...new Set([...series.values()].flatMap((f) => f.years))].filter((y) => y < lastYear).sort((a, b) => a - b);
  const frames = years.map((year) => pastDomainFrame(domainId, (id) => series.get(id)!, year));
  const start = frames.findIndex((f) => isWideEnough(f, domainId));
  return [...(start === -1 ? [] : frames.slice(start)), currentDomainFrame(domainId, lastYear)];
}

/** Every series, to look at one country across the domains */
export interface Archive {
  /** null: no figures for that year. The year of each value is in valueYears. */
  indicator: (id: string, year: number) => HistoryFrame | null;
  domain: (id: string, year: number) => HistoryFrame | null;
  global: (year: number) => HistoryFrame | null;
  /** Works out the domains of these years a little at a time, between two screen refreshes. Returns how to stop. */
  prepare: (years: number[]) => () => void;
}

let archive: Promise<Archive> | null = null;

export function loadArchive(): Promise<Archive> {
  archive ??= download<Record<string, SeriesFile>>('all').then((all) => {
    const series = new Map(Object.entries(all));
    // A map opened from the panel then shows at once
    for (const [id, file] of series) files.set(id, Promise.resolve(file));
    // The year changes several times a second while the animation plays: keep what was computed
    const cache = new Map<string, HistoryFrame | null>();
    const cached = (key: string, compute: () => HistoryFrame | null) => {
      if (!cache.has(key)) cache.set(key, compute());
      return cache.get(key)!;
    };
    const definitions = new Map(getAllDomains().flatMap((m) => m.definition.indicators.map((i) => [i.id, i] as const)));

    const read: Omit<Archive, 'prepare'> = {
      indicator: (id, year) => cached(`i/${id}/${year}`, () => {
        const info = INDEX[id];
        const definition = definitions.get(id);
        const latest = info?.to ?? Math.max(...AGGREGATE_DATA.map((a) => a.rawYears[id] ?? 0));
        if (year >= latest) return currentIndicatorFrame(id, year);
        if (!info || !definition || year < info.from) return null;
        return pastIndicatorFrame(series.get(id)!, definition, year);
      }),
      domain: (id, year) => cached(`d/${id}/${year}`, () => {
        if (!hasHistory(id, null)) return null;
        if (year >= domainLastYear(id)) return currentDomainFrame(id, year);
        const frame = pastDomainFrame(id, (i) => series.get(i)!, year);
        return isWideEnough(frame, id) ? frame : null;
      }),
      global: (year) => cached(`g/${year}`, () => {
        const file = series.get('global')!;
        return file.years.includes(year) ? pastGlobalFrame(file, year) : null;
      }),
    };
    return {
      ...read,
      prepare: (years) => {
        const ids = getAllDomains().map((m) => m.definition.id).filter((id) => hasHistory(id, null));
        const tasks = years.flatMap((year) => ids.map((id) => [id, year] as const));
        let next = 0;
        let timer: ReturnType<typeof setTimeout>;
        const work = () => {
          const until = performance.now() + 4;
          while (next < tasks.length && performance.now() < until) {
            const [id, year] = tasks[next++]!;
            const frame = read.domain(id, year);
            if (frame) getCountryRank('', id, null, frame);
          }
          if (next < tasks.length) timer = setTimeout(work, 12);
        };
        work();
        return () => clearTimeout(timer);
      },
    };
  });
  archive.catch(() => { archive = null; });
  return archive;
}

export function loadFrames(domainId: string | null, indicatorId: string | null): Promise<HistoryFrame[]> {
  if (indicatorId !== null) return indicatorFrames(indicatorId);
  if (domainId !== null) return domainFrames(domainId);
  return globalFrames();
}
