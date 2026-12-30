import { Fragment } from 'react';
import { Rolling, RollingRank, wholeNumber } from '@/components/ui/Rolling';
import { LastMark } from '@/components/ui/PlaceIcon';
import { ui } from '@/lib/utils/i18n';
import type { CSSProperties } from 'react';
import type { Place } from '@/lib/standing';
import type { Locale } from '@/lib/domains/types';

interface RankTextProps {
  /** null: the last one stays, for the time it takes to fade */
  rank: number | null;
  total: number | null;
  /** Cannot be told from the rank alone: some rankings are too short to have a last place */
  place?: Place | null;
  /** 'rankOfRanked' for the global score, which not every country has */
  label?: 'rankOf' | 'rankOfRanked';
  /** Style of the rank itself */
  rankClassName?: string;
  rankStyle?: CSSProperties | undefined;
  locale: Locale;
}

/** '25e sur 170 pays', in the word order of the language */
export function RankText({ rank, total, place = null, label = 'rankOf', rankClassName, rankStyle, locale }: RankTextProps) {
  return (
    <>
      {ui(label, locale).split(/(\{\w+\})/).map((part, i) => (
        <Fragment key={i}>
          {part === '{rank}' ? <span className={rankClassName} style={rankStyle}><LastMark place={place} locale={locale}><RollingRank rank={rank} locale={locale} /></LastMark></span> : part === '{total}' ? <Rolling value={total} format={wholeNumber} /> : part}
        </Fragment>
      ))}
    </>
  );
}
