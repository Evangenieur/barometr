'use client';

import { memo, useState } from 'react';
import { ChevronDown, Star, X } from 'lucide-react';
import { Roomy } from '@/components/ui/Roomy';
import { DistributionBar, valueSlices } from '@/components/ui/DistributionBar';
import { ScoreDial } from '@/components/ui/ScoreDial';
import { Rolling } from '@/components/ui/Rolling';
import { Flag } from '@/components/ui/Flag';
import { CountryRankingList } from '@/components/panels/CountryRankingList';
import { AGGREGATE_DATA, isWholeSeries } from '@/lib/aggregate';
import { getDomain, getDomainForIndicator } from '@/lib/domains/registry';
import { useFavorites, useFavoritesOpen } from '@/lib/favorites';
import { leaveLinkFavorites, toggleLinkFavorites, useLinkFavorites, useLinkFavoritesOpen } from '@/lib/linkFavorites';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { formatValue } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { GlobalStats, DomainStats, IndicatorStats, Locale } from '@/lib/domains/types';

/** Derive a readable label from a data source URL */
function getSourceLabel(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const MAP: Record<string, string> = {
      'data.worldbank.org': 'World Bank',
      'worldbank.org': 'World Bank',
      'who.int': 'WHO',
      'gho.who.int': 'WHO',
      'oecd.org': 'OECD',
      'stats.oecd.org': 'OECD',
      'transparency.org': 'Transparency Intl',
      'un.org': 'United Nations',
      'data.un.org': 'United Nations',
      'hdr.undp.org': 'UNDP',
      'ilo.org': 'ILO',
      'imf.org': 'IMF',
      'numbeo.com': 'Numbeo',
      'sipri.org': 'SIPRI',
      'visionofhumanity.org': 'Vision of Humanity',
      'apps.who.int': 'WHO',
      'ec.europa.eu': 'Eurostat',
      'eurostat.ec.europa.eu': 'Eurostat',
    };
    return MAP[host] ?? host;
  } catch {
    return 'Source';
  }
}

type RankedCountry = { geoCode: string; geoName: string; score: number; rank: number; rawValue?: number };

interface GlobalStatsPanelProps {
  stats: GlobalStats | DomainStats | IndicatorStats;
  mode: 'global' | 'domain' | 'indicator';
  locale: Locale;
  rankedCountries: RankedCountry[];
  activeCountryCode: string | null;
  /** From the ranking: follows it there, or stops */
  onCountryFollow: (geoCode: string) => void;
  /** A long press: compared with the one followed, or no longer */
  onCountryHold: (geoCode: string) => void;
  compared: string[];
  /** Opens its panel */
  onCountrySelect: (geoCode: string) => void;
  activeDomainId: string | null;
  activeIndicatorId: string | null;
  /** Years behind the figures, when the map shows a past one */
  pastYears?: string | undefined;
  /** What the number of ranked countries covers, for the year shown */
  rankingNote: string;
  /** The longest it gets over the years; '' when there is never one */
  longestNote: string;
  /** The years can play */
  hasPast: boolean;
  /** Unit of the raw values in the ranking (e.g. "ans", "% GDP") */
  rawUnit?: string;
}

export const GlobalStatsPanel = memo(function GlobalStatsPanel({
  stats,
  mode,
  locale,
  rankedCountries,
  activeCountryCode,
  onCountryFollow,
  onCountryHold,
  compared,
  onCountrySelect,
  activeDomainId,
  activeIndicatorId,
  pastYears,
  rankingNote,
  longestNote,
  hasPast,
  rawUnit,
}: GlobalStatsPanelProps) {
  const [showRanking, setShowRanking] = useState(true);

  // Starred countries, best rank first; those without a figure here stay listed, at the end
  const ownCodes = useFavorites();
  const own = useFavoritesOpen();
  // Those of whoever shared the link come in their place, until the visitor keeps them or goes back to their own
  const linkCodes = useLinkFavorites();
  const isLinkOpen = useLinkFavoritesOpen();
  const favoriteCodes = linkCodes ?? ownCodes;
  const [showFavorites, toggleFavorites] = linkCodes ? [isLinkOpen, toggleLinkFavorites] : own;
  const favoritesLabel = ui(linkCodes ? 'linkFavorites' : 'favorites', locale);
  const favorites = [
    ...rankedCountries.filter((c) => favoriteCodes.includes(c.geoCode)),
    ...AGGREGATE_DATA
      .filter((a) => favoriteCodes.includes(a.geoCode) && !rankedCountries.some((c) => c.geoCode === a.geoCode))
      .map((a) => ({ geoCode: a.geoCode, geoName: a.geoName, score: -1, rank: null })),
  ];

  // The country followed stays in sight, at the end, the years it has no figure
  const missing = rankedCountries.some((c) => c.geoCode === activeCountryCode) ? undefined
    : AGGREGATE_DATA.find((a) => a.geoCode === activeCountryCode);
  const entries = missing ? [...rankedCountries, { geoCode: missing.geoCode, geoName: missing.geoName, score: -1, rank: null }] : rankedCountries;
  const isWhole = activeIndicatorId !== null && isWholeSeries(activeIndicatorId);

  // More is neither better nor worse: the average of the figures takes the place of the score
  const activeIndicator = activeIndicatorId === null ? undefined : getDomainForIndicator(activeIndicatorId)?.definition.indicators.find((i) => i.id === activeIndicatorId);
  const neutral = activeIndicator?.neutral ? activeIndicator : undefined;
  const figures = neutral ? rankedCountries.flatMap((c) => c.rawValue ?? []) : [];

  const avgScore = 'worldAvgScore' in stats ? stats.worldAvgScore : stats.avgScore;
  const avgLabel = ui(mode === 'global' ? 'worldAvg' : mode === 'domain' ? 'domainAvg' : 'indicatorAvg', locale);

  // What is being measured, over which years, from which sources
  const about = (() => {
    if (mode === 'domain' && activeDomainId) {
      const mod = getDomain(activeDomainId);
      return mod ? { description: t(mod.definition.description, locale), dataYear: null, sources: [] } : null;
    }
    if (mode !== 'indicator' || !activeIndicatorId) return null;
    const mod = getDomainForIndicator(activeIndicatorId);
    const ind = mod?.definition.indicators.find((i) => i.id === activeIndicatorId);
    if (!mod || !ind) return null;
    const rows = mod.seedData.filter((row) => row.values[ind.id] !== undefined);
    const years = rows.map((row) => row.years?.[ind.id] ?? row.dataYear);
    const minYear = Math.min(...years);
    const maxYear = Math.max(...years);
    return {
      description: t(ind.description ?? mod.definition.description, locale),
      dataYear: pastYears ? pastYears : years.length === 0 ? null : minYear === maxYear ? `${maxYear}` : `${minYear}–${maxYear}`,
      // One link per organisation: several datasets often come from the same one
      sources: [...new Map(mod.definition.seedSources.map((url) => [getSourceLabel(url), url]))],
    };
  })();

  const sourceLine = (years: string | null) => (
    <>
      {years && ui('dataYears', locale, { years })}
      {about?.sources.map(([label, url]) => (
        <span key={url}>
          {' · '}
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">{label}</a>
        </span>
      ))}
    </>
  );

  return (
    <div className="flex flex-col">
      {about && (
        <div className="px-4 pt-3 text-xs text-text-secondary leading-relaxed">
          <p className="text-pretty">{about.description}</p>
          {(about.dataYear || about.sources.length > 0) && (
            <p className="mt-1.5 text-text-muted">
              {hasPast && about.dataYear ? <Roomy longest={sourceLine('0000–0000')}>{sourceLine(about.dataYear)}</Roomy> : sourceLine(about.dataYear)}
            </p>
          )}
        </div>
      )}

      <div className="px-4 pt-4 pb-5">
        {neutral ? (
          <p className="text-center text-sm text-text-secondary tabular-nums">
            <Rolling
              value={figures.length > 0 ? figures.reduce((sum, v) => sum + v, 0) / figures.length : null}
              format={(v) => formatValue(Math.round(v * 10) / 10, locale)}
              className="text-[32px] leading-none font-bold text-text-primary"
            />{' '}
            {t(neutral.unitLabel, locale)}
          </p>
        ) : <ScoreDial score={avgScore} locale={locale} />}
        <p className="text-center text-xs text-text-muted mt-1">
          {avgLabel} · {ui('nCountries', locale, { n: stats.totalCountries })}
        </p>
      </div>

      <section className="px-4 pb-5">
        <h3 className="text-xs text-text-muted mb-2">{ui('distribution', locale)}</h3>
        <DistributionBar distribution={stats.distribution} slices={neutral && valueSlices(figures, neutral, locale)} total={stats.totalCountries} locale={locale} />
      </section>

      <div className="grid grid-cols-2 border-y border-border-subtle divide-x rtl:divide-x-reverse divide-border-subtle">
        {/* From the ranking, which settles ties on the raw value */}
        <Extreme label={ui(neutral ? 'highest' : 'best', locale)} country={rankedCountries[0]} onSelect={onCountrySelect} locale={locale} />
        <Extreme label={ui(neutral ? 'lowest' : 'worst', locale)} country={rankedCountries[rankedCountries.length - 1]} onSelect={onCountrySelect} locale={locale} />
      </div>

      {/* In the sheet of small screens, what the trophy button promises comes first */}
      <section className="order-first lg:order-none">
        <h3 className="sticky top-0 z-10 bg-surface border-b border-border-subtle">
          <button
            onClick={() => setShowRanking((r) => !r)}
            className="w-full flex items-center gap-2 px-4 h-[38px] text-sm font-medium text-text-primary hover:bg-elevated transition-colors"
            aria-expanded={showRanking}
          >
            {ui('fullRanking', locale)}
            <span className="text-xs font-normal text-text-muted">{ui('nCountries', locale, { n: rankedCountries.length })}</span>
            <ChevronDown size={14} className={cn('text-text-muted transition-transform', !showRanking && '-rotate-90 rtl:rotate-90')} aria-hidden="true" />
            <span className="ms-auto text-xs font-normal text-text-muted">{rawUnit ?? ui('score100', locale)}</span>
          </button>
        </h3>
        {showRanking && (
          <div className="py-1">
            {longestNote && (
              <p className="px-4 pt-1 pb-0.5 text-2xs text-text-muted">
                <Roomy longest={longestNote}><span className="block first-letter:uppercase">{rankingNote}</span></Roomy>
              </p>
            )}
            {favorites.length > 0 && (
              <div className="mb-1 border-b border-border-subtle bg-base" role="group" aria-label={favoritesLabel}>
                <div className="flex items-stretch">
                <button
                  onClick={toggleFavorites}
                  className="flex-1 min-w-0 h-[34px] flex items-center gap-2 px-4 text-left text-xs text-text-secondary hover:bg-elevated hover:text-text-primary transition-colors"
                  aria-expanded={showFavorites}
                >
                  <span className="truncate">{favoritesLabel}</span>
                  <span className="text-text-muted tabular-nums">{favorites.length}</span>
                  <ChevronDown size={14} className={cn('text-text-muted transition-transform', !showFavorites && '-rotate-90')} aria-hidden="true" />
                </button>
                {linkCodes && (
                  // The replay goes on meanwhile
                  <>
                    {linkCodes.some((code) => !ownCodes.includes(code)) && (
                      <button
                        data-keeps-replay
                        onClick={() => leaveLinkFavorites(true)}
                        className="flex-shrink-0 flex items-center gap-1.5 px-2.5 text-xs font-medium text-text-primary hover:bg-elevated transition-colors"
                      >
                        <Star size={13} className="text-score-fair" aria-hidden="true" />
                        {ui('keepFavorites', locale)}
                      </button>
                    )}
                    <button
                      data-keeps-replay
                      onClick={() => leaveLinkFavorites(false)}
                      className="w-[40px] flex-shrink-0 flex items-center justify-center text-text-muted hover:bg-elevated hover:text-text-primary transition-colors"
                      aria-label={ui('ownFavorites', locale)}
                      title={ui('ownFavorites', locale)}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </>
                )}
                </div>
                {showFavorites && (
                  <div className="pb-1">
                    <CountryRankingList
                      entries={favorites}
                      ranking={rankedCountries}
                      activeCountryCode={activeCountryCode}
                      onCountrySelect={onCountryFollow} onCountryHold={onCountryHold} compared={compared}
                      onCountryOpen={onCountrySelect}
                      isWhole={isWhole}
                      isNeutral={neutral !== undefined}
                      view={`${activeDomainId}/${activeIndicatorId}`}
                      locale={locale}
                    />
                  </div>
                )}
              </div>
            )}
            <CountryRankingList
              isMain
              entries={entries}
              ranking={rankedCountries}
              activeCountryCode={activeCountryCode}
              onCountrySelect={onCountryFollow} onCountryHold={onCountryHold} compared={compared}
              onCountryOpen={onCountrySelect}
              isWhole={isWhole}
              isNeutral={neutral !== undefined}
              view={`${activeDomainId}/${activeIndicatorId}`}
              locale={locale}
            />
          </div>
        )}
      </section>
    </div>
  );
});

interface ExtremeProps {
  label: string;
  country: RankedCountry | undefined;
  onSelect: (geoCode: string) => void;
  locale: Locale;
}

function Extreme({ label, country, onSelect, locale }: ExtremeProps) {
  if (!country) return null;
  return (
    <button
      onClick={() => onSelect(country.geoCode)}
      className="px-4 py-2.5 text-start hover:bg-elevated transition-colors min-w-0"
    >
      <span className="block text-xs text-text-muted mb-1">{label}</span>
      <span className="flex items-center gap-2 text-sm">
        <Flag code={country.geoCode} />
        <span className="truncate text-text-secondary">{countryName(country.geoCode, country.geoName, locale)}</span>
        <span className="ms-auto font-semibold text-text-primary tabular-nums">{country.rawValue !== undefined ? formatValue(country.rawValue, locale) : country.score}</span>
      </span>
    </button>
  );
}
