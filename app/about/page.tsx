'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { DomainAccordion } from '@/components/about/DomainAccordion';
import { getAllDomains, getDomainsByGroup, DOMAIN_GROUPS } from '@/lib/domains/registry';
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { BANDS, BAND_COLORS, WEATHER_CONFIG } from '@/lib/scoring';
import { ABOUT_TEXT, CREDITS } from '@/lib/about';
import { useNavigation } from '@/lib/context/NavigationContext';
import { navSearch } from '@/lib/mapMemory';
import { fill, t, ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

function tx(key: string, locale: Locale): string {
  return ABOUT_TEXT[key] ? t(ABOUT_TEXT[key], locale) : key;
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

// ─── Component ────────────────────────────────────────────────────────────────

export default function AboutPage() {
  const { nav, locale } = useNavigation();

  const allDomains = getAllDomains();
  const domainsByGroup = getDomainsByGroup();
  const totalCountries = AGGREGATE_DATA.length;
  const totalIndicators = allDomains.reduce((s, m) => s + m.definition.indicators.length, 0);

  const weatherRows = [...BANDS].reverse();

  const steps = [
    { step: '01', titleKey: 'step01Title', descKey: 'step01Desc' },
    { step: '02', titleKey: 'step02Title', descKey: 'step02Desc' },
    { step: '03', titleKey: 'step03Title', descKey: 'step03Desc' },
  ];

  return (
    <div className="min-h-screen bg-void text-text-primary">
      {/* Header */}
      <header className="bg-surface border-b border-border-subtle sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between">
          <Link
            href={`/${navSearch(nav, locale)}`}
            className="text-sm text-text-secondary hover:text-text-primary transition-colors flex items-center gap-1.5"
          >
            {ui('backToMap', locale)}
          </Link>
          <span className="text-sm font-semibold text-text-primary">Barometr</span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-16">

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <section>
          <h1 className="text-3xl font-bold text-text-primary mb-4">{tx('title', locale)}</h1>
          <p className="text-base text-text-secondary leading-relaxed max-w-2xl">
            {tx('heroDesc', locale)}{' '}
            {fill(tx('heroStats', locale), {
              domains: allDomains.length,
              indicators: totalIndicators,
              countries: totalCountries,
            })}
          </p>
        </section>

        {/* ── How it works ─────────────────────────────────────────────────── */}
        <section id="method" className="space-y-6 scroll-mt-16">
          <h2 className="text-xl font-bold text-text-primary border-b border-border-subtle pb-3">
            {tx('howItWorks', locale)}
          </h2>

          <div className="grid md:grid-cols-3 gap-4">
            {steps.map(({ step, titleKey, descKey }) => (
              <div key={step} className="bg-surface border border-border-default rounded-lg p-4">
                <div className="text-text-muted text-sm tabular-nums mb-2">{step}</div>
                <h3 className="text-md font-semibold text-text-primary mb-2">{tx(titleKey, locale)}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{tx(descKey, locale)}</p>
              </div>
            ))}
          </div>

          {/* Thresholds table */}
          <div className="bg-surface border border-border-default rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border-subtle">
              <h3 className="text-sm font-semibold text-text-primary">{tx('scoreWeatherTitle', locale)}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border-subtle">
                    <th className="text-start px-4 py-2 text-text-muted font-medium">{tx('thScore', locale)}</th>
                    <th className="text-start px-4 py-2 text-text-muted font-medium">{tx('thWeather', locale)}</th>
                    <th className="text-start px-4 py-2 text-text-muted font-medium">{tx('thLabel', locale)}</th>
                    <th className="text-start px-4 py-2 text-text-muted font-medium">{tx('thColor', locale)}</th>
                  </tr>
                </thead>
                <tbody>
                  {weatherRows.map(({ band, min, max }) => (
                    <tr key={band} className="border-b border-border-subtle last:border-b-0">
                      <td className="px-4 py-2 text-text-primary tabular-nums">{min}–{max === 100 ? 100 : max - 1}</td>
                      <td className="px-4 py-2"><WeatherIcon band={band} size={26} /></td>
                      <td className="px-4 py-2 font-medium text-text-primary">{t(WEATHER_CONFIG[band].label, locale)}</td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
                          <span className="w-[14px] h-[14px] rounded-[3px]" style={{ backgroundColor: BAND_COLORS[band] }} aria-hidden="true" />
                          {BAND_COLORS[band]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ── Active domains ───────────────────────────────────────────────── */}
        <section id="domains" className="space-y-6 scroll-mt-16">
          <h2 className="text-xl font-bold text-text-primary border-b border-border-subtle pb-3">
            {tx('activeDomains', locale)} ({allDomains.length})
          </h2>

          {DOMAIN_GROUPS.map((group) => {
            const domainsInGroup = domainsByGroup.get(group.id);
            if (!domainsInGroup || domainsInGroup.length === 0) return null;
            return (
              <div key={group.id} className="space-y-3">
                <h3 className="text-sm text-text-muted">
                  {t(group.label, locale)}
                </h3>
                <div className="space-y-2">
                  {domainsInGroup.map((mod) => (
                    <DomainAccordion key={mod.definition.id} mod={mod} locale={locale} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* ── Contribution guide ─────────────────────────────────────────── */}
        <section className="space-y-6">
          <h2 className="text-xl font-bold text-text-primary border-b border-border-subtle pb-3">
            {tx('contributionGuide', locale)}
          </h2>

          <div className="prose-style space-y-4 text-sm text-text-secondary leading-relaxed">
            <p>
              {tx('contributionIntro', locale)}{' '}
              <a
                href="https://github.com/Evangenieur/barometr"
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
                <a href="https://github.com/Evangenieur/barometr" target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">github.com/Evangenieur/barometr</a>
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
          <div className="bg-base border border-border-default rounded-lg overflow-hidden">
            <div className="px-4 py-2 bg-surface border-b border-border-subtle flex items-center justify-between">
              <span className="text-xs text-text-muted font-mono">{tx('codeExampleLabel', locale)} — lib/domains/education/index.ts</span>
            </div>
            <pre dir="ltr" className="p-4 text-xs font-mono text-text-secondary overflow-x-auto leading-relaxed">
              <code>{EXAMPLE_DOMAIN_CODE}</code>
            </pre>
          </div>
        </section>

        {/* ── Credits ────────────────────────────────────────────────────────── */}
        <section id="sources" className="space-y-4 scroll-mt-16">
          <h2 className="text-xl font-bold text-text-primary border-b border-border-subtle pb-3">
            {tx('creditsTitle', locale)}
          </h2>

          <div className="grid sm:grid-cols-2 gap-3">
            {CREDITS.map(({ name, url }) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 p-3 bg-surface border border-border-default rounded-lg hover:bg-elevated hover:border-border-strong transition-colors text-sm text-text-secondary hover:text-text-primary"
              >
                <ExternalLink size={13} className="flex-shrink-0 text-accent-blue" aria-hidden="true" />
                <span>{t(name, locale)}</span>
              </a>
            ))}
          </div>
        </section>

        {/* ── Back to map ────────────────────────────────────────────────────── */}
        <div className="text-center py-8 border-t border-border-subtle">
          <Link
            href={`/${navSearch(nav, locale)}`}
            className="inline-flex items-center gap-2 px-6 py-3 bg-surface border border-border-default rounded-lg text-sm text-text-secondary hover:text-text-primary hover:bg-elevated hover:border-border-strong transition-colors"
          >
            {ui('backToMap', locale)}
          </Link>
        </div>
      </main>
    </div>
  );
}
