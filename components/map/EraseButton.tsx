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
const HINT_MS = 2500;

interface EraseButtonProps {
  year: number;
  /** erase: the year has a keyframe. all: only other years do. undo: something was just taken out. */
  mode: 'erase' | 'all' | 'undo';
  undoes: 'erase' | 'move' | null;
  onAmend: (what: 'erase' | 'eraseAll' | 'undo') => void;
  /** Says how to erase everything, null to stop saying it */
  onHint: (hint: string | null) => void;
  locale: Locale;
}

/** A tap erases the keyframe of the year, a long press all of them */
export function EraseButton({ year, mode, undoes, onAmend, onHint, locale }: EraseButtonProps) {
  const [isHeld, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const hintTimer = useRef<ReturnType<typeof setTimeout>>();
  /** The press has done its work: the click that ends it must not undo it */
  const isDone = useRef(false);
  const hintRef = useRef(onHint);
  hintRef.current = onHint;
  useEffect(() => () => {
    clearTimeout(timer.current);
    clearTimeout(hintTimer.current);
    hintRef.current(null);
  }, []);

  const press = () => {
    isDone.current = false;
    if (mode === 'undo') return;
    clearTimeout(timer.current);
    setHeld(true);
    timer.current = setTimeout(() => {
      isDone.current = true;
      setHeld(false);
      onHint(null);
      onAmend('eraseAll');
    }, HOLD_MS);
  };
  const release = () => {
    clearTimeout(timer.current);
    setHeld(false);
  };
  const click = () => {
    release();
    if (isDone.current) { isDone.current = false; return; }
    if (mode !== 'all') { onAmend(mode); return; }
    onHint(ui('holdToEraseAll', locale));
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => onHint(null), HINT_MS);
  };

  const all = ui('holdToEraseAll', locale);
  const label = mode === 'undo' ? ui(undoes === 'move' ? 'undoMove' : 'undoErase', locale) : mode === 'all' ? all : `${ui('eraseMoves', locale, { years: year })} · ${all}`;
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
      {mode === 'undo' ? <Undo2 size={18} strokeWidth={1.75} className={ICON} aria-hidden="true" /> : (
        <span className={cn('relative transition-transform ease-out', isHeld ? 'scale-150' : 'duration-200')} style={isHeld ? { transitionDuration: `${HOLD_MS - TAP_MS}ms`, transitionDelay: `${TAP_MS}ms` } : undefined}>
          <Trash2 size={17} strokeWidth={1.75} className={ICON} aria-hidden="true" />
          <Trash2
            size={17}
            strokeWidth={1.75}
            aria-hidden="true"
            className="absolute inset-0 text-[#F0445A] fill-[#F0445A]/40 transition-[clip-path] ease-linear"
            style={{
              clipPath: `inset(${isHeld ? 0 : 100}% 0 0 0)`,
              transitionDuration: isHeld ? `${HOLD_MS - TAP_MS}ms` : '150ms',
              transitionDelay: isHeld ? `${TAP_MS}ms` : '0ms',
            }}
          />
        </span>
      )}
    </button>
  );
}
