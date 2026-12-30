import { Pause, Play, RotateCcw } from 'lucide-react';
import { YearDial } from '@/components/map/YearDial';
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
  const action = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section className="max-w-[520px] mx-auto" aria-label={ui('timeline', locale)}>
      <YearDial frames={frames} index={index} onSeek={seek} turnMs={reducedMotion ? 0 : fadeMs} isPlaying={isPlaying} locale={locale}>
        <button
          onClick={toggle}
          aria-label={action}
          title={action}
          className="pointer-events-auto relative z-10 w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-white/[0.06] hover:bg-white/15 transition-colors"
        >
          <Icon size={20} className="drop-shadow-[0_0_3px_#0B1219]" aria-hidden="true" />
        </button>
      </YearDial>

      <p className="text-2xs text-text-secondary text-center tabular-nums mt-1">
        {frame.countries} {ui(indicatorId === null ? 'countriesComparable' : 'countries', locale)}
        {frame.older > 0 && `, ${ui('including', locale)} ${frame.older} ${ui('olderFigure', locale)}`}
      </p>
    </section>
  );
}
