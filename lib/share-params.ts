import { MARK_SEPARATOR, markOfView, readMarks } from '@/lib/marks';
import type { NavState } from '@/lib/domains/types';

/**
 * In a shared link: the country its preview on social networks is about, when the view it opens on has none, then
 * the figures circled there (card=FR.i-pisa_score.show-value). The page ignores it.
 */
export const CARD_PARAM = 'card';
const SHOWS_VALUES = 'show-value';

export interface ShareCard { country: string | undefined; marks: string[]; showsValues: boolean }

/** The figures at the top of the panel go by their own names: the link can end on another view */
export function writeCard({ countryCode, domainId, indicatorId, marks, showsValues }: NavState): string {
  const own = markOfView(domainId, indicatorId);
  const last = marks[marks.length - 1];
  const named = new Set(marks.flatMap((mark) => (['rank', 'value', 'score'].includes(mark) ? own ?? [] : mark)));
  const isValue = last === 'value' || last === 'score' || (last !== 'rank' && showsValues);
  return [countryCode, ...named, ...(named.size > 0 && isValue ? [SHOWS_VALUES] : [])].join(MARK_SEPARATOR);
}

export function readCard(text: string | undefined): ShareCard {
  const [country, ...rest] = (text ?? '').split(MARK_SEPARATOR);
  return {
    country: country || undefined,
    marks: readMarks(rest.filter((mark) => mark !== SHOWS_VALUES).join(MARK_SEPARATOR)),
    showsValues: rest.includes(SHOWS_VALUES),
  };
}
