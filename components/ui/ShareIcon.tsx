import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Share2 } from 'lucide-react';
import { recordingIn } from '@/lib/address';
import { recorder } from '@/lib/replay/recorder';
import { flyToShare } from '@/lib/shareFlight';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

const WAIT_MS = 6000;

interface ShareIconProps {
  size: number;
  /** The first keyframe flies to it */
  isMain?: boolean;
  /** The link is leaving with its animation: says so */
  isSending: boolean;
  locale: Locale;
}

/** With a red dot, that of the keyframes, as long as the link would hold an animation */
export function ShareIcon({ size, isMain = false, isSending, locale }: ShareIconProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const hasMoves = useSyncExternalStore(recorder.subscribe, recorder.isShareable, () => false);
  const [isLanded, setLanded] = useState(hasMoves);
  useEffect(() => {
    if (!hasMoves) { setLanded(false); return; }
    // Came with the link: it is there already
    const isOwn = recordingIn(window.location.hash) === '';
    if (!isMain || !isOwn || recorder.isLocked() || recorder.isTold()) { setLanded(true); return; }
    // Once the hand has left the map: under a gesture, nobody would see it
    const since = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const leave = () => {
      if ((recorder.isBusy() || recorder.marks.length === 0) && performance.now() - since < WAIT_MS) { timer = setTimeout(leave, 100); return; }
      timer = setTimeout(() => setLanded(true), ref.current ? flyToShare(ref.current, 'first') : 0);
    };
    leave();
    return () => clearTimeout(timer);
  }, [hasMoves, isMain]);

  // Played to the end, all of them go into the link, those of the dial staying where they are
  const isAtEnd = useSyncExternalStore(recorder.subscribe, recorder.isAtEnd, () => false);
  const [landings, setLandings] = useState(0);
  useEffect(() => {
    if (!isMain || !isAtEnd) return;
    const since = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const leave = () => {
      if (recorder.isBusy() && performance.now() - since < WAIT_MS) { timer = setTimeout(leave, 100); return; }
      if (!recorder.tells() || recorder.isLocked() || !ref.current) return;
      timer = setTimeout(() => { setLanded(true); setLandings((n) => n + 1); }, flyToShare(ref.current, 'end'));
    };
    timer = setTimeout(leave, 300);
    return () => clearTimeout(timer);
  }, [isAtEnd, isMain]);

  return (
    <span ref={ref} className="relative flex">
      <Share2 size={size} aria-hidden="true" />
      {hasMoves && isLanded && (
        <span
          key={`${isSending} ${landings}`}
          data-share-dot
          className="share-dot absolute -top-[3px] -end-[4px] w-[7px] h-[7px] rounded-full bg-[#F0445A] ring-[1.5px] ring-void"
          style={isSending ? { animationDelay: '260ms' } : undefined}
          aria-hidden="true"
        />
      )}
      {isSending && (
        <span role="status" className={cn('share-label absolute top-full mt-2.5 end-1/2 translate-x-1/2 rtl:-translate-x-1/2 z-10 px-2.5 py-1 rounded-full whitespace-nowrap text-xs font-medium text-white bg-[#C92A42] shadow-lg pointer-events-none')}>
          {ui('animationIncluded', locale)}
        </span>
      )}
    </span>
  );
}
