/**
 * Recent estimates and forecasts, shown next to the scores but never part of them.
 * Annual figures: IMF World Economic Outlook, October 2026. Quarterly GDP: OECD, read on 2026-12-30.
 */
import data from '@/lib/data/outlook.json';

export const OUTLOOK_YEARS = [
  { year: 2025, kind: 'actual' },
  { year: 2026, kind: 'estimate' },
  { year: 2027, kind: 'forecast' },
] as const;

export const OUTLOOK_ROWS = ['growth', 'inflation', 'unemployment', 'debt', 'balance'] as const;

export const OUTLOOK_SOURCES = [
  { label: 'FMI/IMF WEO, 10/2026', url: 'https://www.imf.org/external/datamapper/datasets/WEO' },
  { label: 'OCDE/OECD', url: 'https://data-explorer.oecd.org/' },
] as const;

export type CountryOutlook = Partial<Record<(typeof OUTLOOK_ROWS)[number], Array<number | null>>> & {
  /** Quarter-on-quarter GDP growth, e.g. { '2026-Q3': -0.24 } */
  quarters?: Record<string, number>;
};

export function getOutlook(geoCode: string): CountryOutlook | undefined {
  return (data as Record<string, CountryOutlook>)[geoCode];
}
