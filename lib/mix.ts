/**
 * Average of several figures circled in the country panel, shown on the map as a domain of its own.
 * Its id holds what it is made of (mix-d-fiscal.i-pisa_score), so that a link is enough to find it again.
 *
 * Plain average of the scores, for the countries that have them all.
 */
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { getDomain, getDomainForIndicator, registerDomain, unregisterDomain } from '@/lib/domains/registry';
import { LOCALES } from '@/lib/i18n/locales';
import { MARK_SEPARATOR, MIX_PREFIX as PREFIX, readMarks } from '@/lib/marks';
import { t, ui } from '@/lib/utils/i18n';
import type { DomainDefinition, IndicatorDefinition, Locale } from '@/lib/domains/types';

export interface MixMember {
  /** null: the global score */
  domain: DomainDefinition | null;
  /** null: the score of the domain */
  indicator: IndicatorDefinition | null;
}

/** Same id whatever the order they were circled in */
export const mixId = (rowMarks: string[]): string => PREFIX + [...rowMarks].sort().join(MARK_SEPARATOR);

export function markMember(mark: string): MixMember | null {
  if (mark === 'global') return { domain: null, indicator: null };
  const id = mark.slice(2);
  if (mark.startsWith('d-')) {
    const domain = getDomain(id)?.definition;
    return domain ? { domain, indicator: null } : null;
  }
  const domain = getDomainForIndicator(id)?.definition;
  const indicator = domain?.indicators.find((i) => i.id === id);
  return domain && indicator ? { domain, indicator } : null;
}

/** The last ones asked for: an address can name any of them */
const MAX_KEPT = 50;
const kept = new Map<string, MixMember[]>();

export const getMix = (domainId: string): MixMember[] | undefined => kept.get(domainId);

/** Text written in the language it is read in */
const inEachLanguage = (write: (locale: Locale) => string): Record<string, string> =>
  Object.defineProperties({}, Object.fromEntries(LOCALES.map(({ id }) => [id, { enumerable: true, get: () => write(id) }])));

/** To call before anything reads this domain. Any other id is left alone. */
export function ensureMix(domainId: string | null | undefined): void {
  if (!domainId?.startsWith(PREFIX) || kept.has(domainId)) return;
  const members = readMarks(domainId.slice(PREFIX.length)).flatMap((mark) => markMember(mark) ?? []);
  if (members.length < 2) return;

  const [oldest] = kept.keys();
  if (kept.size >= MAX_KEPT && oldest !== undefined) {
    kept.delete(oldest);
    unregisterDomain(oldest);
    for (const { domainScores } of AGGREGATE_DATA) delete domainScores[oldest];
  }
  kept.set(domainId, members);
  for (const { domainScores, indicatorScores, globalScore } of AGGREGATE_DATA) {
    const scores = members.map(({ domain, indicator }) =>
      indicator ? indicatorScores[indicator.id] : domain ? domainScores[domain.id] : globalScore);
    const score = averageOfAll(scores);
    if (score !== undefined) domainScores[domainId] = score;
  }
  registerDomain({
    definition: {
      id: domainId,
      label: inEachLanguage((locale) => ui('mixOf', locale, { n: members.length })),
      description: inEachLanguage((locale) => `${ui('mixAbout', locale)} ${members.map(({ domain, indicator }) => { const part = indicator ?? domain; return part ? t(part.label, locale) : ui('globalScore', locale); }).join(' · ')}`),
      icon: 'Layers',
      group: '',
      indicators: [],
      active: true,
      inGlobalScore: false,
      seedSources: [],
    },
    seedData: [],
  });
}

/** Its past years then rest on fewer domains than today's figures */
export const mixesGlobal = (domainId: string | null): boolean =>
  domainId !== null && !!getMix(domainId)?.some(({ domain }) => domain === null);

/** undefined when one of them is missing */
export function averageOfAll(scores: Array<number | undefined>): number | undefined {
  let total = 0;
  for (const score of scores) {
    if (score === undefined || score === -1) return undefined;
    total += score;
  }
  return Math.round(total / scores.length);
}
