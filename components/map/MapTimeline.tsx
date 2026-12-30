import { Pause, Play, RotateCcw } from 'lucide-react';
import { YearDial } from '@/components/map/YearDial';
import { localeInfo } from '@/lib/i18n/locales';
import { ui } from '@/lib/utils/i18n';
import type { Timeline, TimelineState } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

const BUTTON = 'pointer-events-auto relative z-10 w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-white/[0.06] hover:bg-white/15 transition-colors';
const ICON = 'drop-shadow-[0_0_3px_#0B1219]';

interface MapTimelineProps {
  timeline: Timeline;
  /** Nothing turns by itself for visitors who asked for reduced motion */
  reducedMotion: boolean;
  locale: Locale;
}

interface MapYearProps {
  status: TimelineState['status'];
  /** Years of the figures on the map */
  years: { from: number; to: number };
  onRetry: () => void;
  locale: Locale;
}

/** Same place and same size as the dial, when there is only one year to show: no history, or not here yet */
export function MapYear({ status, years, onRetry, locale }: MapYearProps) {
  const note = status === 'none'
    ? `${years.from < years.to ? `${ui('data', locale)} ${years.from}–${years.to} · ` : ''}${ui('noHistory', locale)}`
    : status === 'error' ? ui('historyError', locale) : null;

  return (
    <section className="max-w-[520px] mx-auto" aria-label={ui('timeline', locale)} aria-busy={status === 'loading'}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <span className="flex justify-end pe-2.5">
          {status === 'error' && (
            <button onClick={onRetry} aria-label={ui('retry', locale)} title={ui('retry', locale)} className={BUTTON}>
              <RotateCcw size={20} className={ICON} aria-hidden="true" />
            </button>
          )}
        </span>
        <span className="text-[44px] md:text-[56px] leading-[1.15] font-extrabold tabular-nums text-text-primary select-none">{years.to}</span>
        <span aria-hidden="true" />
      </div>
      <p className="h-[38px] pt-0.5 text-2xs text-text-secondary text-center tabular-nums">{note}</p>
    </section>
  );
}

/** The year in large type and the dial that turns it, laid over the top of the map without a frame */
export function MapTimeline({ timeline, reducedMotion, locale }: MapTimelineProps) {
  const { frames, index, isLatest, isPlaying, fadeMs, seek, toggle } = timeline;
  const action = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section className="max-w-[520px] mx-auto" aria-label={ui('timeline', locale)}>
      <YearDial frames={frames} index={index} onSeek={seek} turnMs={reducedMotion ? 0 : fadeMs} isPlaying={isPlaying} locale={locale}>
        <button
          onClick={toggle}
          aria-label={action}
          title={action}
          className={BUTTON}
        >
          <Icon size={20} className={ICON} aria-hidden="true" />
        </button>
      </YearDial>
    </section>
  );
}
