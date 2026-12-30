'use client';

/** The long explanations, read on the About page or inside the information panel */
import { ExternalLink } from 'lucide-react';
import { DomainAccordion } from '@/components/about/DomainAccordion';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { ABOUT_TEXT, CREDITS, REPOSITORY } from '@/lib/about';
import { getAllDomains, getDomainsByGroup, DOMAIN_GROUPS } from '@/lib/domains/registry';
import { BANDS, BAND_COLORS, WEATHER_CONFIG } from '@/lib/scoring';
import { cn } from '@/lib/utils/cn';
import { t } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

interface SectionProps {
  locale: Locale;
  /** The panel carries the title itself, and draws no frames */
  inPanel?: boolean;
}

export function aboutText(key: string, locale: Locale): string {
  return ABOUT_TEXT[key] ? t(ABOUT_TEXT[key], locale) : key;
}
const tx = aboutText;

function Title({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-bold text-text-primary border-b border-border-subtle pb-3">{children}</h2>;
}

// ─── Code example (language-agnostic) ─────────────────────────────────────────

const EXAMPLE_DOMAIN_CODE = `// lib/domains/education/index.ts
import type { DomainModule } from '@/lib/domains/types';

const educationModule: DomainModule = {
  definition: {
    id: 'education',
    label: { fr: 'Éducation', en: 'Education' },
    description: { fr: '...', en: '...' },
    icon: '📚',
    group: 'society',
    active: true,
    seedSources: ['https://www.oecd.org/pisa/'],
    indicators: [
      {
        id: 'pisa_score',
        label: { fr: 'Score PISA moyen', en: 'Average PISA score' },
        unit: 'index',
        unitLabel: { fr: 'points', en: 'points' },
        direction: 'higher_is_better',
        weight: 4,
        thresholds: { excellent: 520, good: 490, fair: 460, poor: 430 },
        minValue: 300,
        maxValue: 600,
      },
    ],
  },
  seedData: [
    { geoCode: 'JP', geoName: 'Japan', dataYear: 2022, values: { pisa_score: 529 } },
    // ...
  ],
};
export default educationModule;`;

export function MethodSection({ locale, inPanel = false }: SectionProps) {
  const steps = [
    { step: '01', titleKey: 'step01Title', descKey: 'step01Desc' },
    { step: '02', titleKey: 'step02Title', descKey: 'step02Desc' },
    { step: '03', titleKey: 'step03Title', descKey: 'step03Desc' },
  ];
  const cell = inPanel ? 'pe-3 py-2' : 'px-4 py-2';
  return (
    <section id="method" className={inPanel ? 'space-y-5' : 'space-y-6 scroll-mt-16'}>
      {!inPanel && <Title>{tx('howItWorks', locale)}</Title>}

      <div className={inPanel ? 'space-y-4' : 'grid md:grid-cols-3 gap-4'}>
        {steps.map(({ step, titleKey, descKey }) => (
          <div key={step} className={cn(!inPanel && 'bg-surface border border-border-default rounded-lg p-4')}>
            {!inPanel && <div className="text-text-muted text-sm tabular-nums mb-2">{step}</div>}
            <h3 className={cn('text-md font-semibold text-text-primary', inPanel ? 'mb-1' : 'mb-2')}>{tx(titleKey, locale)}</h3>
            <p className="text-sm text-text-secondary leading-relaxed">{tx(descKey, locale)}</p>
          </div>
        ))}
      </div>

      {/* Thresholds table */}
      <div className={cn(!inPanel && 'bg-surface border border-border-default rounded-lg overflow-hidden')}>
        <div className={inPanel ? 'pb-1' : 'px-4 py-3 border-b border-border-subtle'}>
          <h3 className="text-sm font-semibold text-text-primary">{tx('scoreWeatherTitle', locale)}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle">
                <th className={cn(cell, 'text-start text-text-muted font-medium')}>{tx('thScore', locale)}</th>
                <th className={cn(cell, 'text-start text-text-muted font-medium')}>{tx('thWeather', locale)}</th>
                <th className={cn(cell, 'text-start text-text-muted font-medium')}>{tx('thLabel', locale)}</th>
                <th className={cn(cell, 'text-start text-text-muted font-medium')}>{tx('thColor', locale)}</th>
              </tr>
            </thead>
            <tbody>
              {[...BANDS].reverse().map(({ band, min, max }) => (
                <tr key={band} className="border-b border-border-subtle last:border-b-0">
                  <td className={cn(cell, 'text-text-primary tabular-nums')}><span dir="ltr">{min}–{max === 100 ? 100 : max - 1}</span></td>
                  <td className={cell}><WeatherIcon band={band} size={26} /></td>
                  <td className={cn(cell, 'font-medium text-text-primary')}>{t(WEATHER_CONFIG[band].label, locale)}</td>
                  <td className={cell}>
                    <span className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
                      <span className="w-[14px] h-[14px] rounded-[3px]" style={{ backgroundColor: BAND_COLORS[band] }} aria-hidden="true" />
                      <span dir="ltr">{BAND_COLORS[band]}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function DomainsSection({ locale, inPanel = false }: SectionProps) {
  const domainsByGroup = getDomainsByGroup();
  return (
    <section id="domains" className={inPanel ? 'space-y-5' : 'space-y-6 scroll-mt-16'}>
      {!inPanel && <Title>{tx('activeDomains', locale)} ({getAllDomains().length})</Title>}

      {DOMAIN_GROUPS.map((group) => {
        const domainsInGroup = domainsByGroup.get(group.id);
        if (!domainsInGroup || domainsInGroup.length === 0) return null;
        return (
          <div key={group.id} className={inPanel ? 'space-y-1' : 'space-y-3'}>
            <h3 className="text-sm text-text-muted">
              {t(group.label, locale)}
            </h3>
            <div className={inPanel ? '-mx-2' : 'space-y-2'}>
              {domainsInGroup.map((mod) => (
                <DomainAccordion key={mod.definition.id} mod={mod} inPanel={inPanel} locale={locale} />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function ContributionSection({ locale, inPanel = false }: SectionProps) {
  return (
    <section id="guide" className={cn('space-y-6', !inPanel && 'scroll-mt-16')}>
      {!inPanel && <Title>{tx('contributionGuide', locale)}</Title>}

      <div className="prose-style space-y-4 text-sm text-text-secondary leading-relaxed">
        <p>
          {tx('contributionIntro', locale)}{' '}
          <a
            href={REPOSITORY}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent-blue hover:underline"
          >
            GitHub
            <ExternalLink size={11} aria-hidden="true" />
          </a>.
          {' '}
          {tx('contributionCTA', locale)
            .split(/<\/?pr>/g)
            .map((part, i) =>
              i === 1 ? (
                <strong key={i} className="text-text-primary">{part}</strong>
              ) : (
                <span key={i}>{part}</span>
              )
            )}
        </p>

        <p>
          {tx('contributionOneFile', locale)
            .split(/<\/?strong>/g)
            .map((part, i) =>
              i === 1 ? (
                <strong key={i} className="text-text-primary">{part}</strong>
              ) : (
                <span key={i}>{part}</span>
              )
            )}
          {' '}<code dir="ltr" className="font-mono text-accent-blue bg-elevated px-1.5 py-0.5 rounded text-xs">lib/domains/registry.ts</code>.
        </p>

        <ol className="list-decimal list-inside space-y-2 text-text-secondary">
          <li>
            {tx('step1', locale)}{' '}
            <a href={REPOSITORY} target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">github.com/Evangenieur/barometr</a>
          </li>
          <li>
            {tx('step2', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">lib/domains/&lt;domain-name&gt;/index.ts</code>
          </li>
          <li>
            {tx('step3', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">DomainModule</code>{' '}
            {tx('step3detail', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">definition</code>{' '}
            {tx('step3and', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">seedData</code>
          </li>
          <li>
            {tx('step4', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">registry.ts</code>{' '}
            {tx('step4detail', locale)}{' '}
            <code dir="ltr" className="font-mono text-xs text-text-primary bg-elevated px-1 rounded">ALL_DOMAIN_MODULES</code>
          </li>
          <li>
            {tx('step5', locale)
              .split(/<\/?pr>/g)
              .map((part, i) =>
                i === 1 ? (
                  <strong key={i} className="text-text-primary">{part}</strong>
                ) : (
                  <span key={i}>{part}</span>
                )
              )}
          </li>
        </ol>
      </div>

      {/* Code example */}
      <div className={cn('bg-base rounded-lg overflow-hidden', !inPanel && 'border border-border-default')}>
        <div className={cn('px-4 py-2 flex items-center justify-between', !inPanel && 'bg-surface border-b border-border-subtle')}>
          <span className="text-xs text-text-muted font-mono">{tx('codeExampleLabel', locale)} — lib/domains/education/index.ts</span>
        </div>
        <pre dir="ltr" className="p-4 text-xs font-mono text-text-secondary overflow-x-auto leading-relaxed">
          <code>{EXAMPLE_DOMAIN_CODE}</code>
        </pre>
      </div>
    </section>
  );
}

export function SourcesSection({ locale, inPanel = false }: SectionProps) {
  return (
    <section id="sources" className={cn(!inPanel && 'space-y-4 scroll-mt-16')}>
      {!inPanel && <Title>{tx('creditsTitle', locale)}</Title>}

      <div className={inPanel ? '-mx-2' : 'grid sm:grid-cols-2 gap-3'}>
        {CREDITS.map(({ name, url }) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
                  'flex items-center gap-2 transition-colors text-sm text-text-secondary hover:text-text-primary',
                  inPanel ? 'min-h-[40px] px-2 rounded-md hover:bg-white/5' : 'p-3 bg-surface border border-border-default rounded-lg hover:bg-elevated hover:border-border-strong'
                )}
          >
            <ExternalLink size={13} className="flex-shrink-0 text-accent-blue" aria-hidden="true" />
            <span>{t(name, locale)}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
