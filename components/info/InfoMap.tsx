import { Scale } from '@/components/info/Scale';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { AGGREGATE_DATA, MIN_GLOBAL_DOMAINS } from '@/lib/aggregate';
import { getAllDomains, getDomain, getDomainForIndicator } from '@/lib/domains/registry';
import { getSeriesInfo } from '@/lib/history';
import { noteFor, outlookMeasure, outlookTwin, publisherOf } from '@/lib/info/notes';
import { infoText } from '@/lib/info/infoText';
import { getOutlookYear } from '@/lib/outlook';
import { computeScore } from '@/lib/scoring';
import { formatPercent, formatValue } from '@/lib/utils/format';
import { getMix } from '@/lib/mix';
import { t, ui } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { DomainModule, IndicatorDefinition, Locale } from '@/lib/domains/types';

interface InfoMapProps {
  domainId: string | null;
  indicatorId: string | null;
  onDomainSelect: (domainId: string) => void;
  onIndicatorSelect: (indicatorId: string) => void;
  locale: Locale;
}

/** First thing the panel says: what the map in view measures, and how to read it */
export function InfoMap({ domainId, indicatorId, onDomainSelect, onIndicatorSelect, locale }: InfoMapProps) {
  const mod = domainId ? getDomain(domainId) : undefined;
  const indicator = mod?.definition.indicators.find((i) => i.id === indicatorId);
  if (mod && indicator) return <AboutIndicator mod={mod} indicator={indicator} locale={locale} />;
  if (mod && getMix(mod.definition.id)) return <AboutMix mod={mod} locale={locale} />;
  if (mod) return <AboutDomain mod={mod} onIndicatorSelect={onIndicatorSelect} locale={locale} />;
  return <AboutGlobal onDomainSelect={onDomainSelect} locale={locale} />;
}

/** From this many letters on, the tab may cut the title */
const LONG_TITLE = 32;

/** Its title is on the tab, and here too when it is long */
function Lead({ context, title = '', children }: { context?: string; title?: string; children: ReactNode }) {
  return (
    <header>
      {context && <p className="mb-1 text-xs text-text-muted">{context}</p>}
      {title.length > LONG_TITLE && <h2 className="mb-1 text-base font-semibold text-text-primary text-pretty">{title}</h2>}
      <p className="text-base text-text-secondary text-pretty">{children}</p>
    </header>
  );
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      <p className="mt-0.5 text-sm text-text-secondary text-pretty">{children}</p>
    </section>
  );
}

const shareOf = (indicator: IndicatorDefinition, mod: DomainModule) =>
  (100 * indicator.weight) / mod.definition.indicators.reduce((sum, i) => sum + i.weight, 0);

function AboutIndicator({ mod, indicator, locale }: { mod: DomainModule; indicator: IndicatorDefinition; locale: Locale }) {
  const tx = infoText(locale);
  const { definition } = mod;
  const rows = mod.seedData.filter((row) => row.values[indicator.id] !== undefined);
  const years = rows.map((row) => row.years?.[indicator.id] ?? row.dataYear);
  const [from, to] = [Math.min(...years), Math.max(...years)];
  const values = rows.map((row) => row.values[indicator.id]!).sort((a, b) => a - b);
  const median = values[Math.floor((values.length - 1) / 2)]!;
  const unit = t(indicator.unitLabel, locale);
  const publisher = publisherOf(indicator.id);
  const series = getSeriesInfo(indicator.id);
  const note = noteFor(indicator.id);

  // An estimate measures the same thing as the published indicator, which says it better
  const isOutlook = getOutlookYear(definition.id) !== null;
  const twinId = outlookTwin(indicator.id);
  const twin = twinId ? getDomainForIndicator(twinId)?.definition.indicators.find((i) => i.id === twinId) : undefined;
  const measure = twin?.description ?? outlookMeasure(indicator.id) ?? indicator.description ?? definition.description;

  const facts: Array<[string, ReactNode]> = [
    [ui('unit', locale), unit],
    ...(publisher ? [[tx('source'), (
      <a key="source" href={publisher.url} target="_blank" rel="noopener noreferrer" className="text-accent-blue underline underline-offset-2 decoration-accent-blue/40 hover:decoration-accent-blue">
        {t(publisher.name, locale)}
      </a>
    )] as [string, ReactNode]] : []),
    [tx('years'), from === to ? String(to) : `${from}–${to}`],
    [tx('coverage'), ui('nCountries', locale, { n: rows.length })],
    ...(series ? [[tx('history'), tx('since', { year: series.from })] as [string, ReactNode]] : []),
    [tx('role'), indicator.weight === 0
      ? tx('forInfo')
      : tx('shareOf', { percent: formatPercent(Math.round(shareOf(indicator, mod)), locale), domain: t(definition.label, locale) })],
  ];

  return (
    <div className="space-y-4">
      <Lead context={t(definition.label, locale)} title={t(indicator.label, locale)}>{t(measure, locale)}</Lead>

      <section>
        <h3 className="text-sm font-semibold text-text-primary mb-2">{indicator.neutral ? ui('neitherBetter', locale) : tx(indicator.direction === 'higher_is_better' ? 'higher' : 'lower')}</h3>
        <Scale indicator={indicator} at={computeScore(median, indicator)} locale={locale}>
          {/* Its own direction: the scale is laid out from left to right even in Arabic */}
          <bdi>{tx('median', { value: formatValue(median, locale) })}</bdi>
        </Scale>
      </section>

      {note && <Note title={tx('goodToKnow')}>{t(note, locale)}</Note>}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd className="text-text-primary min-w-0">{value}</dd>
          </div>
        ))}
      </dl>

      {isOutlook && <p className="text-xs text-text-muted text-pretty">{t(definition.description, locale)}</p>}
    </div>
  );
}

/** Average of figures circled in the country panel: its description says what it takes in */
function AboutMix({ mod, locale }: { mod: DomainModule; locale: Locale }) {
  return <Lead>{t(mod.definition.description, locale)}</Lead>;
}

function AboutDomain({ mod, onIndicatorSelect, locale }: { mod: DomainModule; onIndicatorSelect: (id: string) => void; locale: Locale }) {
  const tx = infoText(locale);
  const { definition } = mod;
  const heaviest = Math.max(...definition.indicators.map((i) => shareOf(i, mod)));
  return (
    <div className="space-y-4">
      <Lead>{t(definition.description, locale)}</Lead>
      <section>
        <h3 className="text-sm font-semibold text-text-primary mb-1">{tx('madeOf')}</h3>
        <ul className="-mx-2">
          {definition.indicators.map((indicator) => {
            const share = shareOf(indicator, mod);
            return (
              <li key={indicator.id}>
                <button onClick={() => onIndicatorSelect(indicator.id)} className="w-full min-h-[44px] px-2 py-1.5 rounded-md text-start hover:bg-white/5 transition-colors">
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-text-primary">{t(indicator.label, locale)}</span>
                    <span className="text-text-muted tabular-nums flex-shrink-0">
                      {indicator.weight === 0 ? ui('notScored', locale) : formatPercent(Math.round(share), locale)}
                    </span>
                  </span>
                  {indicator.weight > 0 && (
                    <span className="block h-[3px] mt-1 rounded-full bg-accent-blue/70" style={{ width: `${(100 * share) / heaviest}%` }} aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <Note title={tx('goodToKnow')}>
        {/* The descriptions of the years of estimates already say it */}
        {definition.inGlobalScore === false && `${tx('outsideGlobal')} `}
        {getOutlookYear(definition.id) === null && tx('halfRule')}
      </Note>
    </div>
  );
}

function AboutGlobal({ onDomainSelect, locale }: { onDomainSelect: (id: string) => void; locale: Locale }) {
  const tx = infoText(locale);
  const domains = getAllDomains().filter((m) => m.definition.inGlobalScore !== false);
  const ranked = AGGREGATE_DATA.filter((a) => a.globalScore !== -1).length;
  return (
    <div className="space-y-4">
      <Lead context={ui('nCountriesRanked', locale, { n: ranked })}>
        {tx('globalLead', { n: domains.length })}
      </Lead>
      <ul className="grid grid-cols-2 -mx-2">
        {domains.map(({ definition }) => (
          <li key={definition.id}>
            <button onClick={() => onDomainSelect(definition.id)} className="w-full min-h-[40px] px-2 py-1 rounded-md flex items-center gap-2 text-start text-sm leading-tight text-text-primary hover:bg-white/5 transition-colors">
              <DomainIcon definition={definition} size={16} className="text-text-muted flex-shrink-0" />
              <span className="min-w-0">{t(definition.label, locale)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Note title={tx('goodToKnow')}>{tx('globalRule', { min: MIN_GLOBAL_DOMAINS })}</Note>
    </div>
  );
}
