/**
 * Past years of the map. The series are built by scripts/fetch-history.mjs and fetched when a map opens.
 *
 * Nothing is interpolated. A country without a figure for a year keeps its last one for `hold` years
 * (as long as the current map does) and is counted as such on screen, then goes back to "no data".
 *
 * A domain score is only computed for the countries that have, that year, every indicator behind their
 * current score: otherwise a colour could change because the data did, not the country.
 * The global score stays out: too many domains have no past to compare with.
 */
import historyIndex from '@/lib/data/history-index.json';
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { computeScore } from '@/lib/scoring';
import { getDomain, getDomainForIndicator } from '@/lib/domains/registry';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export type HistoryNote = 'yearlyMean' | 'currentPrices' | 'tenYearMean';

interface SeriesInfo {
  from: number;
  to: number;
  hold: number;
  source: string;
  url: string;
  note?: HistoryNote;
}

interface SeriesFile {
  years: number[];
  values: Record<string, Array<number | null>>;
}

export interface HistoryFrame {
  year: number;
  /** Every country of the site, -1 without data */
  scores: Record<string, number>;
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

const SOURCE_NAMES: Record<string, Record<Exclude<Locale, 'fr'>, string>> = {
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

export function sourceName(source: string, locale: Locale): string {
  return locale === 'fr' ? source : SOURCE_NAMES[source]?.[locale] ?? source.replace(' et ', locale === 'es' ? ' y ' : ' and ');
}

/** Indicators that make up the score of the view */
function scoredIndicators(domainId: string): IndicatorDefinition[] {
  return getDomain(domainId)?.definition.indicators.filter((i) => i.weight > 0) ?? [];
}

export function hasHistory(domainId: string | null, indicatorId: string | null): boolean {
  if (indicatorId !== null) return INDEX[indicatorId] !== undefined;
  if (domainId === null) return false;
  const indicators = scoredIndicators(domainId);
  return indicators.length > 0 && indicators.every((i) => INDEX[i.id] !== undefined);
}

const files = new Map<string, Promise<SeriesFile>>();

function loadSeries(id: string): Promise<SeriesFile> {
  let file = files.get(id);
  if (!file) {
    file = fetch(`${BASE_PATH}/history/${id}.json`).then((res) => {
      if (!res.ok) throw new Error(`${res.status} history/${id}.json`);
      return res.json() as Promise<SeriesFile>;
    });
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

async function indicatorFrames(id: string): Promise<HistoryFrame[]> {
  const info = INDEX[id];
  const indicator = getDomainForIndicator(id)?.definition.indicators.find((i) => i.id === id);
  if (!info || !indicator) return [];
  const file = await loadSeries(id);

  const frames = file.years.filter((y) => y >= info.from && y < info.to).map((year) => {
    const frame = emptyFrame(year);
    for (const { geoCode } of AGGREGATE_DATA) {
      const found = valueAt(file, geoCode, year, info.hold);
      if (!found) continue;
      frame.scores[geoCode] = computeScore(found.value, indicator);
      frame.rawValues[geoCode] = found.value;
      frame.valueYears[geoCode] = found.year;
      frame.countries++;
      if (found.year < year) frame.older++;
    }
    return frame;
  });

  // The animation ends on the map as it is without it
  const last = emptyFrame(info.to);
  for (const { geoCode, indicatorScores, rawValues, rawYears } of AGGREGATE_DATA) {
    const value = rawValues[id];
    if (value === undefined) continue;
    last.scores[geoCode] = indicatorScores[id]!;
    last.rawValues[geoCode] = value;
    last.valueYears[geoCode] = rawYears[id]!;
    last.countries++;
    if (rawYears[id]! < info.to) last.older++;
  }
  return [...frames, last];
}

async function domainFrames(domainId: string): Promise<HistoryFrame[]> {
  const indicators = scoredIndicators(domainId);
  const files = await Promise.all(indicators.map((i) => loadSeries(i.id)));
  const current = AGGREGATE_DATA.filter((a) => a.domainScores[domainId] !== undefined);
  const lastYear = Math.max(...indicators.map((i) => INDEX[i.id]!.to));
  const years = [...new Set(files.flatMap((f) => f.years))].filter((y) => y < lastYear).sort((a, b) => a - b);

  const frames = years.map((year) => {
    const frame = emptyFrame(year);
    for (const { geoCode, rawValues } of current) {
      let total = 0;
      let weight = 0;
      const complete = indicators.every((indicator, i) => {
        if (rawValues[indicator.id] === undefined) return true; // not part of the current score either
        const { to, hold } = INDEX[indicator.id]!;
        // Past the last edition of a series, its latest figures stand, as on the current map
        const found = valueAt(files[i]!, geoCode, Math.min(year, to), hold);
        if (!found) return false;
        total += computeScore(found.value, indicator) * indicator.weight;
        weight += indicator.weight;
        return true;
      });
      if (!complete || weight === 0) continue;
      frame.scores[geoCode] = Math.round(total / weight);
      frame.countries++;
    }
    return frame;
  });

  const last = emptyFrame(lastYear);
  for (const { geoCode, domainScores } of current) last.scores[geoCode] = domainScores[domainId]!;
  last.countries = current.length;

  // Start once a third of the countries can be compared: a handful of colours is not a map
  const start = frames.findIndex((f) => f.countries >= current.length / 3);
  return start === -1 ? [last] : [...frames.slice(start), last];
}

export function loadFrames(domainId: string | null, indicatorId: string | null): Promise<HistoryFrame[]> {
  if (indicatorId !== null) return indicatorFrames(indicatorId);
  if (domainId !== null) return domainFrames(domainId);
  return Promise.resolve([]);
}
