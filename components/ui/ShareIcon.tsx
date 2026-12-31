import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Share2 } from 'lucide-react';
import { recordingIn } from '@/lib/linkFavorites';
import { recorder } from '@/lib/replay/recorder';
import { flyToShare } from '@/lib/shareFlight';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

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
    const ms = isMain && isOwn && ref.current ? flyToShare(ref.current, true) : 0;
    const timer = setTimeout(() => setLanded(true), ms);
    return () => clearTimeout(timer);
  }, [hasMoves, isMain]);

  return (
    <span ref={ref} className="relative flex">
      <Share2 size={size} aria-hidden="true" />
      {hasMoves && isLanded && (
        <span
          key={String(isSending)}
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
