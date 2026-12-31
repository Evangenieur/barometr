/**
 * Aggregate computation — runs once at module load time (build time).
 * Produces AGGREGATE_DATA: CountryAggregate[] for the entire app.
 */
import type { Position } from '@/lib/standing';
import { computeScore } from '@/lib/scoring';
import { OUTLOOK_MODULES } from '@/lib/outlook-domains';
import { DOMAIN_REGISTRY, getDomain, getDomainForIndicator } from '@/lib/domains/registry';
import type {
  CountryAggregate,
  GlobalStats,
  IndicatorDefinition,
  DomainStats,
  IndicatorStats,
  ScoreDistribution,
  BestWorst,
  Trend,
} from '@/lib/domains/types';

// ─── Trend classification ────────────────────────────────────────────────────

function classifyTrend(current: number, previous: number | undefined): Trend {
  if (previous === undefined) return 'nodata';
  const delta = current - previous;
  if (delta >= 5) return 'up2';
  if (delta >= 2) return 'up1';
  if (delta <= -5) return 'down2';
  if (delta <= -2) return 'down1';
  return 'flat';
}

const IN_GLOBAL = new Set([...DOMAIN_REGISTRY.values()].filter((m) => m.definition.inGlobalScore !== false).map((m) => m.definition.id));

/**
 * Minimum domain coverage to compute a meaningful global score. With half the domains,
 * Liechtenstein came first without any figure on infrastructure, cost of living or corruption.
 */
export const MIN_GLOBAL_DOMAINS = Math.ceil(IN_GLOBAL.size * 0.6);

// ─── Core computation ─────────────────────────────────────────────────────────

interface MutableAggregate {
  geoCode: string;
  geoName: string;
  domainScores: Record<string, number>;
  indicatorScores: Record<string, number>;
  rawValues: Record<string, number>;
  rawYears: Record<string, number>;
  rawMonths: Record<string, string>;
  provisional: string[];
  dataYear: number;
}

interface MutablePrevScores {
  domainScores: Record<string, number>;
  indicatorScores: Record<string, number>;
  values: Record<string, { value: number; period: string }>;
}

function buildAggregates(): CountryAggregate[] {
  const countryMap = new Map<string, MutableAggregate>();
  const prevMap = new Map<string, MutablePrevScores>();

  for (const domainMod of DOMAIN_REGISTRY.values()) {
    const { definition, seedData, seedDataPrev } = domainMod;
    if (!definition.active) continue;
    // Below half of the domain, by weight, a score says more about the gaps than about the country
    // (North Korea came first in health on its hospital beds alone)
    const minWeight = definition.indicators.reduce((sum, i) => sum + i.weight, 0) / 2;

    // ── Current year ──
    for (const row of seedData) {
      const { geoCode, geoName, values, dataYear, years, months, provisional } = row;

      if (!countryMap.has(geoCode)) {
        countryMap.set(geoCode, {
          geoCode,
          geoName,
          domainScores: {},
          indicatorScores: {},
          rawValues: {},
          rawYears: {},
          rawMonths: {},
          provisional: [],
          dataYear,
        });
      }

      const entry = countryMap.get(geoCode);
      if (!entry) continue;

      if (dataYear > entry.dataYear) {
        entry.dataYear = dataYear;
        entry.geoName = geoName;
      }

      let totalWeight = 0;
      let weightedSum = 0;

      for (const indicator of definition.indicators) {
        const rawValue = values[indicator.id];
        if (rawValue === undefined) continue;

        const score = computeScore(rawValue, indicator);
        entry.indicatorScores[indicator.id] = score;
        entry.rawValues[indicator.id] = rawValue;
        entry.rawYears[indicator.id] = years?.[indicator.id] ?? dataYear;
        const month = months?.[indicator.id];
        if (month !== undefined) entry.rawMonths[indicator.id] = month;
        if (provisional?.includes(indicator.id)) entry.provisional.push(indicator.id);
        weightedSum += score * indicator.weight;
        totalWeight += indicator.weight;
      }

      if (totalWeight > 0 && totalWeight >= minWeight) {
        entry.domainScores[definition.id] = Math.round(weightedSum / totalWeight);
      }
    }

    // ── Previous published values (for trends) ──
    if (seedDataPrev) {
      for (const row of seedDataPrev) {
        const { geoCode, values, dataYear, years, months } = row;

        if (!prevMap.has(geoCode)) {
          prevMap.set(geoCode, { domainScores: {}, indicatorScores: {}, values: {} });
        }

        const prev = prevMap.get(geoCode)!;
        let totalWeight = 0;
        let weightedSum = 0;
        let comparable = false;

        for (const indicator of definition.indicators) {
          const rawValue = values[indicator.id];
          let score: number | undefined;
          if (rawValue !== undefined) {
            score = computeScore(rawValue, indicator);
            prev.indicatorScores[indicator.id] = score;
            prev.values[indicator.id] = {
              value: rawValue,
              period: months?.[indicator.id] ?? String(years?.[indicator.id] ?? dataYear),
            };
            comparable = true;
          } else {
            // No comparable previous value: stay neutral in the domain trend
            score = countryMap.get(geoCode)?.indicatorScores[indicator.id];
          }
          if (score === undefined) continue;
          weightedSum += score * indicator.weight;
          totalWeight += indicator.weight;
        }

        if (comparable && totalWeight > 0) {
          prev.domainScores[definition.id] = Math.round(weightedSum / totalWeight);
        }
      }
    }
  }

  // Compute global scores + trends
  return [...countryMap.values()].map((entry) => {
    const globalDomains = Object.entries(entry.domainScores).filter(([id]) => IN_GLOBAL.has(id));
    const domainScoreValues = globalDomains.map(([, score]) => score);
    const globalScore =
      domainScoreValues.length >= MIN_GLOBAL_DOMAINS
        ? Math.round(
            domainScoreValues.reduce((a, b) => a + b, 0) / domainScoreValues.length
          )
        : -1;

    // Compute previous global score for trend
    const prev = prevMap.get(entry.geoCode);
    // Domains without an earlier value stay neutral: both averages cover the same domains
    const prevDomainValues =
      prev && Object.keys(prev.domainScores).length > 0
        ? globalDomains.map(([id, score]) => prev.domainScores[id] ?? score)
        : [];
    const prevGlobalScore =
      globalScore !== -1 && prevDomainValues.length > 0
        ? Math.round(prevDomainValues.reduce((a, b) => a + b, 0) / prevDomainValues.length)
        : undefined;

    // Classify trends
    const domainTrends: Record<string, Trend> = {};
    for (const domainId of Object.keys(entry.domainScores)) {
      domainTrends[domainId] = classifyTrend(
        entry.domainScores[domainId]!,
        prev?.domainScores[domainId]
      );
    }

    const indicatorTrends: Record<string, Trend> = {};
    for (const indId of Object.keys(entry.indicatorScores)) {
      indicatorTrends[indId] = classifyTrend(
        entry.indicatorScores[indId]!,
        prev?.indicatorScores[indId]
      );
    }

    return {
      geoCode: entry.geoCode,
      geoName: entry.geoName,
      globalScore,
      domainScores: entry.domainScores,
      indicatorScores: entry.indicatorScores,
      rawValues: entry.rawValues,
      rawYears: entry.rawYears,
      rawMonths: entry.rawMonths,
      provisional: entry.provisional,
      previous: prev?.values ?? {},
      dataYear: entry.dataYear,
      globalTrend: classifyTrend(globalScore, prevGlobalScore),
      domainTrends,
      indicatorTrends,
    } satisfies CountryAggregate;
  });
}

/** Adds the outlook scores once the global scores are settled, so that they cannot weigh on them */
function withOutlook(aggregates: CountryAggregate[]): CountryAggregate[] {
  const byCode = new Map(aggregates.map((a) => [a.geoCode, a]));
  for (const { definition, seedData } of OUTLOOK_MODULES) {
    for (const { geoCode, values } of seedData) {
      const entry = byCode.get(geoCode);
      if (!entry) continue;
      let totalWeight = 0;
      let weightedSum = 0;
      for (const indicator of definition.indicators) {
        const value = values[indicator.id];
        if (value === undefined) continue;
        const score = computeScore(value, indicator);
        entry.indicatorScores[indicator.id] = score;
        entry.rawValues[indicator.id] = value;
        weightedSum += score * indicator.weight;
        totalWeight += indicator.weight;
      }
      entry.domainScores[definition.id] = Math.round(weightedSum / totalWeight);
    }
  }
  return aggregates;
}

export const AGGREGATE_DATA: CountryAggregate[] = withOutlook(buildAggregates());

// ─── Score map helpers ────────────────────────────────────────────────────────

export function computeScoreMap(
  domainId: string | null,
  indicatorId: string | null
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const agg of AGGREGATE_DATA) {
    if (indicatorId !== null) {
      const score = agg.indicatorScores[indicatorId];
      map[agg.geoCode] = score !== undefined ? score : -1;
    } else if (domainId !== null) {
      const score = agg.domainScores[domainId];
      map[agg.geoCode] = score !== undefined ? score : -1;
    } else {
      map[agg.geoCode] = agg.globalScore;
    }
  }
  return map;
}

const wholeSeries = new Map<string, boolean>();

/** The figures of this indicator have no decimals */
export function isWholeSeries(indicatorId: string): boolean {
  let isWhole = wholeSeries.get(indicatorId);
  if (isWhole === undefined) {
    isWhole = AGGREGATE_DATA.every((a) => Number.isInteger(a.rawValues[indicatorId] ?? 0));
    wholeSeries.set(indicatorId, isWhole);
  }
  return isWhole;
}

export function computeRawValueMap(indicatorId: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const agg of AGGREGATE_DATA) {
    const val = agg.rawValues[indicatorId];
    if (val !== undefined) map[agg.geoCode] = val;
  }
  return map;
}

/** Figures of one year for a view; -1 or absent: no data. Without it, the helpers below use the latest figures. */
export interface YearFigures {
  scores: Record<string, number>;
  /** Of the indicator shown, or of the only one behind the domain shown; empty otherwise */
  rawValues: Record<string, number>;
}

// ─── Stats helpers ────────────────────────────────────────────────────────────

function buildDistribution(scores: number[]): ScoreDistribution {
  const dist: ScoreDistribution = { excellent: 0, good: 0, fair: 0, poor: 0, critical: 0 };
  for (const s of scores) {
    if (s >= 80) dist.excellent++;
    else if (s >= 60) dist.good++;
    else if (s >= 40) dist.fair++;
    else if (s >= 20) dist.poor++;
    else dist.critical++;
  }
  return dist;
}

function bestWorst(entries: Array<{ geoCode: string; geoName: string; score: number }>): {
  best: BestWorst;
  worst: BestWorst;
} {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const best = sorted[0] ?? { geoCode: '??', geoName: 'N/A', score: 0 };
  const worst = sorted[sorted.length - 1] ?? { geoCode: '??', geoName: 'N/A', score: 0 };
  return { best, worst };
}

export function computeGlobalStats(past?: YearFigures): GlobalStats {
  const scored = AGGREGATE_DATA
    .map((a) => ({
      geoCode: a.geoCode,
      geoName: a.geoName,
      score: past ? past.scores[a.geoCode] ?? -1 : a.globalScore,
    }))
    .filter((a) => a.score > 0);
  const scores = scored.map((e) => e.score);
  const avg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const { best, worst } = bestWorst(scored);

  return {
    worldAvgScore: avg,
    distribution: buildDistribution(scores),
    best,
    worst,
    totalCountries: scored.length,
  };
}

export function computeDomainStats(domainId: string, past?: YearFigures): DomainStats | null {
  const entries: Array<{ geoCode: string; geoName: string; score: number }> = [];

  for (const agg of AGGREGATE_DATA) {
    const score = past ? past.scores[agg.geoCode] : agg.domainScores[domainId];
    if (score !== undefined && score !== -1) {
      entries.push({ geoCode: agg.geoCode, geoName: agg.geoName, score });
    }
  }

  if (entries.length === 0) return null;
  const scores = entries.map((e) => e.score);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const { best, worst } = bestWorst(entries);

  return {
    domainId,
    avgScore: avg,
    distribution: buildDistribution(scores),
    best,
    worst,
    totalCountries: entries.length,
  };
}

export function computeIndicatorStats(indicatorId: string, past?: YearFigures): IndicatorStats | null {
  const entries: Array<{ geoCode: string; geoName: string; score: number; rawValue: number }> = [];

  for (const agg of AGGREGATE_DATA) {
    const score = past ? past.scores[agg.geoCode] : agg.indicatorScores[indicatorId];
    const rawValue = past ? past.rawValues[agg.geoCode] : agg.rawValues[indicatorId];
    if (score !== undefined && rawValue !== undefined) {
      entries.push({ geoCode: agg.geoCode, geoName: agg.geoName, score, rawValue });
    }
  }

  if (entries.length === 0) return null;
  const scores = entries.map((e) => e.score);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const avgRaw = entries.reduce((a, e) => a + e.rawValue, 0) / entries.length;

  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const best = sorted[0] ?? { geoCode: '??', geoName: 'N/A', score: 0, rawValue: 0 };
  const worst = sorted[sorted.length - 1] ?? { geoCode: '??', geoName: 'N/A', score: 0, rawValue: 0 };

  return {
    indicatorId,
    avgScore: avg,
    avgRawValue: avgRaw,
    distribution: buildDistribution(scores),
    best,
    worst,
    totalCountries: entries.length,
  };
}

/**
 * The indicator that makes the whole score of a domain, when there is only one. Scores stop at 100, which
 * thirty-nine countries reach on political freedom: its published figure tells them apart.
 */
export function getSoleIndicator(domainId: string | null): IndicatorDefinition | undefined {
  const scored = domainId === null ? [] : getDomain(domainId)?.definition.indicators.filter((i) => i.weight > 0) ?? [];
  return scored.length === 1 ? scored[0] : undefined;
}

/** All countries sorted by score (descending) for the current view */
export function getRankedCountries(
  domainId: string | null,
  indicatorId: string | null,
  past?: YearFigures
): Array<{ geoCode: string; geoName: string; score: number; rank: number; rawValue?: number }> {
  // The figure that settles equal scores, and its direction
  const decider = indicatorId === null
    ? getSoleIndicator(domainId)
    : getDomainForIndicator(indicatorId)?.definition.indicators.find((i) => i.id === indicatorId);

  const scored = AGGREGATE_DATA.map((agg) => {
    let score: number;
    let rawValue: number | undefined;
    if (past) {
      score = past.scores[agg.geoCode] ?? -1;
      if (decider) rawValue = past.rawValues[agg.geoCode];
    } else if (indicatorId !== null) {
      score = agg.indicatorScores[indicatorId] ?? -1;
      rawValue = agg.rawValues[indicatorId];
    } else if (domainId !== null) {
      score = agg.domainScores[domainId] ?? -1;
      if (decider) rawValue = agg.rawValues[decider.id];
    } else {
      score = agg.globalScore;
    }
    return { geoCode: agg.geoCode, geoName: agg.geoName, score, rawValue };
  });

  const withData = scored.filter((e) => e.score !== -1).sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    // Same rounded score: sort by rawValue using indicator direction
    if (a.rawValue !== undefined && b.rawValue !== undefined) {
      if (decider?.direction === 'lower_is_better') {
        return a.rawValue - b.rawValue; // lower raw = better = higher rank
      }
      return b.rawValue - a.rawValue; // higher raw = better = higher rank
    }
    return 0;
  });
  let rank = 0;
  return withData.map((e, i) => {
    // Equal figures share the same rank
    const before = withData[i - 1];
    if (!before || before.score !== e.score || before.rawValue !== e.rawValue) rank = i + 1;
    const entry: { geoCode: string; geoName: string; score: number; rank: number; rawValue?: number } = {
      geoCode: e.geoCode,
      geoName: e.geoName,
      score: e.score,
      rank,
    };
    // A domain shows its score
    if (indicatorId !== null && e.rawValue !== undefined) entry.rawValue = e.rawValue;
    return entry;
  });
}

/** Kept for each year and view: the panels ask for some fifty of them at a time while the years play */
const positions = new WeakMap<object, Map<string, Map<string, Position>>>();
const LATEST = {};

/** Position of a country among those that have a figure; no ids: global score */
export function getCountryRank(
  countryCode: string,
  domainId: string | null = null,
  indicatorId: string | null = null,
  past?: YearFigures
): Position | null {
  const year = past ?? LATEST;
  let views = positions.get(year);
  if (!views) positions.set(year, (views = new Map()));
  const key = `${domainId}/${indicatorId}`;
  let view = views.get(key);
  if (!view) {
    const ranked = getRankedCountries(domainId, indicatorId, past);
    const ties = new Map<number, number>();
    for (const { rank } of ranked) ties.set(rank, (ties.get(rank) ?? 0) + 1);
    view = new Map(ranked.map(({ geoCode, rank }) => [geoCode, { rank, total: ranked.length, ties: ties.get(rank)! }]));
    views.set(key, view);
  }
  return view.get(countryCode) ?? null;
}
