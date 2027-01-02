import { memo, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { isCup, LastMark, PlaceIcon } from '@/components/ui/PlaceIcon';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Flag } from '@/components/ui/Flag';
import { Rolling, wholeNumber } from '@/components/ui/Rolling';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { COMPARE_COLORS } from '@/lib/compare';
import { dip, feel } from '@/lib/haptics';
import { isAdding, useHoldCountry } from '@/lib/hold';
import { useRankGlide } from '@/lib/rankGlide';
import { useRankMoves } from '@/lib/rankMoves';
import { placeOf } from '@/lib/standing';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { formatTurning, formatValue } from '@/lib/utils/format';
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
  /** Follows it from rank to rank, or stops */
  onCountrySelect: (geoCode: string) => void;
  /** A long press puts it beside the one followed, or takes it away */
  onCountryHold: (geoCode: string) => void;
  compared: string[];
  /** Opens its panel */
  onCountryOpen: (geoCode: string) => void;
  /** The figures of this indicator never have decimals */
  isWhole?: boolean;
  /** Neither good nor bad: no cup, nor green or red */
  isNeutral?: boolean;
  /** What is ranked */
  view: string;
  locale: Locale;
}

type RankRowProps = Omit<RankEntry, 'rawValue'> & {
  rawValue: number | undefined;
  place: Place | null;
  isActive: boolean;
  /** Its colour among the countries side by side */
  tone: string | undefined;
  index: number | null;
  onCountrySelect: CountryRankingListProps['onCountrySelect'];
  onCountryOpen: CountryRankingListProps['onCountryOpen'];
  onCountryHold: CountryRankingListProps['onCountryHold'];
  isWhole: boolean;
  isNeutral: boolean;
  locale: Locale;
};

/** Drawn again only when its own figures change, and laid out only when in view: there are some 170, for each year */
const RankRow = memo(function RankRow({ geoCode, geoName, score, rank, rawValue, place, isActive, tone, index, onCountrySelect, onCountryOpen, onCountryHold, isWhole, isNeutral, locale }: RankRowProps) {
  const name = countryName(geoCode, geoName, locale);
  const isFollowed = isActive && index !== null;
  const figure = rawValue ?? score;
  return (
    // The mark of the last one goes a little over its row, which must not cut it. The followed row never leaves the view.
    <li
      data-row={index === null ? undefined : `r${index}`}
      data-followed={isFollowed ? '' : undefined}
      className={cn('flex items-stretch bg-surface', isFollowed ? 'sticky top-[39px] bottom-0 z-[5] shadow-md [--hat-height:80%]' : place !== 'last' ? '[content-visibility:auto] [contain-intrinsic-height:32px]' : 'relative [--hat-height:80%]')}
    >
      <button
        data-country={geoCode}
        onClick={(e) => { feel('done'); dip(e.currentTarget); (isAdding(e) ? onCountryHold : onCountrySelect)(geoCode); }}
        className={cn(
          'relative flex-1 min-w-0 h-[32px] flex items-center gap-2 ps-3 pe-1 text-start text-sm transition-colors duration-100',
          isActive ? 'bg-accent-blue-dim/40 text-text-primary font-medium' : tone ? 'text-text-primary bg-elevated' : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
        )}
        aria-pressed={isActive || tone !== undefined}
      >
        {tone && <span className="absolute start-0 inset-y-[5px] w-[4px] rounded-e-full" style={{ backgroundColor: tone }} aria-hidden="true" />}
        {/* A cup and one digit, or three digits: the figures line up from one row to the next */}
        <span data-rank="" className="rank-figure relative w-[30px] flex items-center justify-end gap-1 text-xs text-text-muted tabular-nums flex-shrink-0">
          {isCup(place) && <PlaceIcon place={place} size={17} locale={locale} />}
          {place === 'last' ? <LastMark place={place} locale={locale}>{rank}</LastMark>
            : isActive && rank !== null ? <Rolling value={rank} format={wholeNumber} />
            : rank ?? '–'}
        </span>
        <Flag code={geoCode} />
        <span className="flex-1 min-w-0 truncate">{name}</span>
        {rank === null ? (
          <span className="text-xs text-text-muted flex-shrink-0">{ui('noData', locale)}</span>
        ) : (
          <>
            <ScoreBar score={score} isNeutral={isNeutral} className="w-[44px] flex-shrink-0" />
            <span className="min-w-[30px] text-end font-semibold text-text-primary tabular-nums flex-shrink-0">
              {isActive
                ? <Rolling value={figure} format={(v, isSettled) => (isSettled ? formatValue(v, locale) : formatTurning(v, figure, isWhole || rawValue === undefined, locale))} />
                : rawValue !== undefined ? formatValue(rawValue, locale) : score}
            </span>
          </>
        )}
      </button>
      {isActive ? (
        <button
          onClick={() => onCountryOpen(geoCode)}
          className="w-[40px] flex items-center justify-center flex-shrink-0 bg-accent-blue-dim/40 text-text-primary hover:bg-accent-blue-dim transition-colors"
          aria-label={ui('openCountry', locale, { name })}
          title={ui('openCountry', locale, { name })}
        >
          <ChevronRight size={18} className="rtl:-scale-x-100" aria-hidden="true" />
        </button>
      ) : (
        <FavoriteButton geoCode={geoCode} geoName={name} locale={locale} className="w-[40px] hover:bg-elevated" />
      )}
    </li>
  );
});

export function CountryRankingList({ entries, isMain = false, ranking = entries, activeCountryCode, onCountrySelect, onCountryHold, compared, onCountryOpen, isWhole = false, isNeutral = false, view, locale }: CountryRankingListProps) {
  const ref = useRef<HTMLOListElement>(null);
  useHoldCountry(ref, onCountryHold);
  useRankGlide(ref);
  useRankMoves(ref, entries, ranking, view, !isNeutral);
  const ties = new Map<number, number>();
  for (const { rank } of ranking) if (rank !== null) ties.set(rank, (ties.get(rank) ?? 0) + 1);
  const total = ranking.filter(({ rank }) => rank !== null).length;
  return (
    <ol ref={ref}>
      {entries.map(({ geoCode, geoName, score, rank, rawValue }, i) => (
        <RankRow
          key={geoCode}
          geoCode={geoCode}
          geoName={geoName}
          score={score}
          rank={rank}
          rawValue={rawValue}
          place={rank === null || isNeutral ? null : placeOf({ rank, total, ties: ties.get(rank)! })}
          isActive={geoCode === activeCountryCode}
          tone={COMPARE_COLORS[compared.indexOf(geoCode)]}
          index={isMain ? i : null}
          onCountrySelect={onCountrySelect}
          onCountryOpen={onCountryOpen}
          onCountryHold={onCountryHold}
          isWhole={isWhole}
          isNeutral={isNeutral}
          locale={locale}
        />
      ))}
    </ol>
  );
}
