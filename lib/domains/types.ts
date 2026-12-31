// ─── Core domain types ────────────────────────────────────────────────────────

export type UnitType = 'percent' | 'years' | 'ratio' | 'currency' | 'index' | 'count';
export type Direction = 'higher_is_better' | 'lower_is_better';
/** Languages written next to the data; the others are in lib/i18n/catalogs */
export type SourceLocale = 'fr' | 'en' | 'es';
export type Locale = SourceLocale | 'pt' | 'id' | 'zh' | 'hi' | 'bn' | 'ar' | 'ur' | 'ja';

export interface IndicatorDefinition {
  id: string;
  label: Record<string, string>;
  /** Short description of what this indicator measures */
  description?: Record<string, string>;
  unit: UnitType;
  unitLabel: Record<string, string>;
  direction: Direction;
  /** Relative weight within the domain, normalized automatically; 0 = shown and ranked but not scored */
  weight: number;
  /** Neither good nor bad: blue scale, no weather band, no cup. Goes with weight 0 and higher_is_better. */
  neutral?: true;
  thresholds: {
    excellent: number;
    good: number;
    fair: number;
    poor: number;
  };
  minValue: number;
  maxValue: number;
}

export interface DomainDefinition {
  id: string;
  label: Record<string, string>;
  description: Record<string, string>;
  icon: string;
  group: string;
  indicators: IndicatorDefinition[];
  active: boolean;
  /** false: the domain has its own score, which does not count in the global one */
  inGlobalScore?: boolean;
  seedSources: string[];
}

export interface CountrySeedData {
  geoCode: string;
  geoName: string;
  /** Default year for this row's values */
  dataYear: number;
  /** Year of individual indicators when it differs from dataYear */
  years?: Record<string, number>;
  /** Month ('2026-12') of individual indicators published monthly */
  months?: Record<string, string>;
  /** Indicators whose value is an estimate that will be revised (flash PMI, IMF estimate…) */
  provisional?: string[];
  /** Indicators whose value could not be traced to a published source: left out of the site (see registry.ts) */
  unverified?: string[];
  values: Record<string, number>;
}

export interface DomainModule {
  definition: DomainDefinition;
  seedData: CountrySeedData[];
  /**
   * Earlier published values, for trends. List a value only when it comes from the
   * same series as the current one: a missing value shows no trend, a guess shows a false one.
   */
  seedDataPrev?: CountrySeedData[];
}

// ─── Trend types ─────────────────────────────────────────────────────────────

export type Trend = 'up2' | 'up1' | 'flat' | 'down1' | 'down2' | 'nodata';

// ─── Aggregate types ──────────────────────────────────────────────────────────

export interface CountryAggregate {
  geoCode: string;
  geoName: string;
  globalScore: number;
  domainScores: Record<string, number>;
  indicatorScores: Record<string, number>;
  rawValues: Record<string, number>;
  /** Data year per indicator (may differ across domains) */
  rawYears: Record<string, number>;
  /** Month ('2026-12') of the monthly indicators */
  rawMonths: Record<string, string>;
  /** Indicators whose value is an estimate that will be revised */
  provisional: string[];
  /** Earlier published value behind each indicator trend */
  previous: Record<string, { value: number; period: string }>;
  dataYear: number;
  /** Trends computed from the score change since the previous published value */
  globalTrend: Trend;
  domainTrends: Record<string, Trend>;
  indicatorTrends: Record<string, Trend>;
}

// ─── Stats types ──────────────────────────────────────────────────────────────

export interface ScoreDistribution {
  excellent: number;
  good: number;
  fair: number;
  poor: number;
  critical: number;
}

export interface BestWorst {
  geoCode: string;
  geoName: string;
  score: number;
}

export interface GlobalStats {
  worldAvgScore: number;
  distribution: ScoreDistribution;
  best: BestWorst;
  worst: BestWorst;
  totalCountries: number;
}

export interface DomainStats {
  domainId: string;
  avgScore: number;
  distribution: ScoreDistribution;
  best: BestWorst;
  worst: BestWorst;
  totalCountries: number;
}

export interface IndicatorStats {
  indicatorId: string;
  avgRawValue: number;
  avgScore: number;
  distribution: ScoreDistribution;
  best: BestWorst & { rawValue: number };
  worst: BestWorst & { rawValue: number };
  totalCountries: number;
}

// ─── Navigation types ─────────────────────────────────────────────────────────

/** Of the sheet of a phone: part of the map, all of it but the year dial, or the whole screen */
export type SheetSize = 'part' | 'dial' | 'full';

export interface NavState {
  domainId: string | null;
  indicatorId: string | null;
  countryCode: string | null;
  /** The countries side by side, that one included, see lib/compare.ts */
  compared?: string[];
  /** Past year on the dial; null on the latest one */
  year: number | null;
  /** Figures circled in the country panel, see lib/marks.ts */
  marks: string[];
  /** The circled rows were showing their values, not their ranks */
  showsValues: boolean;
  /** Only in a recording, never in the address: the ranking was open, and how far the open panel was scrolled, see lib/panelScroll.ts */
  ranking?: boolean;
  scroll?: string;
  /** And how high its sheet was, over the map of a phone */
  size?: SheetSize;
}

// ─── Domain registry ──────────────────────────────────────────────────────────

export interface DomainGroup {
  id: string;
  label: Record<string, string>;
}
