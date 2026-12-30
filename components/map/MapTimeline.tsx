import { Pause, Play, RotateCcw } from 'lucide-react';
import { getSeriesInfo, sourceName } from '@/lib/history';
import { ui } from '@/lib/utils/i18n';
import type { Timeline } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

interface MapTimelineProps {
  timeline: Timeline;
  indicatorId: string | null;
  locale: Locale;
}

/** The year in large type and the slider beside it, laid over the top of the map without a frame */
export function MapTimeline({ timeline, indicatorId, locale }: MapTimelineProps) {
  const { frames, index, frame, isLatest, isPlaying, seek, toggle } = timeline;
  const first = frames[0]!.year;
  const latest = frames[frames.length - 1]!.year;
  const info = getSeriesInfo(indicatorId);
  const action = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section className="max-w-[480px]" aria-label={ui('timeline', locale)}>
      <div className="flex items-center gap-2 md:gap-3">
        <p className="text-[44px] md:text-[56px] leading-none font-extrabold tabular-nums text-text-primary select-none" aria-hidden="true">
          {frame.year}
        </p>
        <button
          onClick={toggle}
          aria-label={action}
          title={action}
          className="pointer-events-auto w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary hover:bg-white/10 transition-colors"
        >
          <Icon size={22} className="drop-shadow-[0_0_4px_#0B1219]" aria-hidden="true" />
        </button>
        <div className="flex-1 min-w-0">
          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={index}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label={ui('year', locale)}
            aria-valuetext={String(frame.year)}
            className="pointer-events-auto block w-full h-[28px] accent-accent-blue cursor-pointer touch-none"
          />
          <div className="flex justify-between text-2xs text-text-secondary tabular-nums -mt-1" aria-hidden="true">
            <span>{first}</span>
            <span>{latest}</span>
          </div>
        </div>
      </div>

      <p className="text-2xs text-text-secondary tabular-nums mt-1">
        {frame.countries} {ui(indicatorId === null ? 'countriesComparable' : 'countries', locale)}
        {frame.older > 0 && `, ${ui('including', locale)} ${frame.older} ${ui('olderFigure', locale)}`}
      </p>
      {info && (
        <p className="text-2xs text-text-secondary">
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
