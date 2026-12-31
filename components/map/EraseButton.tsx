import { useEffect, useRef, useState } from 'react';
import { Trash2, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

/** Beside the year: large for the finger, light for the eye */
const DISCREET = 'pointer-events-auto touch-none select-none [-webkit-touch-callout:none] relative z-10 w-[44px] h-[44px] -ms-1.5 flex-shrink-0 rounded-full flex items-center justify-center text-text-primary hover:opacity-100 active:opacity-100 animate-in transition-opacity duration-300';
const ICON = 'drop-shadow-[0_0_3px_#0B1219]';
/** The bin fills up meanwhile, once it is clear that this is no tap */
const HOLD_MS = 900;
const TAP_MS = 200;
const HINT_MS = 3500;
/** Let go after that long, it was a long press thought better of, not a tap */
const LET_GO_MS = 400;

/** Said the first times a keyframe goes and others stay, no more once the long press has been used */
const HINTS_KEY = 'barometr.eraseHints';
const HINTS = 2;
let hintsGiven = 0;
function countHints(add: number): number {
  try {
    hintsGiven = Math.max(hintsGiven, Number(localStorage.getItem(HINTS_KEY)) || 0) + add;
    if (add > 0) localStorage.setItem(HINTS_KEY, String(hintsGiven));
  } catch { /* storage blocked: counted for this visit */ }
  return hintsGiven;
}

/** Fills with red from the bottom, over `fill` ms; 'tried' starts to, then empties, on its own; 'held' fills up as soon as it is there */
export function Bin({ size, fill }: { size: number; fill: number | null | 'tried' | 'held' }) {
  return (
    <span className="relative block" aria-hidden="true">
      <Trash2 size={size} strokeWidth={1.75} className={ICON} />
      <Trash2
        size={size}
        strokeWidth={1.75}
        className={cn('absolute inset-0 text-[#F0445A] fill-[#F0445A]/40', fill === 'tried' ? 'bin-tried' : fill === 'held' ? 'bin-held' : 'transition-[clip-path] ease-linear')}
        style={fill === 'tried' ? undefined : fill === 'held' ? { animationDuration: `${HOLD_MS - TAP_MS}ms` } : { clipPath: `inset(${fill === null ? 100 : 0}% 0 0 0)`, transitionDuration: `${fill ?? 150}ms` }}
      />
    </span>
  );
}

/** The finger is on the bin: a large one fills up beside it, in place of the year. The dots about to go are just above. */
export function EraseAll({ locale }: { locale: Locale }) {
  return (
    <span className="erase-all absolute inset-y-0 end-0 flex items-center gap-2 whitespace-nowrap text-text-primary pointer-events-none" aria-hidden="true">
      <span className="text-sm font-semibold [text-shadow:0_0_4px_#0B1219]" dir="auto">{ui('eraseAll', locale)}</span>
      <Bin size={38} fill="held" />
    </span>
  );
}

interface EraseButtonProps {
  year: number;
  /** erase: the year has a keyframe. all: only other years do. undo: something was just taken out. */
  mode: 'erase' | 'all' | 'undo';
  undoes: 'erase' | 'move' | null;
  /** Keyframes there are, whatever their year */
  count: number;
  onAmend: (what: 'erase' | 'eraseAll' | 'undo') => void;
  /** Says how to erase everything, null to stop saying it */
  onHint: (hint: string | null) => void;
  /** A long press is under way: what is about to go shows it */
  onThreat: (isOn: boolean) => void;
  locale: Locale;
}

/** A tap erases the keyframe of the year, a long press all of them */
export function EraseButton({ year, mode, undoes, count, onAmend, onHint, onThreat, locale }: EraseButtonProps) {
  const [isHeld, setHeld] = useState(false);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const pressedAt = useRef(Infinity);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>();
  /** The press has done its work: the click that ends it must not undo it */
  const isDone = useRef(false);
  const tell = useRef({ onHint, onThreat });
  tell.current = { onHint, onThreat };
  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    clearTimeout(hintTimer.current);
    tell.current.onHint(null);
    tell.current.onThreat(false);
  }, []);

  const press = () => {
    isDone.current = false;
    pressedAt.current = performance.now();
    timers.current.forEach(clearTimeout);
    // Just after a tap the bin has made way for the arrow: held, it comes back
    if (count === 0) return;
    timers.current = [
      setTimeout(() => { setHeld(true); onThreat(true); }, TAP_MS),
      setTimeout(() => {
        isDone.current = true;
        setHeld(false);
        onThreat(false);
        onHint(null);
        countHints(HINTS);
        onAmend('eraseAll');
      }, HOLD_MS),
    ];
  };
  const release = () => {
    timers.current.forEach(clearTimeout);
    if (isHeld && !isDone.current && performance.now() - pressedAt.current > LET_GO_MS) isDone.current = true;
    setHeld(false);
    onThreat(false);
  };
  const hint = () => {
    onHint(ui('holdToEraseAll', locale));
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => onHint(null), HINT_MS);
  };
  const click = () => {
    release();
    if (isDone.current) { isDone.current = false; return; }
    if (mode === 'all') { hint(); return; }
    onAmend(mode);
    if (mode === 'erase' && count > 1 && countHints(0) < HINTS) { countHints(1); hint(); }
    else onHint(null);
  };

  const all = ui('holdToEraseAll', locale);
  const undo = ui(undoes === 'move' ? 'undoMove' : 'undoErase', locale);
  const label = mode === 'undo' ? (count > 0 ? `${undo} · ${all}` : undo) : mode === 'all' ? all : `${ui('eraseMoves', locale, { years: year })} · ${all}`;
  const isKey = (e: React.KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <button
      data-amend={mode}
      aria-label={label}
      title={label}
      className={cn(DISCREET, isHeld ? 'opacity-100' : mode === 'all' ? 'opacity-25' : 'opacity-60')}
      onPointerDown={(e) => { if (e.button === 0) press(); }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onContextMenu={(e) => e.preventDefault()}
      // The key held down does what the finger does; its click comes on release
      onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(); } }}
      onKeyUp={(e) => { if (isKey(e)) { e.preventDefault(); click(); } }}
      onBlur={release}
      onClick={click}
    >
      {mode === 'undo' && !isHeld ? <Undo2 size={18} strokeWidth={1.75} className={ICON} aria-hidden="true" /> : (
        <span className={cn('transition-transform ease-out', isHeld ? 'scale-150' : 'duration-200')} style={isHeld ? { transitionDuration: `${HOLD_MS - TAP_MS}ms` } : undefined}>
          <Bin size={17} fill={isHeld ? HOLD_MS - TAP_MS : null} />
        </span>
      )}
    </button>
  );
}
