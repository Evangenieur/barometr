import { OUTLOOK_YEARS } from '@/lib/outlook';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { OutlookYear } from '@/lib/outlook';
import type { Locale } from '@/lib/domains/types';

interface OutlookYearFilterProps {
  year: OutlookYear;
  onChange: (year: OutlookYear) => void;
  locale: Locale;
}

/** Published figures, estimate for the current year or forecast for the next one */
export function OutlookYearFilter({ year: active, onChange, locale }: OutlookYearFilterProps) {
  return (
    <div role="group" aria-label={ui('outlookYear', locale)} className="grid grid-cols-3 border border-border-subtle rounded-md p-0.5 bg-surface text-xs">
      {OUTLOOK_YEARS.map(({ year, kind }) => (
        <button
          key={year}
          onClick={() => onChange(year)}
          aria-pressed={active === year}
          className={cn(
            'rounded px-1.5 py-1 leading-tight tabular-nums transition-colors duration-100',
            active === year ? 'bg-elevated text-text-primary font-medium' : 'text-text-secondary hover:text-text-primary'
          )}
        >
          {year}
          <span className="block text-2xs font-normal text-text-muted">{ui(kind, locale)}</span>
        </button>
      ))}
    </div>
  );
}
