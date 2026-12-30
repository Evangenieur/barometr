import { Pause, Play, RotateCcw } from 'lucide-react';
import { YearDial } from '@/components/map/YearDial';
import { getSeriesInfo, sourceName } from '@/lib/history';
import { ui } from '@/lib/utils/i18n';
import type { Timeline } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

interface MapTimelineProps {
  timeline: Timeline;
  indicatorId: string | null;
  /** Nothing turns by itself for visitors who asked for reduced motion */
  reducedMotion: boolean;
  locale: Locale;
}

/** The year in large type and the dial that turns it, laid over the top of the map without a frame */
export function MapTimeline({ timeline, indicatorId, reducedMotion, locale }: MapTimelineProps) {
  const { frames, index, frame, isLatest, isPlaying, fadeMs, seek, toggle } = timeline;
  const info = getSeriesInfo(indicatorId);
  const action = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section className="max-w-[520px] mx-auto" aria-label={ui('timeline', locale)}>
      <YearDial frames={frames} index={index} onSeek={seek} turnMs={reducedMotion ? 0 : fadeMs} isPlaying={isPlaying} locale={locale}>
        <button
          onClick={toggle}
          aria-label={action}
          title={action}
          className="pointer-events-auto w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary hover:bg-white/10 transition-colors"
        >
          <Icon size={22} className="drop-shadow-[0_0_4px_#0B1219]" aria-hidden="true" />
        </button>
      </YearDial>

      <p className="text-2xs text-text-secondary text-center tabular-nums mt-1">
        {frame.countries} {ui(indicatorId === null ? 'countriesComparable' : 'countries', locale)}
        {frame.older > 0 && `, ${ui('including', locale)} ${frame.older} ${ui('olderFigure', locale)}`}
      </p>
      {info && (
        <p className="text-2xs text-text-secondary text-center">
          {ui('source', locale)}{' '}
          <a href={info.url} target="_blank" rel="noopener noreferrer" className="pointer-events-auto underline underline-offset-2 hover:text-text-primary">
            {sourceName(info.source, locale)}
          </a>
          {info.note && `. ${ui(info.note, locale)}`}
        </p>
      )}
    </section>
  );
}
