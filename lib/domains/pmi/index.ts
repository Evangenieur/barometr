import type { DomainModule } from '@/lib/domains/types';

const pmiModule: DomainModule = {
  definition: {
    id: 'pmi',
    label: { fr: 'Activité économique (PMI)', en: 'Economic Activity (PMI)', es: 'Actividad económica (PMI)' },
    description: {
      fr: 'Indice des directeurs d\'achat (PMI) mesurant l\'activité manufacturière et des services. Au-dessus de 50 = expansion, en-dessous = contraction.',
      en: 'Purchasing Managers\' Index measuring manufacturing and services activity. Above 50 = expansion, below 50 = contraction.',
      es: 'Índice de Gestores de Compras (PMI) que mide la actividad manufacturera y de servicios. Por encima de 50 = expansión, por debajo = contracción.',
    },
    icon: '🏭',
    group: 'economy',
    active: true,
    seedSources: [
      'https://www.pmi.spglobal.com/',
      'https://tradingeconomics.com/country-list/manufacturing-pmi',
      'https://tradingeconomics.com/country-list/services-pmi',
    ],
    indicators: [
      {
        id: 'pmi_manufacturing',
        label: { fr: 'PMI Manufacturier', en: 'Manufacturing PMI', es: 'PMI Manufacturero' },
        description: {
          fr: 'Enquête mensuelle auprès des directeurs d\'achat du secteur manufacturier. Reflète les commandes, la production et l\'emploi industriel.',
          en: 'Monthly survey of purchasing managers in the manufacturing sector. Reflects orders, output and industrial employment.',
          es: 'Encuesta mensual a los directores de compras del sector manufacturero. Refleja los pedidos, la producción y el empleo industrial.',
        },
        unit: 'index',
        unitLabel: { fr: 'indice', en: 'index', es: 'índice' },
        direction: 'higher_is_better',
        weight: 2,
        // 50 separates growth from contraction, so it sits at the middle of the scale
        thresholds: { excellent: 55, good: 52.5, fair: 50, poor: 45 },
        minValue: 0,
        maxValue: 65,
      },
      {
        id: 'pmi_services',
        label: { fr: 'PMI Services', en: 'Services PMI', es: 'PMI Servicios' },
        description: {
          fr: 'Enquête mensuelle auprès des directeurs d\'achat du secteur des services. Reflète l\'activité commerciale et la demande.',
          en: 'Monthly survey of purchasing managers in the services sector. Reflects business activity and demand.',
          es: 'Encuesta mensual a los directores de compras del sector servicios. Refleja la actividad comercial y la demanda.',
        },
        unit: 'index',
        unitLabel: { fr: 'indice', en: 'index', es: 'índice' },
        direction: 'higher_is_better',
        weight: 2,
        // 50 separates growth from contraction, so it sits at the middle of the scale
        thresholds: { excellent: 55, good: 52.5, fair: 50, poor: 45 },
        minValue: 0,
        maxValue: 65,
      },
    ],
  },
  // Source: the two Trading Economics lists above, read on 2026-12-30. The Trading Economics
  // "manufacturing" list holds the whole-economy PMI where no manufacturing survey exists
  // (AE, SA, QA, EG, LB, KE, ZA, HK, SG...). Countries without a published figure are left out.
  // `provisional`: first (flash) estimates. `seedDataPrev`: the month before.
  seedData: [
    // ── Europe nordique ─────────────────────────────────────────────────
    { geoCode: 'SE', geoName: 'Sweden', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 59.9, pmi_services: 53.7 } },
    // ── Europe de l'Ouest ────────────────────────────────────────────────
    { geoCode: 'DE', geoName: 'Germany', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 52.1, pmi_services: 52.3 } },
    { geoCode: 'FR', geoName: 'France', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 48.7, pmi_services: 45.9 } },
    { geoCode: 'GB', geoName: 'United Kingdom', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 51.5, pmi_services: 50.5 } },
    { geoCode: 'NL', geoName: 'Netherlands', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 56 } },
    { geoCode: 'CH', geoName: 'Switzerland', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 56.7, pmi_services: 57.7 } },
    { geoCode: 'AT', geoName: 'Austria', dataYear: 2026, months: { pmi_manufacturing: '2026-12' }, values: { pmi_manufacturing: 51.7 } },
    { geoCode: 'IE', geoName: 'Ireland', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 55.1, pmi_services: 54.5 } },
    // ── Europe du Sud ────────────────────────────────────────────────────
    { geoCode: 'IT', geoName: 'Italy', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 50.6, pmi_services: 49.1 } },
    { geoCode: 'ES', geoName: 'Spain', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 52.3, pmi_services: 51.5 } },
    { geoCode: 'GR', geoName: 'Greece', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 54.1 } },
    // ── Europe centrale & orientale ──────────────────────────────────────
    { geoCode: 'PL', geoName: 'Poland', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 50.5 } },
    { geoCode: 'CZ', geoName: 'Czechia', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 55.7 } },
    { geoCode: 'HU', geoName: 'Hungary', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 52.1 } },
    { geoCode: 'RO', geoName: 'Romania', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 47.8 } },
    // ── Amérique du Nord & Océanie ────────────────────────────────────────
    { geoCode: 'US', geoName: 'United States', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 52.2, pmi_services: 51.7 } },
    { geoCode: 'CA', geoName: 'Canada', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 50.1, pmi_services: 47.7 } },
    { geoCode: 'AU', geoName: 'Australia', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 45.7, pmi_services: 42.4 } },
    { geoCode: 'NZ', geoName: 'New Zealand', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 54.1, pmi_services: 51 } },
    // ── Asie de l'Est ────────────────────────────────────────────────────
    { geoCode: 'JP', geoName: 'Japan', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 54.8, pmi_services: 52.7 } },
    { geoCode: 'CN', geoName: 'China', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 51.6, pmi_services: 51.4 } },
    { geoCode: 'KR', geoName: 'South Korea', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 52.4 } },
    { geoCode: 'TW', geoName: 'Taiwan', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 55.7 } },
    { geoCode: 'HK', geoName: 'Hong Kong', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 49.2 } },
    { geoCode: 'MN', geoName: 'Mongolia', dataYear: 2026, months: { pmi_manufacturing: '2026-09', pmi_services: '2026-09' }, values: { pmi_manufacturing: 46.4, pmi_services: 39.9 } },
    // ── Asie du Sud-Est ──────────────────────────────────────────────────
    { geoCode: 'SG', geoName: 'Singapore', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 51.5 } },
    { geoCode: 'MY', geoName: 'Malaysia', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 50 } },
    { geoCode: 'TH', geoName: 'Thailand', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 55.3 } },
    { geoCode: 'ID', geoName: 'Indonesia', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 54.8 } },
    { geoCode: 'VN', geoName: 'Vietnam', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 52.1 } },
    { geoCode: 'PH', geoName: 'Philippines', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 48.4 } },
    { geoCode: 'MM', geoName: 'Myanmar', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 46.3 } },
    // ── Asie du Sud ──────────────────────────────────────────────────────
    { geoCode: 'IN', geoName: 'India', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, provisional: ['pmi_manufacturing', 'pmi_services'], values: { pmi_manufacturing: 56.5, pmi_services: 57.6 } },
    { geoCode: 'LK', geoName: 'Sri Lanka', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 53.8, pmi_services: 59.6 } },
    // ── Asie centrale ────────────────────────────────────────────────────
    { geoCode: 'KZ', geoName: 'Kazakhstan', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 46.1, pmi_services: 49.2 } },
    // ── Moyen-Orient & Afrique du Nord ───────────────────────────────────
    { geoCode: 'SA', geoName: 'Saudi Arabia', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 52.3 } },
    { geoCode: 'AE', geoName: 'United Arab Emirates', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 56 } },
    { geoCode: 'QA', geoName: 'Qatar', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 46.8 } },
    { geoCode: 'LB', geoName: 'Lebanon', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 49.3 } },
    { geoCode: 'EG', geoName: 'Egypt', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 46.4 } },
    // ── Afrique subsaharienne ────────────────────────────────────────────
    { geoCode: 'NG', geoName: 'Nigeria', dataYear: 2026, months: { pmi_services: '2026-12' }, values: { pmi_services: 53.1 } },
    { geoCode: 'KE', geoName: 'Kenya', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 53.6 } },
    { geoCode: 'ZA', geoName: 'South Africa', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 46.6 } },
    // ── Amérique Latine ──────────────────────────────────────────────────
    { geoCode: 'BR', geoName: 'Brazil', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 43.4, pmi_services: 46.8 } },
    { geoCode: 'MX', geoName: 'Mexico', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 50.2 } },
    { geoCode: 'CO', geoName: 'Colombia', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 54.5 } },
    // ── Ex-URSS ──────────────────────────────────────────────────────────
    { geoCode: 'RU', geoName: 'Russia', dataYear: 2026, months: { pmi_manufacturing: '2026-12', pmi_services: '2026-12' }, values: { pmi_manufacturing: 51.9, pmi_services: 47.6 } },
    { geoCode: 'TR', geoName: 'Turkey', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 46.8 } },
  ],
  seedDataPrev: [
    // ── Europe nordique ───────────────────────────────────────────────────
    { geoCode: 'SE', geoName: 'Sweden', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 60.5, pmi_services: 55.3 } },
    // ── Europe de l'Ouest ────────────────────────────────────────────────
    { geoCode: 'DE', geoName: 'Germany', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 55.1, pmi_services: 55.1 } },
    { geoCode: 'FR', geoName: 'France', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 47.6, pmi_services: 47.7 } },
    { geoCode: 'GB', geoName: 'United Kingdom', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 53, pmi_services: 53.3 } },
    { geoCode: 'NL', geoName: 'Netherlands', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 55 } },
    { geoCode: 'CH', geoName: 'Switzerland', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 56.7, pmi_services: 59.9 } },
    { geoCode: 'AT', geoName: 'Austria', dataYear: 2026, months: { pmi_manufacturing: '2026-11' }, values: { pmi_manufacturing: 54.2 } },
    { geoCode: 'IE', geoName: 'Ireland', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 55.2, pmi_services: 54.3 } },
    // ── Europe du Sud ────────────────────────────────────────────────────
    { geoCode: 'IT', geoName: 'Italy', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 49.4, pmi_services: 52 } },
    { geoCode: 'ES', geoName: 'Spain', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 52.2, pmi_services: 57.2 } },
    { geoCode: 'GR', geoName: 'Greece', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 53.3 } },
    // ── Europe centrale & orientale ──────────────────────────────────────
    { geoCode: 'PL', geoName: 'Poland', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 50 } },
    { geoCode: 'CZ', geoName: 'Czechia', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 55 } },
    { geoCode: 'HU', geoName: 'Hungary', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 53 } },
    { geoCode: 'RO', geoName: 'Romania', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 48.7 } },
    // ── Amérique du Nord & Océanie ────────────────────────────────────────
    { geoCode: 'US', geoName: 'United States', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 53.8, pmi_services: 53.8 } },
    { geoCode: 'CA', geoName: 'Canada', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 49.6, pmi_services: 48.1 } },
    { geoCode: 'AU', geoName: 'Australia', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 49.1, pmi_services: 46.3 } },
    { geoCode: 'NZ', geoName: 'New Zealand', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 54.7, pmi_services: 51.6 } },
    // ── Asie de l'Est ────────────────────────────────────────────────────
    { geoCode: 'JP', geoName: 'Japan', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 53.6, pmi_services: 50.9 } },
    { geoCode: 'CN', geoName: 'China', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 52, pmi_services: 50.8 } },
    { geoCode: 'KR', geoName: 'South Korea', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 51.3 } },
    { geoCode: 'TW', geoName: 'Taiwan', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 54.9 } },
    { geoCode: 'HK', geoName: 'Hong Kong', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 50.2 } },
    { geoCode: 'MN', geoName: 'Mongolia', dataYear: 2026, months: { pmi_manufacturing: '2026-08', pmi_services: '2026-08' }, values: { pmi_manufacturing: 47.2, pmi_services: 41.9 } },
    // ── Asie du Sud-Est ──────────────────────────────────────────────────
    { geoCode: 'SG', geoName: 'Singapore', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 51.4 } },
    { geoCode: 'MY', geoName: 'Malaysia', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 51 } },
    { geoCode: 'TH', geoName: 'Thailand', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 54.8 } },
    { geoCode: 'ID', geoName: 'Indonesia', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 54 } },
    { geoCode: 'VN', geoName: 'Vietnam', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 52.3 } },
    { geoCode: 'PH', geoName: 'Philippines', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 49.1 } },
    { geoCode: 'MM', geoName: 'Myanmar', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 47.6 } },
    // ── Asie du Sud ──────────────────────────────────────────────────────
    { geoCode: 'IN', geoName: 'India', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 55.7, pmi_services: 56 } },
    { geoCode: 'LK', geoName: 'Sri Lanka', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 55.3, pmi_services: 62.5 } },
    // ── Asie centrale ────────────────────────────────────────────────────
    { geoCode: 'KZ', geoName: 'Kazakhstan', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 49.4, pmi_services: 50.6 } },
    // ── Moyen-Orient & Afrique du Nord ───────────────────────────────────
    { geoCode: 'SA', geoName: 'Saudi Arabia', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 54 } },
    { geoCode: 'AE', geoName: 'United Arab Emirates', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 54.8 } },
    { geoCode: 'QA', geoName: 'Qatar', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 46.3 } },
    { geoCode: 'LB', geoName: 'Lebanon', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 49.8 } },
    { geoCode: 'EG', geoName: 'Egypt', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 47.2 } },
    // ── Afrique subsaharienne ────────────────────────────────────────────
    { geoCode: 'NG', geoName: 'Nigeria', dataYear: 2026, months: { pmi_services: '2026-11' }, values: { pmi_services: 52.9 } },
    { geoCode: 'KE', geoName: 'Kenya', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 52.5 } },
    { geoCode: 'ZA', geoName: 'South Africa', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 49.6 } },
    // ── Amérique Latine ──────────────────────────────────────────────────
    { geoCode: 'BR', geoName: 'Brazil', dataYear: 2026, months: { pmi_manufacturing: '2026-10', pmi_services: '2026-10' }, values: { pmi_manufacturing: 46.1, pmi_services: 44.5 } },
    { geoCode: 'MX', geoName: 'Mexico', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 49.5 } },
    { geoCode: 'CO', geoName: 'Colombia', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 51.7 } },
    // ── Ex-URSS ──────────────────────────────────────────────────────────
    { geoCode: 'RU', geoName: 'Russia', dataYear: 2026, months: { pmi_manufacturing: '2026-11', pmi_services: '2026-11' }, values: { pmi_manufacturing: 48.9, pmi_services: 49.2 } },
    { geoCode: 'TR', geoName: 'Turkey', dataYear: 2026, months: { pmi_manufacturing: '2026-10' }, values: { pmi_manufacturing: 47.3 } },
  ],
};

export default pmiModule;
