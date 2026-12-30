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

/** The year in large type over the map: it stays clear of the countries people look at */
export function MapYear({ year }: { year: number }) {
  return (
    <p
      className="absolute top-3 left-4 z-10 pointer-events-none select-none text-[56px] leading-none font-extrabold tabular-nums text-text-primary [text-shadow:0_0_12px_#0B1219,0_0_4px_#0B1219]"
      aria-hidden="true"
    >
      {year}
    </p>
  );
}

/** Replay, pause or pick a year */
export function MapTimeline({ timeline, indicatorId, locale }: MapTimelineProps) {
  const { frames, index, frame, isLatest, isPlaying, seek, toggle } = timeline;
  const first = frames[0]!.year;
  const latest = frames[frames.length - 1]!.year;
  const info = getSeriesInfo(indicatorId);
  const action = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section
      className="w-[264px] max-w-[calc(100vw-96px)] bg-surface/95 border border-border-subtle rounded-lg px-4 py-2 shadow-md"
      aria-label={ui('timeline', locale)}
    >
      <div className="flex items-center gap-3">
        <button
          onClick={toggle}
          aria-label={action}
          title={action}
          className="w-[44px] h-[44px] -ml-2 flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-elevated hover:bg-overlay transition-colors"
        >
          <Icon size={20} aria-hidden="true" />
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
            className="block w-full h-[28px] accent-accent-blue cursor-pointer touch-none"
          />
          <div className="flex justify-between text-2xs text-text-muted tabular-nums -mt-1" aria-hidden="true">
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
        <p className="text-2xs text-text-muted">
          {ui('source', locale)}{' '}
          <a href={info.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-text-primary">
            {sourceName(info.source, locale)}
          </a>
          {info.note && `. ${ui(info.note, locale)}`}
        </p>
      )}
    </section>
  );
}
