import { OUTLOOK_ROWS, OUTLOOK_SOURCES, OUTLOOK_YEARS, getOutlook } from '@/lib/outlook';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

interface OutlookSectionProps {
  countryCode: string;
  locale: Locale;
}

const SUFFIX: Record<(typeof OUTLOOK_YEARS)[number]['kind'], Record<Locale, string>> = {
  actual:   { fr: '',  en: '',  es: ''  },
  estimate: { fr: 'e', en: 'e', es: 'e' },
  forecast: { fr: 'p', en: 'f', es: 'p' },
};

const number = (value: number | null | undefined, locale: Locale, digits = 1) =>
  value === null || value === undefined
    ? '–'
    : value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Estimates and forecasts for one country, kept apart from the published figures behind the scores */
export function OutlookSection({ countryCode, locale }: OutlookSectionProps) {
  const outlook = getOutlook(countryCode);
  if (!outlook) return null;
  const quarters = Object.entries(outlook.quarters ?? {});

  return (
    <section className="px-4 py-3 border-b border-border-subtle text-xs">
      <h3 className="text-text-muted mb-1.5">{ui('outlook', locale)}</h3>
      <table className="w-full tabular-nums">
        <thead>
          <tr className="text-2xs text-text-muted">
            <th scope="col"><span className="sr-only">{ui('indicator', locale)}</span></th>
            {OUTLOOK_YEARS.map(({ year, kind }) => (
              <th key={year} scope="col" className="w-[48px] text-right font-normal pb-1">{year}{SUFFIX[kind][locale]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {OUTLOOK_ROWS.map((row) => {
            const values = outlook[row];
            if (!values) return null;
            return (
              <tr key={row}>
                <th scope="row" className="text-left font-normal text-text-secondary py-0.5">{ui(row, locale)}</th>
                {OUTLOOK_YEARS.map(({ year, kind }, i) => (
                  <td key={year} className={kind === 'actual' ? 'text-right text-text-primary' : 'text-right text-text-secondary italic'}>
                    {number(values[i], locale)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>

      {quarters.length > 0 && (
        <>
          <h4 className="text-text-secondary mt-2.5 mb-1">{ui('quarterlyGdp', locale)}</h4>
          <dl className="flex justify-between tabular-nums">
            {quarters.map(([quarter, value]) => (
              <div key={quarter} className="text-center">
                <dt className="text-2xs text-text-muted">{quarter.slice(5).replace('Q', locale === 'en' ? 'Q' : 'T')} {quarter.slice(0, 4)}</dt>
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
            {' '}<a href={url} target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">{label}</a>
          </span>
        ))}
      </p>
    </section>
  );
}
