import { Scale } from '@/components/info/Scale';
import { Flag } from '@/components/ui/Flag';
import { RankText } from '@/components/ui/RankText';
import { AGGREGATE_DATA, getCountryRank } from '@/lib/aggregate';
import { getAllDomains } from '@/lib/domains/registry';
import { infoText } from '@/lib/info/infoText';
import { publisherOf } from '@/lib/info/notes';
import { getScoreColor } from '@/lib/scoring';
import { isTied } from '@/lib/standing';
import { countryName } from '@/lib/utils/countries';
import { formatPeriod, formatValue } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { CountryAggregate, DomainModule, IndicatorDefinition, Locale } from '@/lib/domains/types';

/** A country the reader is likely to know, when none is open */
const HOME: Record<Locale, string> = { fr: 'FR', en: 'US', es: 'ES', pt: 'BR', id: 'ID', zh: 'CN', hi: 'IN', bn: 'BD', ar: 'EG', ur: 'PK', ja: 'JP' };

interface Example { country: CountryAggregate; mod: DomainModule; indicator: IndicatorDefinition }

/** Real figures of the view and the country open on the map, or the closest that go through every step */
function pickExample(domainId: string | null, indicatorId: string | null, countryCode: string | null, locale: Locale): Example | null {
  const domains = getAllDomains().filter((m) => m.definition.inGlobalScore !== false);
  // Otherwise education: most countries have figures there, and they differ from one another
  const wanted = [domainId, 'education'].flatMap((id) => domains.filter((m) => m.definition.id === id));
  for (const code of [countryCode, HOME[locale]]) {
    const country = AGGREGATE_DATA.find((a) => a.geoCode === code);
    if (!country || country.globalScore === -1) continue;
    for (const mod of [...wanted, ...domains]) {
      if (country.domainScores[mod.definition.id] === undefined) continue;
      const usable = mod.definition.indicators.filter((i) => i.weight > 0 && country.indicatorScores[i.id] !== undefined);
      const indicator = usable.find((i) => i.id === indicatorId) ?? usable[0];
      if (indicator) return { country, mod, indicator };
    }
  }
  return null;
}

function Step({ n, title, text, children }: { n: number; title: string; text?: string; children: ReactNode }) {
  return (
    <li className="relative ps-9 pb-5 last:pb-0 group">
      <span className="absolute start-[11px] top-7 bottom-1 w-px bg-border-default group-last:hidden" aria-hidden="true" />
      <span className="absolute start-0 top-0 w-[23px] h-[23px] rounded-full bg-white/[0.08] text-xs font-semibold text-text-primary flex items-center justify-center" aria-hidden="true">{n}</span>
      <h3 className="text-base font-semibold text-text-primary">{title}</h3>
      {text && <p className="text-sm text-text-secondary text-pretty">{text}</p>}
      <div className="mt-2">{children}</div>
    </li>
  );
}

const outOf100 = (score: number) => (
  <bdi dir="ltr" className="tabular-nums whitespace-nowrap">
    <span className="text-lg font-semibold text-text-primary">{score}</span>
    <span className="text-xs text-text-muted"> / 100</span>
  </bdi>
);

interface InfoHowProps {
  domainId: string | null;
  indicatorId: string | null;
  countryCode: string | null;
  locale: Locale;
}

/** The way from a published figure to a rank, drawn with real figures */
export function InfoHow({ domainId, indicatorId, countryCode, locale }: InfoHowProps) {
  const tx = infoText(locale);
  const example = pickExample(domainId, indicatorId, countryCode, locale);
  if (!example) return null;
  const { country, mod, indicator } = example;
  const name = countryName(country.geoCode, country.geoName, locale);
  const publisher = publisherOf(indicator.id);
  const score = country.indicatorScores[indicator.id]!;
  const parts = mod.definition.indicators.filter((i) => i.weight > 0 && country.indicatorScores[i.id] !== undefined);
  const domains = getAllDomains().filter((m) => m.definition.inGlobalScore !== false);
  const rank = getCountryRank(country.geoCode);
  const figure = `${formatValue(country.rawValues[indicator.id]!, locale)} ${t(indicator.unitLabel, locale)}`;
  const period = formatPeriod(country.rawMonths[indicator.id] ?? String(country.rawYears[indicator.id]), locale);

  return (
    <div className="space-y-5">
      <p className="text-base text-text-secondary text-pretty">{tx('howLead', { country: name })}</p>
      <ol>
        <Step n={1} title={tx('step1')}>
          <p className="flex items-center gap-2 text-lg font-semibold text-text-primary"><Flag code={country.geoCode} /><bdi>{figure}</bdi></p>
          <p className="text-xs text-text-muted">{[t(indicator.label, locale), publisher && t(publisher.name, locale), period].filter(Boolean).join(' · ')}</p>
        </Step>

        <Step n={2} title={tx('step2')} text={tx('step2Text')}>
          <Scale indicator={indicator} at={score} locale={locale}><Flag code={country.geoCode} />{outOf100(score)}</Scale>
        </Step>

        <Step n={3} title={tx('step3')} text={tx('step3Text')}>
          <div className="flex gap-[2px] h-[24px]" aria-hidden="true">
            {parts.map((i) => (
              <span
                key={i.id}
                className="rounded-[3px] flex items-center justify-center text-xs font-semibold text-text-inverse tabular-nums min-w-0"
                style={{ flex: `${i.weight} 1 0`, backgroundColor: getScoreColor(country.indicatorScores[i.id]!) }}
              >
                {country.indicatorScores[i.id]}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-text-secondary flex items-baseline gap-2">{t(mod.definition.label, locale)} {outOf100(country.domainScores[mod.definition.id]!)}</p>
        </Step>

        <Step n={4} title={tx('step4')} text={tx('step4Text')}>
          <div className="flex flex-wrap gap-[3px]" aria-hidden="true">
            {domains.map(({ definition }) => {
              const domainScore = country.domainScores[definition.id];
              return (
                <span
                  key={definition.id}
                  className="w-[18px] h-[18px] rounded-[3px]"
                  style={domainScore === undefined ? { boxShadow: 'inset 0 0 0 1px #3D5066' } : { backgroundColor: getScoreColor(domainScore) }}
                />
              );
            })}
          </div>
          <p className="mt-1.5 text-sm text-text-secondary flex flex-wrap items-baseline gap-x-2">
            {outOf100(country.globalScore)}
            {rank && <span><RankText rank={rank.rank} total={rank.total} label="rankOfRanked" locale={locale} />{isTied(rank) && ` · ${ui('tied', locale)}`}</span>}
          </p>
        </Step>
      </ol>

      <section>
        <h3 className="text-base font-semibold text-text-primary">{tx('noSource')}</h3>
        <p className="text-sm text-text-secondary text-pretty">{tx('noSourceText')}</p>
        <p className="mt-2 text-sm text-text-secondary text-pretty">{tx('choices')}</p>
      </section>
    </div>
  );
}
