import { sourceName } from '@/lib/history';
import { ui } from '@/lib/utils/i18n';
import type { SeriesInfo } from '@/lib/history';
import type { Locale } from '@/lib/domains/types';

/** Where the figures on the map come from, in its bottom right corner */
export function MapSource({ info, locale }: { info: SeriesInfo; locale: Locale }) {
  return (
    <p className="text-2xs text-text-secondary text-right leading-[14px] text-balance">
      {ui('source', locale)}{' '}
      <a href={info.url} target="_blank" rel="noopener noreferrer" className="pointer-events-auto underline underline-offset-2 hover:text-text-primary">
        {sourceName(info.source, locale)}
      </a>
      {info.note && `. ${ui(info.note, locale)}`}
    </p>
  );
}
