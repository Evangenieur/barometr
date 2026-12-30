'use client';

import { useState } from 'react';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { Flag } from '@/components/ui/Flag';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { ScoreDial } from '@/components/ui/ScoreDial';
import { TrendBadge } from '@/components/ui/TrendBadge';
import { OutlookSection } from '@/components/panels/OutlookSection';
import { PanelHeader } from '@/components/panels/PanelHeader';
import { DOMAIN_GROUPS, getDomainsByGroup, getGroupLabel } from '@/lib/domains/registry';
import { AGGREGATE_DATA, computeGlobalStats } from '@/lib/aggregate';
import { getScoreColor } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { formatPeriod, formatValue, ordinalSuffix } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import type { Locale } from '@/lib/domains/types';

interface CountryPanelProps {
  countryCode: string;
  countryName: string;
  activeDomainId: string | null;
  activeIndicatorId: string | null;
  onClose: () => void;
  onIndicatorSelect?: (domainId: string, indicatorId: string) => void;
  locale: Locale;
}

export function CountryPanel({
  countryCode,
  countryName,
  activeDomainId,
  activeIndicatorId,
  onClose,
  onIndicatorSelect,
  locale,
}: CountryPanelProps) {
  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === countryCode);
  const ranked = AGGREGATE_DATA.filter((a) => a.globalScore > 0).sort((a, b) => b.globalScore - a.globalScore);
  const rank = ranked.findIndex((a) => a.geoCode === countryCode) + 1;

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
      icon={<Flag code={countryCode} className="w-[30px] h-[21px] rounded-[3px]" />}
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

  return (
    <aside className="flex flex-col flex-1 overflow-hidden" aria-label={countryName}>
      {header}

      <div className="flex-1 overflow-y-auto">
        <div className="px-4 pt-4 pb-4 border-b border-border-subtle">
          <ScoreDial
            score={aggregate.globalScore}
            locale={locale}
            reference={{ score: computeGlobalStats().worldAvgScore, label: ui('worldAvg', locale) }}
          />
          {rank > 0 && (
            <p className="text-center text-xs text-text-muted mt-1 tabular-nums">
              {rank}<sup>{ordinalSuffix(rank, locale)}</sup> {ui('of', locale)} {ranked.length} {ui('countriesRanked', locale)}
            </p>
          )}
        </div>

        <OutlookSection countryCode={countryCode} locale={locale} />

        {DOMAIN_GROUPS.map((group) => {
          const domains = (domainsByGroup.get(group.id) ?? []).filter(
            (mod) => aggregate.domainScores[mod.definition.id] !== undefined
          );
          if (domains.length === 0) return null;

          return (
            <section key={group.id} className="py-2 border-b border-border-subtle last:border-b-0">
              <h3 className="px-4 py-1 text-xs text-text-muted">{getGroupLabel(group.id, locale)}</h3>
              {domains.map(({ definition }) => {
                const domainScore = aggregate.domainScores[definition.id]!;
                const isActive = activeDomainId === definition.id;
                const isExpanded = expandedDomains.has(definition.id);

                return (
                  <div key={definition.id} className={cn(isExpanded && 'bg-base')}>
                    <button
                      onClick={() => toggleDomain(definition.id)}
                      className={cn(
                        'flex items-center gap-2 w-full h-[34px] pl-4 pr-3 text-left text-sm transition-colors duration-100 hover:bg-elevated hover:text-text-primary',
                        isActive || isExpanded ? 'text-text-primary' : 'text-text-secondary'
                      )}
                      aria-expanded={isExpanded}
                    >
                      <DomainIcon definition={definition} size={15} className="text-text-muted flex-shrink-0" />
                      <span className={cn('flex-1 min-w-0 truncate', isActive && 'font-medium')}>{t(definition.label, locale)}</span>
                      <ScoreBar score={domainScore} className="w-[48px] flex-shrink-0" />
                      <span className="w-[24px] text-right font-semibold text-text-primary tabular-nums flex-shrink-0">{domainScore}</span>
                      <TrendBadge trend={aggregate.domainTrends[definition.id] ?? 'nodata'} locale={locale} />
                    </button>

                    {isExpanded && (
                      <div className="pb-2">
                        {definition.indicators.map((ind) => {
                          const indScore = aggregate.indicatorScores[ind.id];
                          const rawValue = aggregate.rawValues[ind.id];
                          const rawYear = aggregate.rawYears[ind.id];
                          if (indScore === undefined || rawValue === undefined) return null;
                          const period = aggregate.rawMonths[ind.id] ?? (rawYear !== undefined ? String(rawYear) : null);
                          const previous = aggregate.previous[ind.id];
                          const isIndActive = activeIndicatorId === ind.id;

                          return (
                            <button
                              key={ind.id}
                              className={cn(
                                'flex items-start gap-2 w-full pl-4 pr-3 py-1.5 text-left text-xs transition-colors duration-100 hover:bg-elevated',
                                isIndActive && 'bg-elevated'
                              )}
                              onClick={() => onIndicatorSelect?.(definition.id, ind.id)}
                            >
                              <span className="w-[15px] flex justify-center pt-[5px] flex-shrink-0" aria-hidden="true">
                                <span className="w-[7px] h-[7px] rounded-[2px]" style={{ backgroundColor: getScoreColor(indScore) }} />
                              </span>
                              <span className="flex-1 min-w-0 text-text-secondary">{t(ind.label, locale)}</span>
                              <span className="text-right flex-shrink-0 max-w-[45%] tabular-nums">
                                <span className="font-semibold text-text-primary">{formatValue(rawValue, locale)}</span>
                                {' '}<span className="text-text-secondary">{t(ind.unitLabel, locale)}</span>
                                {period !== null && (
                                  <span className="block text-2xs text-text-muted">
                                    {formatPeriod(period, locale)}
                                    {aggregate.provisional.includes(ind.id) && ` · ${ui('provisional', locale)}`}
                                    {aggregate.unverified.includes(ind.id) && ` · ${ui('unverified', locale)}`}
                                  </span>
                                )}
                              </span>
                              <TrendBadge
                                trend={aggregate.indicatorTrends[ind.id] ?? 'nodata'}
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

        <p className="px-4 py-3 text-xs text-text-muted">
          {ui('data', locale)} {Math.min(...years)}–{Math.max(...years)}
        </p>
      </div>
    </aside>
  );
}
