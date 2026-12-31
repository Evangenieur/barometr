import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, MessageSquarePlus, MessageSquareText } from 'lucide-react';
import { cleanNote, MAX_NOTE, noteAt } from '@/lib/notes';
import { recorder } from '@/lib/replay/recorder';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Note } from '@/lib/notes';
import type { Timeline } from '@/lib/useTimeline';
import type { Locale } from '@/lib/domains/types';

const isSame = (a: Note, b: Note) => a.year === b.year && a.text === b.text;

/** The comment on screen: the one the years went past while they play, that of the year on the dial otherwise */
function useShownNote(timeline: Timeline, notes: Note[]): Note | null {
  const { clock, isLatest } = timeline;
  const year = timeline.frames[timeline.index]!.year;
  const [passing, setPassing] = useState<Note | null>(null);
  const last = useRef<ReturnType<typeof noteAt>>(null);
  useEffect(() => {
    if (!clock) return;
    let frame = 0;
    const run = () => {
      frame = requestAnimationFrame(run);
      const now = noteAt(notes, clock, performance.now());
      last.current = now;
      setPassing((before) => (now && before && isSame(now, before) ? before : now && { year: now.year, text: now.text }));
    };
    run();
    return () => cancelAnimationFrame(frame);
  }, [clock, notes]);

  // Stopped while one was being read: it stays with that year. At the end of the years, for the time it had left.
  const [held, setHeld] = useState<{ note: Note; on: number } | null>(null);
  const isPlaying = clock !== null;
  useLayoutEffect(() => {
    const note = last.current;
    last.current = null;
    if (isPlaying || !note) return;
    setHeld({ note, on: year });
    if (!isLatest) return;
    const timer = setTimeout(() => setHeld(null), Math.max(0, note.until - performance.now()));
    return () => clearTimeout(timer);
  }, [isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  const known = (note: Note | null | undefined) => (note && notes.some((other) => isSame(other, note)) ? note : null);
  if (isPlaying) return known(passing);
  return notes.find((note) => note.year === year) ?? (held?.on === year ? known(held.note) : null);
}

const ICON = 'drop-shadow-[0_0_3px_#0B1219]';
/** Beside the bin, as light as it is */
export function NoteButton({ hasNote, isWriting, onWrite, locale }: { hasNote: boolean; isWriting: boolean; onWrite: () => void; locale: Locale }) {
  const label = ui(hasNote ? 'editNote' : 'addNote', locale);
  const Icon = hasNote ? MessageSquareText : MessageSquarePlus;
  return (
    <button
      data-note
      aria-label={label}
      aria-expanded={isWriting}
      title={label}
      // The field keeps the focus: losing it closes it, and the click would open it again
      onMouseDown={(e) => e.preventDefault()}
      onClick={onWrite}
      className={cn('pointer-events-auto relative z-10 w-[44px] h-[44px] -ms-1.5 low:-ms-3 flex-shrink-0 rounded-full flex items-center justify-center text-text-primary hover:opacity-100 active:opacity-100 animate-in transition-opacity duration-300', hasNote || isWriting ? 'opacity-100' : 'opacity-60')}
    >
      <Icon size={18} strokeWidth={1.75} className={ICON} aria-hidden="true" />
    </button>
  );
}

const CARD = 'mx-auto w-fit max-w-[min(100%,360px)] rounded-xl bg-[#0B1219]/85 shadow-lg [text-shadow:none]';

interface MapNoteProps {
  timeline: Timeline;
  isWriting: boolean;
  onWriting: (is: boolean) => void;
  /** A panel covers the map up to the year, or over it */
  isCovered: boolean;
  locale: Locale;
}

/** What the author of the link says of a year, always signed as such. Plain text: anyone can make a link. */
export function MapNote({ timeline, isWriting, onWriting, isCovered, locale }: MapNoteProps) {
  const notes = useSyncExternalStore(recorder.subscribe, recorder.notes);
  const shown = useShownNote(timeline, notes);
  const { year } = timeline.frames[timeline.index]!;
  if (!isWriting && !shown) return null;
  return (
    <>
    {/* A tap beside the field closes it, and chooses no country */}
    {isWriting && <div className="absolute z-10 inset-x-0 bottom-0 top-[calc(var(--map-top)+116px)] low:top-[calc(var(--map-top)+92px)]" onClick={() => onWriting(false)} />}
    <div
      data-turns
      className={cn('absolute inset-x-0 px-3 pointer-events-none', isCovered ? 'z-[51]' : 'z-10',
        isCovered && !isWriting ? 'bottom-[calc(18px+max(0px,var(--bottom-clear)))]' : 'top-[calc(var(--map-top)+116px)] low:top-[calc(var(--map-top)+92px)]')}
    >
      {isWriting ? <NoteField key={year} year={year} text={notes.find((note) => note.year === year)?.text ?? ''} onDone={() => onWriting(false)} locale={locale} /> : (
        <figure key={`${shown!.year} ${shown!.text}`} role="status" className={cn(CARD, 'map-note px-3.5 py-2 text-center', isCovered && '!bg-[#0B1219] border border-border-default')}>
          <blockquote dir="auto" className="text-[15px] leading-snug font-semibold text-text-primary [overflow-wrap:anywhere] text-balance">{shown!.text}</blockquote>
          <figcaption className="mt-0.5 text-2xs text-text-secondary"><span className="tabular-nums">{shown!.year}</span> · {ui('noteAuthor', locale)}</figcaption>
        </figure>
      )}
    </div>
    </>
  );
}

/** Kept at each letter: whatever closes it, a finger on the map or on the dial, nothing is lost. Escape brings back what was there. */
function NoteField({ year, text: before, onDone, locale }: { year: number; text: string; onDone: () => void; locale: Locale }) {
  const [text, setText] = useState(before);
  const [start] = useState(before);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = field.current!;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  useEffect(() => {
    const el = field.current!;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const change = (next: string) => {
    const letters = [...next.replace(/\s*\n\s*/g, ' ')].slice(0, MAX_NOTE).join('');
    setText(letters);
    recorder.annotate(year, letters);
  };
  const label = ui('notePlaceholder', locale, { years: year });
  return (
    <form
      className={cn(CARD, 'pointer-events-auto !w-full !bg-[#0B1219]/95 p-2 ps-3.5 flex items-end gap-2 border border-border-default')}
      onSubmit={(e) => { e.preventDefault(); onDone(); }}
    >
      <div className="flex-1 min-w-0">
        <textarea
          ref={field}
          rows={1}
          dir="auto"
          value={text}
          placeholder={label}
          aria-label={label}
          enterKeyHint="done"
          // Smaller, an iPhone would zoom in on it
          className="block w-full resize-none overflow-hidden bg-transparent !outline-none text-[16px] leading-snug font-semibold text-text-primary placeholder:text-text-muted placeholder:font-normal"
          onChange={(e) => change(e.target.value)}
          onBlur={onDone}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') { e.preventDefault(); onDone(); }
            if (e.key === 'Escape') {
              recorder.annotate(year, start);
              onDone();
            }
          }}
        />
        <p className="mt-1 flex justify-between gap-2 text-2xs text-text-secondary">
          <span>{ui('noteAuthor', locale)}</span>
          <span className="tabular-nums" dir="ltr">{[...cleanNote(text)].length}/{MAX_NOTE}</span>
        </p>
      </div>
      <button type="submit" onMouseDown={(e) => e.preventDefault()} aria-label={ui('noteDone', locale)} title={ui('noteDone', locale)} className="w-[40px] h-[40px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary bg-white/10 hover:bg-white/20 transition-colors">
        <Check size={20} aria-hidden="true" />
      </button>
    </form>
  );
}
