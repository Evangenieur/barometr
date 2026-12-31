import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Bin, EraseButton } from '@/components/map/EraseButton';
import { DIAL_ABOVE, YearDial } from '@/components/map/YearDial';
import { recorder } from '@/lib/replay/recorder';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Timeline, TimelineState } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

const BUTTON = 'pointer-events-auto relative z-10 w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-white/[0.06] hover:bg-white/15 active:bg-white/25 active:duration-0 transition-colors duration-500';
/** What the visitor does is being recorded for the link they may share */
const RECORDING = 'recording bg-[#E5334B] hover:bg-[#F0445A] active:bg-[#F0445A]';
const ICON = 'drop-shadow-[0_0_3px_#0B1219]';

const HINT_MS = 3500;

interface MapTimelineProps {
  timeline: Timeline;
  /** Erases the keyframe of the year or all of them, or puts them back */
  onAmend: (what: 'erase' | 'eraseAll' | 'undo') => void;
  /** Moves a keyframe from a year to another; false: it cannot go there */
  onShift: (from: number, to: number) => boolean;
  onScrub: (year: number, isStill: boolean) => void;
  /** Nothing turns by itself for visitors who asked for reduced motion */
  reducedMotion: boolean;
  /** What the figures of this year rest on, when it is not the same for all */
  note: string | null;
  locale: Locale;
}

interface MapYearProps {
  status: TimelineState['status'];
  /** Years of the figures on the map */
  years: { from: number; to: number };
  onRetry: () => void;
  locale: Locale;
}

/** The year at the same place and size, and a word where the dial would be, when there is only one year to show: no history, or not here yet */
export function MapYear({ status, years, onRetry, locale }: MapYearProps) {
  const note = status === 'none'
    ? `${years.from < years.to ? `${ui('dataYears', locale, { years: `${years.from}–${years.to}` })} · ` : ''}${ui('noHistory', locale)}`
    : status === 'error' ? ui('historyError', locale) : null;

  return (
    <section className={cn('max-w-[520px] low:max-w-[250px] mx-auto flex', DIAL_ABOVE ? 'flex-col-reverse' : 'flex-col')} aria-label={ui('timeline', locale)} aria-busy={status === 'loading'}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <span className="flex justify-end pe-2.5">
          {status === 'error' && (
            <button onClick={onRetry} aria-label={ui('retry', locale)} title={ui('retry', locale)} className={BUTTON}>
              <RotateCcw size={20} className={ICON} aria-hidden="true" />
            </button>
          )}
        </span>
        <span className="text-[44px] md:text-[56px] low:text-[34px] leading-[1.15] font-extrabold tabular-nums text-text-primary select-none">{years.to}</span>
        <span aria-hidden="true" />
      </div>
      <p className="h-[38px] flex items-center justify-center text-2xs text-text-secondary text-center tabular-nums">{note}</p>
    </section>
  );
}

/** The year in large type and the dial that turns it, laid over the top of the map without a frame */
export function MapTimeline({ timeline, onAmend, onShift, onScrub, reducedMotion, note, locale }: MapTimelineProps) {
  const { frames, index, isLatest, isPlaying, fadeMs, clock, seek, toggle } = timeline;
  const isRecording = useSyncExternalStore(recorder.subscribe, recorder.isRecording);
  const keyframes = useSyncExternalStore(recorder.subscribe, recorder.keyframes);
  const undoes = useSyncExternalStore(recorder.subscribe, recorder.undoes);
  const { year } = frames[index]!;
  // Just moved, a keyframe is under the needle: to put it back comes first
  const erasing = undoes === 'move' ? 'undo' : keyframes.includes(year) ? 'erase' : undoes ? 'undo' : keyframes.length > 0 ? 'all' : null;
  const [hint, setHint] = useState<{ text: string; isErase: boolean } | null>(null);
  const hintErase = useCallback((text: string | null) => setHint(text === null ? null : { text, isErase: true }), []);
  const [isThreatened, setThreatened] = useState(false);
  // Said once, when it can be of use
  const isHinted = useRef(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const hintMove = useCallback(() => {
    if (isHinted.current) return;
    isHinted.current = true;
    setHint({ text: ui('holdToMove', locale), isErase: false });
    hintTimer.current = setTimeout(() => setHint((now) => (now?.isErase ? now : null)), HINT_MS);
  }, [locale]);
  useEffect(() => () => clearTimeout(hintTimer.current), []);
  const control = ui(isPlaying ? 'pause' : isLatest ? 'replay' : 'play', locale);
  const action = isRecording ? `${control} · ${ui('recording', locale)}` : control;
  const Icon = isPlaying ? Pause : isLatest ? RotateCcw : Play;

  return (
    <section className="max-w-[520px] low:max-w-[250px] mx-auto" aria-label={ui('timeline', locale)}>
      <YearDial frames={frames} index={index} onSeek={seek} onScrub={onScrub} onShift={onShift} onKeyframe={hintMove} isThreatened={isThreatened} turnMs={reducedMotion ? 0 : fadeMs} clock={clock} locale={locale} side={!isPlaying && erasing && (
        <EraseButton year={year} mode={erasing} undoes={undoes} count={keyframes.length} onAmend={onAmend} onHint={hintErase} onThreat={setThreatened} locale={locale} />
      )}>
        <button
          onClick={toggle}
          data-play
          data-recording={isRecording ? '' : undefined}
          aria-label={action}
          title={action}
          className={cn(BUTTON, isRecording && RECORDING)}
        >
          <Icon size={20} className={ICON} aria-hidden="true" />
        </button>
      </YearDial>
      {(hint ?? note) && (
        <p className="pt-0.5 low:-mx-12 text-2xs text-text-secondary text-center tabular-nums">
          {hint?.isErase && <span className="inline-block align-[-3px] me-1.5 text-text-primary"><Bin size={15} fill="tried" /></span>}
          {hint?.text ?? note}
        </p>
      )}
    </section>
  );
}
