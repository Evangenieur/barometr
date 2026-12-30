import { Flag } from '@/components/ui/Flag';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { cn } from '@/lib/utils/cn';
import { formatValue } from '@/lib/utils/format';
import type { Locale } from '@/lib/domains/types';

interface RankEntry {
  geoCode: string;
  geoName: string;
  score: number;
  rank: number;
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
        const isActive = entry.geoCode === activeCountryCode;
        return (
          <li key={entry.geoCode}>
            <button
              onClick={() => onCountrySelect(entry.geoCode, entry.geoName)}
              className={cn(
                'w-full h-[32px] flex items-center gap-2 px-4 text-left text-sm transition-colors duration-100',
                isActive ? 'bg-accent-blue-dim/40 text-text-primary' : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
              )}
              aria-current={isActive ? 'true' : undefined}
            >
              <span className="text-xs text-text-muted tabular-nums w-[22px] text-right flex-shrink-0">{entry.rank}</span>
              <Flag code={entry.geoCode} />
              <span className="flex-1 min-w-0 truncate">{entry.geoName}</span>
              <ScoreBar score={entry.score} className="w-[44px] flex-shrink-0" />
              <span className="min-w-[30px] text-right font-semibold text-text-primary tabular-nums flex-shrink-0">
                {entry.rawValue !== undefined ? formatValue(entry.rawValue, locale) : entry.score}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
