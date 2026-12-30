/**
 * Recent estimates and forecasts, with a score of their own that never counts in the global score.
 * Annual figures: IMF World Economic Outlook, October 2026. Quarterly GDP: OECD, read on 2026-12-30.
 */
import data from '@/lib/data/outlook.json';

export const OUTLOOK_YEARS = [
  { year: 2025, kind: 'actual' },
  { year: 2026, kind: 'estimate' },
  { year: 2027, kind: 'forecast' },
] as const;

export const OUTLOOK_ROWS = ['growth', 'inflation', 'unemployment', 'debt', 'balance'] as const;

export type OutlookRow = (typeof OUTLOOK_ROWS)[number];
export type OutlookYear = (typeof OUTLOOK_YEARS)[number]['year'];

/** Year shown first: the one under way */
export const DEFAULT_OUTLOOK_YEAR: OutlookYear = 2026;

const PREFIX = 'outlook-';
export const outlookDomainId = (year: OutlookYear) => `${PREFIX}${year}`;
export const outlookIndicatorId = (year: OutlookYear, row: OutlookRow) => `${PREFIX}${year}-${row}`;

/** 'outlook-2027' → 2027, null for the other domains */
export function getOutlookYear(domainId: string | null): OutlookYear | null {
  return OUTLOOK_YEARS.find(({ year }) => outlookDomainId(year) === domainId)?.year ?? null;
}

/** 'outlook-2027-growth' → 'growth' */
export function getOutlookRow(indicatorId: string | null): OutlookRow | null {
  return OUTLOOK_ROWS.find((row) => indicatorId?.startsWith(PREFIX) && indicatorId.endsWith(`-${row}`)) ?? null;
}

export const OUTLOOK_SOURCES = [
  { label: { fr: 'FMI, 10/2026', en: 'IMF, 10/2026', es: 'FMI, 10/2026' }, url: 'https://www.imf.org/external/datamapper/datasets/WEO' },
  { label: { fr: 'OCDE', en: 'OECD', es: 'OCDE' }, url: 'https://data-explorer.oecd.org/' },
] as const;

export type CountryOutlook = Partial<Record<OutlookRow, Array<number | null>>> & {
  /** Quarter-on-quarter GDP growth, e.g. { '2026-Q3': -0.24 } */
  quarters?: Record<string, number>;
};

export function getOutlookCountries(): Array<[string, CountryOutlook]> {
  return Object.entries(data as Record<string, CountryOutlook>);
}

export function getOutlook(geoCode: string): CountryOutlook | undefined {
  return (data as Record<string, CountryOutlook>)[geoCode];
}
