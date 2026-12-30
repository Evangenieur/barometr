'use client';

import { memo, useEffect, useState } from 'react';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Flag } from '@/components/ui/Flag';
import { RankText } from '@/components/ui/RankText';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { ScoreDial } from '@/components/ui/ScoreDial';
import { TrendBadge } from '@/components/ui/TrendBadge';
import { OutlookSection } from '@/components/panels/OutlookSection';
import { PanelHeader } from '@/components/panels/PanelHeader';
import { DOMAIN_GROUPS, getDomain, getDomainsByGroup, getGroupLabel } from '@/lib/domains/registry';
import { AGGREGATE_DATA, computeGlobalStats, getCountryRank } from '@/lib/aggregate';
import { getOutlook, getOutlookRow, getOutlookYear, outlookDomainId, OUTLOOK_YEARS } from '@/lib/outlook';
import { loadArchive } from '@/lib/history';
import { getScoreColor } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { formatChange, formatHeadline, formatPeriod, formatValue, hasRaisedOrdinals, ordinalSuffix } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import type { Archive, HistoryFrame } from '@/lib/history';
import type { Locale } from '@/lib/domains/types';

type DisplayMode = 'rank' | 'value';
const DISPLAY_MODES: DisplayMode[] = ['rank', 'value'];
const DISPLAY_KEY = 'barometr.display';

interface RankProps {
  position: { rank: number; total: number };
  locale: Locale;
}

/** '25e/170' */
function Rank({ position: { rank, total }, locale }: RankProps) {
  return (
    <span dir="ltr">
      <span className="font-semibold text-text-primary">{rank}{hasRaisedOrdinals(locale) && <sup>{ordinalSuffix(rank, locale)}</sup>}</span>
      {/* Fixed width: the slashes line up from one row to the next */}
      <span className="inline-block w-[26px] text-start text-2xs font-normal text-text-secondary">
        <span aria-hidden="true">/</span><span className="sr-only"> {ui('of', locale)} </span>{total}
      </span>
    </span>
  );
}

interface CountryPanelProps {
  countryCode: string;
  countryName: string;
  activeDomainId: string | null;
  activeIndicatorId: string | null;
  /** Year on the map's dial; null: this view has none */
  year: number | null;
  /** The dial stands on the latest year: every figure is then the latest published */
  isLatest: boolean;
  /** Global scores of a past year, when the map shows them */
  pastGlobal: HistoryFrame | null;
  /** What the global score of that year rests on */
  globalNote: string | null;
  /** Movement of the score needle between two years */
  glide: string;
  onClose: () => void;
  onIndicatorSelect?: (domainId: string, indicatorId: string) => void;
  onDomainSelect: (domainId: string) => void;
  locale: Locale;
}

export const CountryPanel = memo(function CountryPanel({
  countryCode,
  countryName,
  activeDomainId,
  activeIndicatorId,
  year,
  isLatest,
  pastGlobal,
  globalNote,
  glide,
  onClose,
  onIndicatorSelect,
  onDomainSelect,
  locale,
}: CountryPanelProps) {
  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === countryCode);
  const position = getCountryRank(countryCode);

  // Past years need every series: fetched once, when a country is open next to a dial
  const [archive, setArchive] = useState<Archive | null>(null);
  const [failed, setFailed] = useState(false);
  const hasDial = year !== null;
  useEffect(() => {
    if (!hasDial) return;
    let stale = false;
    setFailed(false);
    loadArchive().then((a) => { if (!stale) setArchive(a); }, () => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [hasDial]);
  const pastYear = isLatest ? null : year;
  const shownGlobal = pastGlobal ? pastGlobal.scores[countryCode] ?? -1 : aggregate?.globalScore ?? -1;
  const globalPosition = pastGlobal ? getCountryRank(countryCode, null, null, pastGlobal) : position;

  // A rank speaks to more people than a raw figure; the choice is kept for the next visits
  const [display, setDisplay] = useState<DisplayMode>('rank');
  useEffect(() => {
    try {
      if (localStorage.getItem(DISPLAY_KEY) === 'value') setDisplay('value');
    } catch { /* storage blocked: keep the default */ }
  }, []);
  const chooseDisplay = (mode: DisplayMode) => {
    setDisplay(mode);
    try {
      localStorage.setItem(DISPLAY_KEY, mode);
    } catch { /* storage blocked: the choice lasts for this visit */ }
  };

  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(
    activeDomainId ? new Set([activeDomainId]) : new Set<string>()
  );

  const toggleDomain = (domainId: string) => {
    setExpandedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domainId)) next.delete(domainId);
      else next.add(domainId);
      return next;
    });
  };

  const header = (
    <PanelHeader
      title={countryName}
      context={pastYear !== null ? String(pastYear) : hasDial ? ui('latestFigures', locale) : undefined}
      icon={<Flag code={countryCode} className="w-[30px] h-[21px] rounded-[3px]" />}
      action={<FavoriteButton geoCode={countryCode} geoName={countryName} locale={locale} size={18} className="w-[28px] h-[28px] rounded-md hover:bg-elevated" />}
      onClose={onClose}
      locale={locale}
    />
  );

  if (!aggregate) {
    return (
      <aside className="flex flex-col flex-1 overflow-hidden" aria-label={countryName}>
        {header}
        <div className="flex-1 flex items-center justify-center text-text-muted text-sm">
          {ui('noDataAvailable', locale)}
        </div>
      </aside>
    );
  }

  const years = Object.values(aggregate.rawYears);
  const domainsByGroup = getDomainsByGroup();

  /** Figures of the year on the dial: undefined for the latest ones, null when there are none */
  const pastDomain = (id: string) => (pastYear === null ? undefined : archive?.domain(id, pastYear) ?? null);
  const pastIndicator = (id: string) => (pastYear === null ? undefined : archive?.indicator(id, pastYear) ?? null);
  const missing = archive ? ui('noFigureIn', locale, { year: pastYear ?? '' }) : ui(failed ? 'historyError' : 'loading', locale);

  // The panel opens on what the map shows, for the year it shows; the global score comes after it
  const activeView = (() => {
    const definition = activeDomainId ? getDomain(activeDomainId)?.definition : undefined;
    if (!definition) return null;
    const indicator = definition.indicators.find((i) => i.id === activeIndicatorId);
    const past = indicator ? pastIndicator(indicator.id) : pastDomain(definition.id);
    const score = (past === undefined
      ? (indicator ? aggregate.indicatorScores[indicator.id] : aggregate.domainScores[definition.id])
      : past?.scores[countryCode]) ?? -1;
    const value = !indicator ? undefined : past === undefined ? aggregate.rawValues[indicator.id] : past?.rawValues[countryCode];
    const valueYear = !indicator ? undefined : past === undefined ? aggregate.rawYears[indicator.id] : past?.valueYears[countryCode];

    // The figure before: of the raw value for an indicator, of the score for a domain
    const before = ((): { value: number; period: string } | undefined => {
      const outlookYear = getOutlookYear(definition.id);
      if (outlookYear !== null) {
        const i = OUTLOOK_YEARS.findIndex((y) => y.year === outlookYear) - 1;
        const earlier = OUTLOOK_YEARS[i]?.year;
        if (earlier === undefined) return undefined;
        const row = getOutlookRow(indicator?.id ?? null);
        const found = row ? getOutlook(countryCode)?.[row]?.[i] : aggregate.domainScores[outlookDomainId(earlier)];
        return found === undefined || found === null ? undefined : { value: found, period: String(earlier) };
      }
      if (indicator && past === undefined) return aggregate.previous[indicator.id];
      if (indicator) {
        const frame = valueYear === undefined ? null : archive?.indicator(indicator.id, valueYear - 1);
        const found = frame?.rawValues[countryCode];
        return found === undefined ? undefined : { value: found, period: String(frame!.valueYears[countryCode]) };
      }
      const found = year === null ? undefined : archive?.domain(definition.id, year - 1)?.scores[countryCode];
      return found === undefined || found === -1 ? undefined : { value: found, period: String(year! - 1) };
    })();
    const current = indicator ? value : score === -1 ? undefined : score;
    const change = before && current !== undefined ? formatChange(current - before.value, locale) : null;

    const month = indicator && past === undefined ? aggregate.rawMonths[indicator.id] : undefined;
    const period = month ?? (valueYear !== undefined ? String(valueYear) : null);
    const isProvisional = indicator !== undefined && past === undefined && aggregate.provisional.includes(indicator.id);
    return {
      title: t((indicator ?? definition).label, locale),
      score,
      value: value !== undefined ? formatHeadline(value, locale) : null,
      unit: indicator ? t(indicator.unitLabel, locale) : null,
      position: past === null ? null : getCountryRank(countryCode, definition.id, indicator?.id ?? null, past),
      period: period && `${formatPeriod(period, locale)}${isProvisional ? ` · ${ui('provisional', locale)}` : ''}`,
      change: before && current !== undefined
        ? ui(change ? 'changeFrom' : 'unchangedFrom', locale, { change: change ?? '', period: formatPeriod(before.period, locale) })
        : null,
      empty: score !== -1 ? null
        : pastYear !== null ? missing
        : !indicator && definition.indicators.some((i) => aggregate.rawValues[i.id] !== undefined) ? ui('partialData', locale)
        : ui('noDataAvailable', locale),
    };
  })();

  return (
    <aside className="flex flex-col flex-1 overflow-hidden" aria-label={countryName}>
      {header}

      <div className="flex-1 overflow-y-auto">
        <div className="px-4 pt-4 pb-4 border-b border-border-subtle">
          {activeView ? (
            <div aria-live={hasDial ? undefined : 'polite'}>
              <p className="text-xs font-medium text-text-secondary mb-1.5">{activeView.title}</p>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 text-xs text-text-secondary tabular-nums space-y-0.5">
                  {activeView.empty && <p className="text-sm">{activeView.empty}</p>}
                  {activeView.value && (
                    <p className="pb-0.5">
                      <span className="text-[32px] leading-none font-bold text-text-primary">{activeView.value}</span>{' '}
                      <span className="text-sm">{activeView.unit}</span>
                    </p>
                  )}
                  {activeView.position && (
                    <p className="text-sm">
                      <RankText {...activeView.position} rankClassName="font-semibold text-text-primary" locale={locale} />
                    </p>
                  )}
                  {activeView.change && <p>{activeView.change}</p>}
                  {activeView.period && <p className="text-text-muted">{ui('dataYears', locale, { years: activeView.period })}</p>}
                </div>
                {activeView.score !== -1 && <div className="flex-shrink-0"><ScoreDial score={activeView.score} locale={locale} compact glide={glide} /></div>}
              </div>
              {/* Does not depend on the view nor on its year: said as such */}
              <p className="flex items-baseline justify-between gap-2 mt-3 pt-2.5 border-t border-border-subtle text-xs text-text-muted tabular-nums">
                <span>{ui('globalScore', locale)}{pastYear !== null && ` · ${ui('latestFigures', locale)}`}</span>
                <span className="flex-shrink-0">
                  <span dir="ltr"><span className="font-semibold text-text-secondary">{aggregate.globalScore === -1 ? '–' : aggregate.globalScore}</span>/100</span>
                  {position && (hasRaisedOrdinals(locale)
                    ? <> · {position.rank}<sup>{ordinalSuffix(position.rank, locale)}</sup> {ui('of', locale)} {position.total}</>
                    : <> · {ui('rank', locale)} <span dir="ltr">{position.rank}/{position.total}</span></>)}
                </span>
              </p>
            </div>
          ) : (
            <>
              <ScoreDial
                score={shownGlobal}
                locale={locale}
                glide={glide}
                reference={{ score: computeGlobalStats(pastGlobal ?? undefined).worldAvgScore, label: ui('worldAvg', locale) }}
              />
              {globalPosition && (
                <p className="text-center text-xs text-text-muted mt-1 tabular-nums">
                  <RankText {...globalPosition} label="rankOfRanked" locale={locale} />
                </p>
              )}
              {globalNote && <p className="text-center text-2xs text-text-muted mt-1">{globalNote}</p>}
            </>
          )}
        </div>

        <OutlookSection aggregate={aggregate} activeYear={getOutlookYear(activeDomainId)} onDomainSelect={onDomainSelect} locale={locale} />

        <div className="flex items-center justify-between gap-2 px-4 pt-3 text-xs text-text-muted">
          <span id="display-mode">{ui('showAs', locale)}</span>
          <div role="group" aria-labelledby="display-mode" className="flex border border-border-subtle rounded-md p-0.5">
            {DISPLAY_MODES.map((mode) => (
              <button
                key={mode}
                onClick={() => chooseDisplay(mode)}
                aria-pressed={display === mode}
                className={cn(
                  'h-[24px] px-2.5 rounded transition-colors duration-100',
                  display === mode ? 'bg-elevated text-text-primary font-medium' : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {ui(mode, locale)}
              </button>
            ))}
          </div>
        </div>

        {DOMAIN_GROUPS.map((group) => {
          const domains = (domainsByGroup.get(group.id) ?? []).filter(
            (mod) => mod.definition.indicators.some((ind) => aggregate.indicatorScores[ind.id] !== undefined)
          );
          if (domains.length === 0) return null;

          return (
            <section key={group.id} className="py-2 border-b border-border-subtle last:border-b-0">
              <h3 className="px-4 py-1 text-xs text-text-muted">{getGroupLabel(group.id, locale)}</h3>
              {domains.map(({ definition }) => {
                const past = pastDomain(definition.id);
                const pastScore = past?.scores[countryCode] ?? -1;
                const domainScore = past === undefined ? aggregate.domainScores[definition.id] : pastScore === -1 ? undefined : pastScore;
                const isActive = activeDomainId === definition.id;
                const isExpanded = expandedDomains.has(definition.id);
                const domainPosition = display === 'rank' && past !== null ? getCountryRank(countryCode, definition.id, null, past) : null;

                return (
                  <div key={definition.id} className={cn(isExpanded && 'bg-base')}>
                    <button
                      onClick={() => toggleDomain(definition.id)}
                      className={cn(
                        'flex items-center gap-2 w-full h-[34px] ps-4 pe-3 text-start text-sm transition-colors duration-100 hover:bg-elevated hover:text-text-primary',
                        isActive || isExpanded ? 'text-text-primary' : 'text-text-secondary'
                      )}
                      aria-expanded={isExpanded}
                    >
                      <DomainIcon definition={definition} size={15} className="text-text-muted flex-shrink-0" />
                      <span className={cn('flex-1 min-w-0 truncate', isActive && 'font-medium')}>{t(definition.label, locale)}</span>
                      {domainScore === undefined ? (
                        // Too few figures for a score: the ones we have stay readable below
                        <span className="text-2xs text-text-muted flex-shrink-0">{pastYear !== null ? '–' : ui('partialData', locale)}</span>
                      ) : (
                        <>
                          <ScoreBar score={domainScore} className={cn('flex-shrink-0', domainPosition ? 'w-[28px]' : 'w-[48px]')} />
                          <span className={cn('text-end font-semibold text-text-primary tabular-nums flex-shrink-0', domainPosition ? 'w-[62px]' : 'w-[24px]')}>
                            {domainPosition ? <Rank position={domainPosition} locale={locale} /> : domainScore}
                          </span>
                        </>
                      )}
                      <TrendBadge trend={(pastYear === null && aggregate.domainTrends[definition.id]) || 'nodata'} locale={locale} />
                    </button>

                    {isExpanded && (
                      <div className="pb-2">
                        {definition.indicators.map((ind) => {
                          if (aggregate.indicatorScores[ind.id] === undefined) return null;
                          const pastInd = pastIndicator(ind.id);
                          const indScore = pastInd === undefined ? aggregate.indicatorScores[ind.id]! : pastInd?.scores[countryCode] ?? -1;
                          const rawValue = pastInd === undefined ? aggregate.rawValues[ind.id] : pastInd?.rawValues[countryCode];
                          const rawYear = pastInd === undefined ? aggregate.rawYears[ind.id] : pastInd?.valueYears[countryCode];
                          const period = (pastInd === undefined ? aggregate.rawMonths[ind.id] : undefined) ?? (rawYear !== undefined ? String(rawYear) : null);
                          const previous = aggregate.previous[ind.id];
                          const isIndActive = activeIndicatorId === ind.id;
                          const indPosition = display === 'rank' && rawValue !== undefined ? getCountryRank(countryCode, definition.id, ind.id, pastInd ?? undefined) : null;

                          return (
                            <button
                              key={ind.id}
                              className={cn(
                                'flex items-start gap-2 w-full ps-4 pe-3 py-1.5 text-start text-xs transition-colors duration-100 hover:bg-elevated',
                                isIndActive && 'bg-elevated'
                              )}
                              onClick={() => onIndicatorSelect?.(definition.id, ind.id)}
                            >
                              <span className="w-[15px] flex justify-center pt-[5px] flex-shrink-0" aria-hidden="true">
                                <span className="w-[7px] h-[7px] rounded-[2px]" style={{ backgroundColor: getScoreColor(indScore) }} />
                              </span>
                              <span className="flex-1 min-w-0 text-text-secondary">
                                {t(ind.label, locale)}
                                {(ind.weight === 0 || definition.inGlobalScore === false) && <span className="text-2xs text-text-muted"> · {ui('notScored', locale)}</span>}
                              </span>
                              <span className="text-end flex-shrink-0 max-w-[45%] tabular-nums">
                                {rawValue === undefined ? (
                                  <span className="text-2xs text-text-muted">{missing}</span>
                                ) : indPosition ? (
                                  <Rank position={indPosition} locale={locale} />
                                ) : (
                                  <>
                                    <span className="font-semibold text-text-primary">{formatValue(rawValue, locale)}</span>
                                    {' '}<span className="text-text-secondary">{t(ind.unitLabel, locale)}</span>
                                  </>
                                )}
                                {period !== null && rawValue !== undefined && (
                                  <span className="block text-2xs text-text-muted">
                                    {indPosition && `${formatValue(rawValue, locale)} ${t(ind.unitLabel, locale)} · `}
                                    {formatPeriod(period, locale)}
                                    {pastYear === null && aggregate.provisional.includes(ind.id) && ` · ${ui('provisional', locale)}`}
                                  </span>
                                )}
                              </span>
                              <TrendBadge
                                trend={(pastYear === null && aggregate.indicatorTrends[ind.id]) || 'nodata'}
                                locale={locale}
                                since={previous && `${formatValue(previous.value, locale)} (${formatPeriod(previous.period, locale)})`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}

        {pastYear === null && (
          <p className="px-4 py-3 text-xs text-text-muted">
            {ui('dataYears', locale, { years: `${Math.min(...years)}–${Math.max(...years)}` })}
          </p>
        )}
      </div>
    </aside>
  );
});
