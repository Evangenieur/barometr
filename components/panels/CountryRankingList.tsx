import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Flag } from '@/components/ui/Flag';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { formatValue } from '@/lib/utils/format';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

export interface RankEntry {
  geoCode: string;
  geoName: string;
  score: number;
  /** null: no figure for the current view */
  rank: number | null;
  rawValue?: number;
}

interface CountryRankingListProps {
  entries: RankEntry[];
  activeCountryCode: string | null;
  onCountrySelect: (geoCode: string, geoName: string) => void;
  locale: Locale;
}

export function CountryRankingList({ entries, activeCountryCode, onCountrySelect, locale }: CountryRankingListProps) {
  return (
    <ol>
      {entries.map((entry) => {
        const name = countryName(entry.geoCode, entry.geoName, locale);
        const isActive = entry.geoCode === activeCountryCode;
        return (
          <li key={entry.geoCode} className="flex items-stretch">
            <button
              onClick={() => onCountrySelect(entry.geoCode, entry.geoName)}
              className={cn(
                'flex-1 min-w-0 h-[32px] flex items-center gap-2 ps-4 pe-1 text-start text-sm transition-colors duration-100',
                isActive ? 'bg-accent-blue-dim/40 text-text-primary' : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
              )}
              aria-current={isActive ? 'true' : undefined}
            >
              <span className="text-xs text-text-muted tabular-nums w-[22px] text-end flex-shrink-0">{entry.rank ?? '–'}</span>
              <Flag code={entry.geoCode} />
              <span className="flex-1 min-w-0 truncate">{name}</span>
              {entry.rank === null ? (
                <span className="text-xs text-text-muted flex-shrink-0">{ui('noData', locale)}</span>
              ) : (
                <>
                  <ScoreBar score={entry.score} className="w-[44px] flex-shrink-0" />
                  <span className="min-w-[30px] text-end font-semibold text-text-primary tabular-nums flex-shrink-0">
                    {entry.rawValue !== undefined ? formatValue(entry.rawValue, locale) : entry.score}
                  </span>
                </>
              )}
            </button>
            <FavoriteButton geoCode={entry.geoCode} geoName={name} locale={locale} className="w-[40px] hover:bg-elevated" />
          </li>
        );
      })}
    </ol>
  );
}
