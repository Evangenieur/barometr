'use client';

import Link from 'next/link';
import { aboutText as tx, ContributionSection, DomainsSection, MethodSection, SourcesSection } from '@/components/about/AboutSections';
import { getAllDomains } from '@/lib/domains/registry';
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { useNavigation } from '@/lib/context/NavigationContext';
import { navSearch } from '@/lib/mapMemory';
import { fill, ui } from '@/lib/utils/i18n';

// ─── Component ────────────────────────────────────────────────────────────────

export default function AboutPage() {
  const { nav, locale } = useNavigation();

  const allDomains = getAllDomains();
  const totalCountries = AGGREGATE_DATA.length;
  const totalIndicators = allDomains.reduce((s, m) => s + m.definition.indicators.length, 0);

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

        <MethodSection locale={locale} />
        <DomainsSection locale={locale} />
        <ContributionSection locale={locale} />
        <SourcesSection locale={locale} />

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
