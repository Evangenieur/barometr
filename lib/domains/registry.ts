/**
 * Domain Registry — single place to register/de-register domains.
 * To add a domain: import its module and add it to DOMAIN_MODULES.
 * No other file needs to change.
 */
import { OUTLOOK_MODULES } from '@/lib/outlook-domains';
import { t } from '@/lib/utils/i18n';
import type { DomainGroup, DomainModule, Locale } from '@/lib/domains/types';

import healthModule from '@/lib/domains/health';
import ecologyModule from '@/lib/domains/ecology';
import corruptionModule from '@/lib/domains/corruption';
import pensionsModule from '@/lib/domains/pensions';
import costOfLivingModule from '@/lib/domains/cost-of-living';
import wellbeingModule from '@/lib/domains/wellbeing';
import fiscalModule from '@/lib/domains/fiscal';
import educationModule from '@/lib/domains/education';
import demographicsModule from '@/lib/domains/demographics';
import securityModule from '@/lib/domains/security';
import infrastructureModule from '@/lib/domains/infrastructure';
import economicSectorsModule from '@/lib/domains/economic-sectors';
import commoditiesModule from '@/lib/domains/commodities';
import geopoliticalRiskModule from '@/lib/domains/geopolitical-risk';
import economicUncertaintyModule from '@/lib/domains/economic-uncertainty';
import digitalModule from '@/lib/domains/digital';
import equalityModule from '@/lib/domains/equality';
import waterBiodiversityModule from '@/lib/domains/water-biodiversity';
import climateRiskModule from '@/lib/domains/climate-risk';
import pmiModule from '@/lib/domains/pmi';
import inflationModule from '@/lib/domains/inflation';
import consumerConfidenceModule from '@/lib/domains/consumer-confidence';
import freedomModule from '@/lib/domains/freedom';

// ─── Domain groups ────────────────────────────────────────────────────────────

export const DOMAIN_GROUPS: DomainGroup[] = [
  { id: 'economy',     label: { fr: 'Économie',      en: 'Economy',     es: 'Economía'     } },
  { id: 'society',     label: { fr: 'Société',       en: 'Society',     es: 'Sociedad'     } },
  { id: 'security',    label: { fr: 'Sécurité',      en: 'Security',    es: 'Seguridad'    } },
  { id: 'environment', label: { fr: 'Environnement', en: 'Environment', es: 'Medio ambiente' } },
];

// ─── Domain registry ──────────────────────────────────────────────────────────

const ALL_DOMAIN_MODULES: DomainModule[] = [
  // Society
  healthModule,
  pensionsModule,
  wellbeingModule,
  educationModule,
  demographicsModule,
  infrastructureModule,
  equalityModule,
  digitalModule,
  consumerConfidenceModule,
  // Economy
  costOfLivingModule,
  fiscalModule,
  economicSectorsModule,
  commoditiesModule,
  economicUncertaintyModule,
  pmiModule,
  inflationModule,
  // Security
  corruptionModule,
  securityModule,
  geopoliticalRiskModule,
  freedomModule,
  // Environment
  ecologyModule,
  waterBiodiversityModule,
  climateRiskModule,
];

/**
 * Leaves out the values listed in a row's `unverified`: they are neither scored nor shown.
 * An indicator or a domain with no sourced value left disappears with them. To bring one
 * back, give its values a source and take them off the `unverified` list.
 */
function keepSourced(mod: DomainModule): DomainModule {
  const seedData = mod.seedData
    .map(({ unverified = [], ...row }) => ({
      ...row,
      values: Object.fromEntries(Object.entries(row.values).filter(([id]) => !unverified.includes(id))),
    }))
    .filter((row) => Object.keys(row.values).length > 0);
  const indicators = mod.definition.indicators.filter((ind) => seedData.some((row) => row.values[ind.id] !== undefined));
  return { ...mod, seedData, definition: { ...mod.definition, indicators } };
}

/** Map<domainId, DomainModule> — includes seed data for aggregate computation */
export const DOMAIN_REGISTRY: Map<string, DomainModule> = new Map(
  ALL_DOMAIN_MODULES
    .filter((m) => m.definition.active)
    .map(keepSourced)
    .filter((m) => m.definition.indicators.length > 0)
    .map((m) => [m.definition.id, m])
);

/** Domains by id, plus the outlook modules, which stay out of the registry and of the global score */
const LOOKUP: Map<string, DomainModule> = new Map([
  ...DOMAIN_REGISTRY,
  ...OUTLOOK_MODULES.map((m) => [m.definition.id, m] as const),
]);

/** Average chosen by the visitor (lib/mix.ts): found by its id, listed nowhere */
export function registerDomain(mod: DomainModule): void {
  LOOKUP.set(mod.definition.id, mod);
}
export function unregisterDomain(id: string): void {
  LOOKUP.delete(id);
}

/** Sorted list of active domain definitions */
export function getAllDomains(): DomainModule[] {
  return [...DOMAIN_REGISTRY.values()];
}

/** Get domain by id */
export function getDomain(id: string): DomainModule | undefined {
  return LOOKUP.get(id);
}

/** Get the domain module that owns a given indicator id */
export function getDomainForIndicator(indicatorId: string): DomainModule | undefined {
  for (const mod of LOOKUP.values()) {
    if (mod.definition.indicators.some((i) => i.id === indicatorId)) {
      return mod;
    }
  }
  return undefined;
}

/** Get group label */
export function getGroupLabel(groupId: string, locale: Locale): string {
  const group = DOMAIN_GROUPS.find((g) => g.id === groupId);
  if (!group) return groupId;
  return t(group.label, locale);
}

/** Domains grouped by group id */
export function getDomainsByGroup(): Map<string, DomainModule[]> {
  const result = new Map<string, DomainModule[]>();
  for (const group of DOMAIN_GROUPS) {
    result.set(group.id, []);
  }
  for (const mod of DOMAIN_REGISTRY.values()) {
    const groupList = result.get(mod.definition.group);
    if (groupList) {
      groupList.push(mod);
    } else {
      result.set(mod.definition.group, [mod]);
    }
  }
  // Remove empty groups
  return new Map([...result].filter(([, v]) => v.length > 0));
}

const NEUTRAL = new Set([...DOMAIN_REGISTRY.values()].flatMap((m) => m.definition.indicators.filter((i) => i.neutral).map((i) => i.id)));

/** Shown without a verdict: more is neither better nor worse */
export const isNeutral = (indicatorId: string | null | undefined): boolean => !!indicatorId && NEUTRAL.has(indicatorId);
