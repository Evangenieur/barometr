import { Fragment } from 'react';
import { hasRaisedOrdinals, ordinalSuffix } from '@/lib/utils/format';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

interface RankTextProps {
  rank: number;
  total: number;
  /** 'rankOfRanked' for the global score, which not every country has */
  label?: 'rankOf' | 'rankOfRanked';
  /** Style of the rank itself */
  rankClassName?: string;
  locale: Locale;
}

/** '25e sur 170 pays', in the word order of the language */
export function RankText({ rank, total, label = 'rankOf', rankClassName, locale }: RankTextProps) {
  const suffix = ordinalSuffix(rank, locale);
  return (
    <>
      {ui(label, locale).split(/(\{\w+\})/).map((part, i) => (
        <Fragment key={i}>
          {part === '{rank}' ? <span className={rankClassName}>{rank}{suffix && (hasRaisedOrdinals(locale) ? <sup>{suffix}</sup> : suffix)}</span> : part === '{total}' ? total : part}
        </Fragment>
      ))}
    </>
  );
}
