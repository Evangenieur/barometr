import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RotateCcw } from 'lucide-react';
import { Bin, EraseButton } from '@/components/map/EraseButton';
import { noteHints } from '@/components/map/MapNote';
import { PlayButton, RestCount } from '@/components/map/PlayButton';
import { DIAL_ABOVE, YearDial } from '@/components/map/YearDial';
import { hintsOf } from '@/lib/hints';
import { recorder } from '@/lib/replay/recorder';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Resting } from '@/components/map/PlayButton';
import type { Room } from '@/components/map/YearDial';
import type { Curve } from '@/lib/curve';
import type { Timeline, TimelineState } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

const BUTTON = 'pointer-events-auto relative z-10 w-[44px] h-[44px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-white/[0.06] hover:bg-white/15 active:bg-white/25 active:duration-0 transition-colors duration-500';
/** What the visitor does is being recorded for the link they may share */
const RECORDING = 'recording bg-[#E5334B] hover:bg-[#F0445A] active:bg-[#F0445A]';
const ICON = 'drop-shadow-[0_0_3px_#0B1219]';

const HINT_MS = 3500;
/** That a long press on the year locks the animation or opens it to changes: no more once it has been used */
const lockHints = hintsOf('barometr.lockHints', 2);

interface MapTimelineProps {
  timeline: Timeline;
  /** Figures of the selected country */
  curve: Curve | null;
  room: Room;
  /** The years of another map are on their way: this one stays, out of reach, until then */
  isHeld: boolean;
  /** Erases the keyframe of the year or all of them, or puts them back */
  onAmend: (what: 'erase' | 'eraseAll' | 'undo') => void;
  /** Moves a keyframe from a year to another; false: it cannot go there */
  onShift: (from: number, to: number) => boolean;
  /** Nothing is recorded any more, or it is again. Returns whether it is locked. */
  onLock: () => boolean;
  onScrub: (year: number, isStill: boolean) => void;
  /** The years stop on this one, for a pause to be put there */
  onHalt: (year: number, isStill: boolean) => void;
  /** The comment of the year is being written */
  isWriting: boolean;
  onWriting: (is: boolean) => void;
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
      <p data-dial={38} className="h-[calc(38px+var(--curve,0px))] flex items-center justify-center text-2xs text-text-secondary text-center tabular-nums">{note}</p>
    </section>
  );
}

/** The year in large type and the dial that turns it, laid over the top of the map without a frame */
export function MapTimeline({ timeline, curve, room, isHeld, onAmend, onShift, onLock, onScrub, onHalt, isWriting, onWriting, reducedMotion, note, locale }: MapTimelineProps) {
  const { frames, index, isLatest, isPlaying, fadeMs, clock, seek } = timeline;
  const isRecording = useSyncExternalStore(recorder.subscribe, recorder.isRecording);
  const keyframes = useSyncExternalStore(recorder.subscribe, recorder.keyframes);
  const rests = useSyncExternalStore(recorder.subscribe, recorder.rests);
  const isLocked = useSyncExternalStore(recorder.subscribe, recorder.isLocked);
  const undoes = useSyncExternalStore(recorder.subscribe, recorder.undoes);
  const { year } = frames[index]!;
  // Just moved, a keyframe is under the needle: to put it back comes first
  const erasing = undoes === 'move' ? 'undo' : keyframes.includes(year) ? 'erase' : undoes ? 'undo' : keyframes.length > 0 ? 'all' : null;
  const [hint, setHint] = useState<{ text: string; isErase: boolean } | null>(null);
  const hintErase = useCallback((text: string | null) => setHint((now) => (text !== null ? { text, isErase: true } : now?.isErase ? null : now)), []);
  const [isThreatened, setThreatened] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => { section.current?.toggleAttribute('inert', isHeld); }, [isHeld]);
  const [resting, setResting] = useState<Resting | null>(null);
  // One then the other, when they can be of use, once each
  const hinted = useRef(0);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const say = useCallback((text: string) => {
    clearTimeout(hintTimer.current);
    setHint({ text, isErase: false });
    hintTimer.current = setTimeout(() => setHint((now) => (now?.isErase ? now : null)), HINT_MS);
  }, []);
  const hintKeyframe = useCallback(() => {
    // Locked, the map was the visitor's: a dot brings it back to the animation
    if (recorder.isLocked()) { recorder.rejoin(); return; }
    const key = (['holdToMove', 'holdToRest'] as const)[hinted.current++];
    if (key) say(ui(key, locale));
  }, [say, locale]);
  useEffect(() => () => clearTimeout(hintTimer.current), []);
  // What it says is done
  useEffect(() => { if (isWriting) setHint(null); }, [isWriting]);
  // A keyframe, or how the story ends
  const canWrite = !isPlaying && (keyframes.includes(year) || (isLatest && keyframes.length > 0) || isWriting);
  const seenKeyframes = useRef(new Set<number>());
  useEffect(() => {
    const isNew = !isPlaying && keyframes.includes(year) && !seenKeyframes.current.has(year);
    keyframes.forEach((mark) => seenKeyframes.current.add(mark));
    if (!isNew) return;
    if (recorder.notes().every((one) => one.year !== year) && noteHints.take()) say(ui('tapToNote', locale));
    else if (lockHints.take()) say(ui('holdToLock', locale));
  }, [keyframes, year, isPlaying, say, locale]);
  // Someone else's animation has been seen: how to change it
  const hasPlayed = useRef(false);
  useEffect(() => {
    if (isPlaying) { hasPlayed.current = true; return; }
    if (!hasPlayed.current) return;
    hasPlayed.current = false;
    if (isLocked && recorder.marks.length > 0 && lockHints.take()) say(ui('holdToEdit', locale));
  }, [isPlaying, isLocked, say, locale]);
  const toggleLock = () => {
    onWriting(false);
    lockHints.end();
    // They are not new, only within reach again
    recorder.marks.forEach((mark) => seenKeyframes.current.add(mark));
    say(ui(onLock() ? 'editOff' : 'editOn', locale));
  };
  return (
    <section ref={section} aria-busy={isHeld} className={cn('max-w-[520px] low:max-w-[250px] mx-auto transition-opacity duration-300', isHeld && 'opacity-50 delay-150')} aria-label={ui('timeline', locale)}>
      <YearDial frames={frames} index={index} curve={curve} room={room} onSeek={seek} onScrub={onScrub} onShift={onShift} onKeyframe={hintKeyframe} onYearHold={toggleLock} isLocked={isLocked} onYearTap={isLocked ? () => say(ui('editOff', locale)) : canWrite ? () => onWriting(!isWriting) : null} isThreatened={isThreatened} resting={resting} turnMs={reducedMotion ? 0 : fadeMs} clock={clock} locale={locale} side={resting ? <RestCount seconds={resting.seconds} locale={locale} /> : !isPlaying && erasing && (
        <EraseButton year={year} mode={erasing} undoes={undoes} count={keyframes.length} onAmend={onAmend} onHint={hintErase} onThreat={setThreatened} locale={locale} />
      )}>
        <PlayButton timeline={timeline} isRecording={isRecording} isLocked={isLocked} rest={rests.find((rest) => rest.year === year)?.seconds ?? 0} onHalt={onHalt} onResting={setResting}
          onHint={say} className={cn(BUTTON, isRecording && RECORDING)} iconClass={ICON} locale={locale} />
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
