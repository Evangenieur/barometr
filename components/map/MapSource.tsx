import { sourceName } from '@/lib/history';
import { localeInfo } from '@/lib/i18n/locales';
import { ui } from '@/lib/utils/i18n';
import type { SeriesInfo } from '@/lib/history';
import type { Locale } from '@/lib/domains/types';

/** Where the figures on the map come from, in its bottom right corner */
export function MapSource({ info, locale }: { info: SeriesInfo; locale: Locale }) {
  const [before, after] = ui('sourceIs', locale).split('{name}');
  return (
    <p className="text-2xs text-text-secondary text-end leading-[14px] text-balance">
      {before}
      <a href={info.url} target="_blank" rel="noopener noreferrer" className="pointer-events-auto underline underline-offset-2 hover:text-text-primary">
        {sourceName(info.source, locale)}
      </a>
      {after}
      {info.note && `${localeInfo(locale).stop}${ui(info.note, locale)}`}
    </p>
  );
}
