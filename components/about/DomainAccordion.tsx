'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, ExternalLink } from 'lucide-react';
import { DomainIcon } from '@/components/ui/DomainIcon';
import type { DomainModule, Locale } from '@/lib/domains/types';
import { t, ui } from '@/lib/utils/i18n';
import { localeInfo } from '@/lib/i18n/locales';
import { formatPercent } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface DomainAccordionProps {
  mod: DomainModule;
  locale?: Locale;
  /** Narrow and without frames */
  inPanel?: boolean | undefined;
}

export function DomainAccordion({ mod, locale = 'fr', inPanel = false }: DomainAccordionProps) {
  const [open, setOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const { definition } = mod;
  const totalWeight = definition.indicators.reduce((s, i) => s + i.weight, 0);

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      id={`domain-${definition.id}`}
      className={cn(!inPanel && 'border border-border-default rounded-lg overflow-hidden')}
    >
      {/* Header */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-3 w-full text-start transition-colors duration-100',
          inPanel ? 'min-h-[48px] px-2 py-1.5 rounded-md hover:bg-white/5' : 'px-4 py-3',
          inPanel ? null : open
            ? 'bg-elevated border-b border-border-subtle'
            : 'bg-surface hover:bg-elevated'
        )}
        aria-expanded={open}
      >
        <DomainIcon definition={definition} size={20} className="text-text-muted flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-md font-semibold text-text-primary">{t(definition.label, locale)}</div>
          <div className="text-xs text-text-muted truncate">{t(definition.description, locale)}</div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-xs text-text-muted whitespace-nowrap">
            {ui('nIndicators', locale, { n: definition.indicators.length })}
          </span>
          {open
            ? <ChevronDown size={16} className="text-text-muted" aria-hidden="true" />
            : <ChevronRight size={16} className="rtl:rotate-180 text-text-muted" aria-hidden="true" />
          }
        </div>
      </button>

      {/* Body */}
      <div
        style={{
          maxHeight: open ? '2000px' : '0',
          overflow: 'hidden',
          transition: 'max-height 300ms ease-out',
        }}
      >
        {/* Out of reach of the keyboard while closed */}
        <div className={cn(!inPanel && 'bg-surface', !open && 'invisible')}>
          {inPanel && (
            <ul className="px-2 pt-1 space-y-2">
              {definition.indicators.map((ind) => (
                <li key={ind.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block text-text-primary">{t(ind.label, locale)}</span>
                    <span className="block text-xs text-text-muted">
                      {t(ind.unitLabel, locale)} · {ui(ind.neutral ? 'neitherBetter' : ind.direction === 'higher_is_better' ? 'higherBetter' : 'lowerBetter', locale)}
                    </span>
                  </span>
                  <span className="flex-shrink-0 text-text-muted tabular-nums">
                    {ind.weight === 0 ? ui('notScored', locale) : formatPercent(Math.round((ind.weight / totalWeight) * 100), locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {/* Indicators table */}
          {!inPanel && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border-subtle">
                    <th className="text-start px-4 py-2 text-text-muted font-medium">{ui('indicator', locale)}</th>
                    <th className="text-start px-3 py-2 text-text-muted font-medium">{ui('unit', locale)}</th>
                    <th className="text-start px-3 py-2 text-text-muted font-medium">{ui('direction', locale)}</th>
                    <th className="text-end px-3 py-2 text-text-muted font-medium">{ui('weight', locale)}</th>
                  </tr>
                </thead>
                <tbody>
                  {definition.indicators.map((ind, i) => {
                    const pct = totalWeight > 0 ? Math.round((ind.weight / totalWeight) * 100) : 0;
                    return (
                      <tr
                        key={ind.id}
                        className={cn(
                          'border-b border-border-subtle last:border-b-0',
                          i % 2 === 0 ? 'bg-surface' : 'bg-base/30'
                        )}
                      >
                        <td className="px-4 py-2 text-text-primary font-medium">
                          {t(ind.label, locale)}
                        </td>
                        <td className="px-3 py-2 text-text-secondary">
                          {t(ind.unitLabel, locale)}
                        </td>
                        <td className="px-3 py-2">
                          <span className="whitespace-nowrap text-text-secondary">
                            {ui(ind.neutral ? 'neitherBetter' : ind.direction === 'higher_is_better' ? 'higherBetter' : 'lowerBetter', locale)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-end">
                          {ind.weight === 0 ? (
                            <span className="whitespace-nowrap text-text-muted">{ui('notScored', locale)}</span>
                          ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Weight bar */}
                            <div className="w-12 h-1 rounded-full bg-border-default overflow-hidden">
                              <div
                                className="h-full bg-accent-blue rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-text-primary tabular-nums">{formatPercent(pct, locale)}</span>
                          </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Sources */}
          <div className={inPanel ? 'px-2 pt-3 pb-4' : 'px-4 py-3 border-t border-border-subtle'}>
            <div className="text-xs text-text-muted mb-2">{ui('sources', locale)}</div>
            <ul className="space-y-1">
              {definition.seedSources.map((url) => (
                <li key={url} className="flex items-center gap-2">
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-accent-blue hover:underline flex-1 min-w-0 truncate flex items-center gap-1"
                  >
                    <ExternalLink size={11} aria-hidden="true" className="flex-shrink-0" />
                    <span dir="ltr" className="truncate">{url}</span>
                  </a>
                  <button
                    onClick={() => void handleCopy(url)}
                    className="text-text-muted hover:text-text-secondary transition-colors flex-shrink-0"
                    title={ui('copyUrl', locale)}
                    aria-label={`${ui('copyUrl', locale)}${localeInfo(locale).colon}${url}`}
                  >
                    {copiedUrl === url
                      ? <span className="text-score-good text-2xs">✓</span>
                      : <Copy size={11} aria-hidden="true" />
                    }
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
