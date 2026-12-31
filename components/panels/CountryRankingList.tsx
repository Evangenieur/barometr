import { memo } from 'react';
import { isCup, LastMark, PlaceIcon } from '@/components/ui/PlaceIcon';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Flag } from '@/components/ui/Flag';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { placeOf } from '@/lib/standing';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { formatValue } from '@/lib/utils/format';
import { ui } from '@/lib/utils/i18n';
import type { Place } from '@/lib/standing';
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
  /** Its rows say how far the panel is scrolled */
  isMain?: boolean;
  /** All the countries, when the list shows only some of them */
  ranking?: RankEntry[];
  activeCountryCode: string | null;
  onCountrySelect: (geoCode: string) => void;
  locale: Locale;
}

type RankRowProps = Omit<RankEntry, 'rawValue'> & {
  rawValue: number | undefined;
  place: Place | null;
  isActive: boolean;
  index: number | null;
  onCountrySelect: CountryRankingListProps['onCountrySelect'];
  locale: Locale;
};

/** Drawn again only when its own figures change, and laid out only when in view: there are some 170, for each year */
const RankRow = memo(function RankRow({ geoCode, geoName, score, rank, rawValue, place, isActive, index, onCountrySelect, locale }: RankRowProps) {
  const name = countryName(geoCode, geoName, locale);
  return (
    // The mark of the last one goes a little over its row, which must not cut it
    <li data-row={index === null ? undefined : `r${index}`} className={cn('flex items-stretch', place !== 'last' ? '[content-visibility:auto] [contain-intrinsic-height:32px]' : '[--hat-height:80%]')}>
      <button
        onClick={() => onCountrySelect(geoCode)}
        className={cn(
          'flex-1 min-w-0 h-[32px] flex items-center gap-2 ps-3 pe-1 text-start text-sm transition-colors duration-100',
          isActive ? 'bg-accent-blue-dim/40 text-text-primary' : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
        )}
        aria-current={isActive ? 'true' : undefined}
      >
        {/* A cup and one digit, or three digits: the figures line up from one row to the next */}
        <span className="w-[30px] flex items-center justify-end gap-1 text-xs text-text-muted tabular-nums flex-shrink-0">
          {isCup(place) && <PlaceIcon place={place} size={17} locale={locale} />}
          {place === 'last' ? <LastMark place={place} locale={locale}>{rank}</LastMark> : rank ?? '–'}
        </span>
        <Flag code={geoCode} />
        <span className="flex-1 min-w-0 truncate">{name}</span>
        {rank === null ? (
          <span className="text-xs text-text-muted flex-shrink-0">{ui('noData', locale)}</span>
        ) : (
          <>
            <ScoreBar score={score} className="w-[44px] flex-shrink-0" />
            <span className="min-w-[30px] text-end font-semibold text-text-primary tabular-nums flex-shrink-0">
              {rawValue !== undefined ? formatValue(rawValue, locale) : score}
            </span>
          </>
        )}
      </button>
      <FavoriteButton geoCode={geoCode} geoName={name} locale={locale} className="w-[40px] hover:bg-elevated" />
    </li>
  );
});

export function CountryRankingList({ entries, isMain = false, ranking = entries, activeCountryCode, onCountrySelect, locale }: CountryRankingListProps) {
  const ties = new Map<number, number>();
  for (const { rank } of ranking) if (rank !== null) ties.set(rank, (ties.get(rank) ?? 0) + 1);
  const total = ranking.filter(({ rank }) => rank !== null).length;
  return (
    <ol>
      {entries.map(({ geoCode, geoName, score, rank, rawValue }, i) => (
        <RankRow
          key={geoCode}
          geoCode={geoCode}
          geoName={geoName}
          score={score}
          rank={rank}
          rawValue={rawValue}
          place={rank === null ? null : placeOf({ rank, total, ties: ties.get(rank)! })}
          isActive={geoCode === activeCountryCode}
          index={isMain ? i : null}
          onCountrySelect={onCountrySelect}
          locale={locale}
        />
      ))}
    </ol>
  );
}
