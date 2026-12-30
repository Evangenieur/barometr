'use client';

import { useState } from 'react';
import { ChevronDown, LineChart } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { DEFAULT_OUTLOOK_YEAR, OUTLOOK_ROWS, OUTLOOK_SOURCES, OUTLOOK_YEARS, getOutlook, outlookDomainId } from '@/lib/outlook';
import { getScoreColor } from '@/lib/scoring';
import { localeInfo } from '@/lib/i18n/locales';
import { t, ui } from '@/lib/utils/i18n';
import type { CountryAggregate, Locale, SourceLocale } from '@/lib/domains/types';
import type { OutlookYear } from '@/lib/outlook';

interface OutlookSectionProps {
  aggregate: CountryAggregate;
  /** Year of the outlook on the map: open from the start, and marked in the table */
  activeYear: OutlookYear | null;
  onDomainSelect: (domainId: string) => void;
  locale: Locale;
}

const SUFFIX: Record<(typeof OUTLOOK_YEARS)[number]['kind'], Record<SourceLocale, string>> = {
  actual:   { fr: '',  en: '',  es: ''  },
  estimate: { fr: 'e', en: 'e', es: 'e' },
  forecast: { fr: 'p', en: 'f', es: 'p' },
};

const number = (value: number | null | undefined, locale: Locale, digits = 1) =>
  value === null || value === undefined
    ? '–'
    : value.toLocaleString(localeInfo(locale).tag, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Estimates and forecasts for one country, kept apart from the published figures behind the scores */
export function OutlookSection({ aggregate, activeYear, onDomainSelect, locale }: OutlookSectionProps) {
  const [isExpanded, setIsExpanded] = useState(activeYear !== null);
  const outlook = getOutlook(aggregate.geoCode);
  if (!outlook) return null;
  const shownYear = activeYear ?? DEFAULT_OUTLOOK_YEAR;
  const scoreOf = (year: OutlookYear) => aggregate.domainScores[outlookDomainId(year)];
  const currentScore = scoreOf(shownYear);
  const quarters = Object.entries(outlook.quarters ?? {});

  return (
    <section className="py-2 border-b border-border-subtle">
      <div className={cn(isExpanded && 'bg-base')}>
        <h3>
          <button
            onClick={() => setIsExpanded((open) => !open)}
            className={cn(
              'flex items-center gap-2 w-full h-[34px] ps-4 pe-3 text-start text-sm transition-colors duration-100 hover:bg-elevated hover:text-text-primary',
              isExpanded ? 'text-text-primary' : 'text-text-secondary'
            )}
            aria-expanded={isExpanded}
          >
            <LineChart size={15} className="text-text-muted flex-shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0 truncate">{ui('outlook', locale)}</span>
            {currentScore !== undefined && (
              <>
                <span className="text-2xs text-text-muted tabular-nums flex-shrink-0">{shownYear}</span>
                <ScoreBar score={currentScore} className="w-[28px] flex-shrink-0" />
                <span className="w-[24px] text-end font-semibold text-text-primary tabular-nums flex-shrink-0">{currentScore}</span>
              </>
            )}
            <ChevronDown size={14} className={cn('text-text-muted flex-shrink-0 transition-transform duration-100', !isExpanded && '-rotate-90 rtl:rotate-90')} aria-hidden="true" />
          </button>
        </h3>
        {isExpanded && (
          <div className="px-4 pt-1 pb-3 text-xs">
            <table className="w-full tabular-nums">
              <thead>
                <tr className="text-2xs text-text-muted">
                  <th scope="col"><span className="sr-only">{ui('indicator', locale)}</span></th>
                  {OUTLOOK_YEARS.map(({ year, kind }) => (
                    <th key={year} scope="col" className={cn('w-[48px] text-end pb-1', year === activeYear ? 'font-semibold text-text-primary' : 'font-normal')}>{year}{t(SUFFIX[kind], locale)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OUTLOOK_ROWS.map((row) => {
                  const values = outlook[row];
                  if (!values) return null;
                  return (
                    <tr key={row}>
                      <th scope="row" className="text-start font-normal text-text-secondary py-0.5">{ui(row, locale)}</th>
                      {OUTLOOK_YEARS.map(({ year, kind }, i) => (
                        <td key={year} className={cn('text-end', kind !== 'actual' && 'italic', year === activeYear ? 'font-semibold text-text-primary' : kind === 'actual' ? 'text-text-primary' : 'text-text-secondary')}>
                          {number(values[i], locale)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {currentScore !== undefined && (
                  <tr className="font-semibold">
                    <th scope="row" className="text-start font-medium text-text-primary pt-1.5">{ui('outlookScore', locale)}</th>
                    {OUTLOOK_YEARS.map(({ year }) => {
                      const score = scoreOf(year);
                      return (
                        <td key={year} className="text-end text-text-primary pt-1.5">
                          {score !== undefined && (
                            <span className="inline-block w-[7px] h-[7px] rounded-[2px] me-1" style={{ backgroundColor: getScoreColor(score) }} aria-hidden="true" />
                          )}
                          {score ?? '–'}
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
            <button
              onClick={() => onDomainSelect(outlookDomainId(shownYear))}
              className="mt-2 text-accent-blue hover:underline"
            >
              {ui('outlookMap', locale)}
            </button>

            {quarters.length > 0 && (
              <>
                <h4 className="text-text-secondary mt-2.5 mb-1">{ui('quarterlyGdp', locale)}</h4>
                <dl className="flex justify-between tabular-nums">
                  {quarters.map(([quarter, value]) => (
                    <div key={quarter} className="text-center">
                      <dt className="text-2xs text-text-muted">{ui('quarter', locale, { q: quarter.slice(6), year: quarter.slice(0, 4) })}</dt>
                      <dd className="text-text-primary">{number(value, locale, 2)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}

            <p className="mt-2 text-2xs text-text-muted">
              {ui('outlookNote', locale)}
              {OUTLOOK_SOURCES.filter((_, i) => i === 0 || quarters.length > 0).map(({ label, url }) => (
                <span key={url}>
                  {' '}<a href={url} target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">{t(label, locale)}</a>
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
