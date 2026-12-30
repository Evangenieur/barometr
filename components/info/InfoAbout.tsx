import { BookOpenCheck, CalendarClock, Map as MapIcon, type LucideIcon } from 'lucide-react';
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { getAllDomains } from '@/lib/domains/registry';
import { infoText } from '@/lib/info/infoText';
import type { Locale } from '@/lib/domains/types';

/** What Barometr is, for whom has never heard of it */
export function InfoAbout({ locale }: { locale: Locale }) {
  const tx = infoText(locale);
  const domains = getAllDomains();
  const figures: Array<[number, string]> = [
    [AGGREGATE_DATA.length, tx('countries')],
    [domains.length, tx('domains')],
    [domains.reduce((n, m) => n + m.definition.indicators.length, 0), tx('indicators')],
  ];
  const uses: Array<[LucideIcon, string]> = [
    [MapIcon, tx('useMap')],
    [CalendarClock, tx('useYears')],
    [BookOpenCheck, tx('useSources')],
  ];
  return (
    <div className="space-y-5">
      <p className="text-md text-text-primary text-pretty">{tx('aboutLead')}</p>
      <dl className="flex gap-7">
        {figures.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="text-2xl font-semibold leading-tight text-text-primary tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="text-base text-text-secondary text-pretty">{tx('aboutWhy')}</p>
      <ul className="space-y-3">
        {uses.map(([Icon, text]) => (
          <li key={text} className="flex items-start gap-3 text-base text-text-secondary">
            <Icon size={18} className="mt-0.5 flex-shrink-0 text-accent-blue" aria-hidden="true" />
            <span className="min-w-0 text-pretty">{text}</span>
          </li>
        ))}
      </ul>
      <p className="text-base text-text-secondary text-pretty">{tx('aboutOpen')}</p>
    </div>
  );
}
