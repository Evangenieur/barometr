/**
 * One module per year of the IMF outlook, so that the map, the ranking and the legend can show
 * estimates and forecasts like any other domain. They are kept out of DOMAIN_REGISTRY: they
 * never count in the global score.
 */
import economicSectors from '@/lib/domains/economic-sectors';
import fiscal from '@/lib/domains/fiscal';
import inflation from '@/lib/domains/inflation';
import { OUTLOOK_ROWS, OUTLOOK_YEARS, getOutlookCountries, outlookDomainId, outlookIndicatorId } from '@/lib/outlook';
import type { OutlookRow } from '@/lib/outlook';
import type { CountrySeedData, DomainModule, IndicatorDefinition } from '@/lib/domains/types';

/** Same scale as the published indicator, so that both scores read the same way */
const scaleOf = (mod: DomainModule, id: string) => {
  const { direction, thresholds, minValue, maxValue } = mod.definition.indicators.find((i) => i.id === id)!;
  return { direction, thresholds, minValue, maxValue };
};

const PERCENT = { fr: '%', en: '%', es: '%' };
const PERCENT_GDP = { fr: '% PIB', en: '% GDP', es: '% PIB' };

const ROWS: Record<OutlookRow, Omit<IndicatorDefinition, 'id' | 'unit'>> = {
  growth: {
    label: { fr: 'Croissance du PIB', en: 'GDP growth', es: 'Crecimiento del PIB' },
    unitLabel: PERCENT, weight: 3,
    direction: 'higher_is_better', thresholds: { excellent: 4, good: 2.5, fair: 1, poor: -0.5 }, minValue: -6, maxValue: 12,
  },
  inflation: {
    label: { fr: 'Inflation', en: 'Inflation', es: 'Inflación' },
    unitLabel: PERCENT, weight: 2, ...scaleOf(inflation, 'cpi_annual'),
  },
  unemployment: {
    label: { fr: 'Chômage', en: 'Unemployment', es: 'Desempleo' },
    unitLabel: PERCENT, weight: 2, ...scaleOf(economicSectors, 'unemployment_rate'),
  },
  debt: {
    label: { fr: 'Dette publique', en: 'Public debt', es: 'Deuda pública' },
    unitLabel: PERCENT_GDP, weight: 2, ...scaleOf(fiscal, 'public_debt_gdp'),
  },
  balance: {
    label: { fr: 'Solde public', en: 'Budget balance', es: 'Saldo público' },
    unitLabel: PERCENT_GDP, weight: 2, ...scaleOf(fiscal, 'budget_balance_gdp'),
  },
};

/** The IMF has no unemployment figure for a third of the countries; below four figures the score would mislead */
const MIN_FIGURES = 4;

const KIND = {
  actual:   { fr: 'publié',     en: 'published', es: 'publicado'  },
  estimate: { fr: 'estimation', en: 'estimate',  es: 'estimación' },
  forecast: { fr: 'prévision',  en: 'forecast',  es: 'previsión'  },
};

const withYear = (label: Record<string, string>, year: number, kind: keyof typeof KIND) =>
  Object.fromEntries(Object.entries(label).map(([locale, text]) => [locale, `${text} ${year} (${KIND[kind][locale as 'fr']})`]));

export const OUTLOOK_MODULES: DomainModule[] = OUTLOOK_YEARS.map(({ year, kind }, i) => {
  const description = {
    fr: `Croissance, inflation, chômage, dette et solde public pour ${year}, selon le FMI (octobre 2026). Ce score n'entre pas dans le score global.`,
    en: `Growth, inflation, unemployment, debt and budget balance for ${year}, from the IMF (October 2026). This score is not part of the global score.`,
    es: `Crecimiento, inflación, desempleo, deuda y saldo público para ${year}, según el FMI (octubre de 2026). Esta puntuación no forma parte de la global.`,
  };
  const seedData = getOutlookCountries().flatMap(([geoCode, outlook]): CountrySeedData[] => {
    const values = Object.fromEntries(
      OUTLOOK_ROWS.flatMap((row) => {
        const value = outlook[row]?.[i];
        return value === null || value === undefined ? [] : [[outlookIndicatorId(year, row), value]];
      })
    );
    return Object.keys(values).length >= MIN_FIGURES ? [{ geoCode, geoName: geoCode, dataYear: year, values }] : [];
  });
  return {
    definition: {
      id: outlookDomainId(year),
      label: withYear({ fr: 'Score de conjoncture', en: 'Economic outlook score', es: 'Puntuación de coyuntura' }, year, kind),
      description,
      icon: '📈',
      group: 'outlook',
      active: true,
      seedSources: ['https://www.imf.org/external/datamapper/datasets/WEO'],
      indicators: OUTLOOK_ROWS.map((row) => ({
        ...ROWS[row],
        id: outlookIndicatorId(year, row),
        label: withYear(ROWS[row].label, year, kind),
        description,
        unit: 'percent' as const,
      })),
    },
    seedData,
  };
});
