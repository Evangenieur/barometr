'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Link2, Share, X } from 'lucide-react';
import { closeShareMenu, offersVideo } from '@/lib/video/menu';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';
import type { Made } from '@/lib/video/make';

type Step = { is: 'choice' } | { is: 'making'; share: number } | { is: 'ready'; made: Made; url: string } | { is: 'drawing' } | { is: 'image'; file: File; url: string } | { is: 'failed'; reason: string; isImage: boolean };

const ROW = 'w-full min-h-[56px] flex items-center gap-3 px-4 py-2 rounded-lg bg-elevated text-start text-text-primary active:bg-white/15 transition-colors';
const MAIN = 'w-full h-[50px] flex items-center justify-center gap-2 rounded-lg bg-text-primary text-void text-md font-semibold active:opacity-80';

/**
 * The link, or a video made on the spot. The share sheet of the phone only opens on a fresh tap,
 * which the time to make the video uses up: it takes a second one.
 */
export function ShareMenu({ onLink, locale }: { onLink: () => void; locale: Locale }) {
  const [step, setStep] = useState<Step>({ is: 'choice' });
  const [hasVideo] = useState(offersVideo);
  const making = useRef<AbortController | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const isMaking = step.is === 'making';

  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      making.current?.abort();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  const url = step.is === 'ready' || step.is === 'image' ? step.url : null;
  useEffect(() => (url === null ? undefined : () => URL.revokeObjectURL(url)), [url]);

  const make = useCallback(async () => {
    making.current?.abort();
    const { signal } = (making.current = new AbortController());
    setStep({ is: 'making', share: 0 });
    try {
      const { makeVideo } = await import('@/lib/video/make');
      const made = await makeVideo(locale, signal, (canvas) => {
        canvas.className = 'w-full h-full block';
        screen.current?.replaceChildren(canvas);
      }, (share) => { if (!signal.aborted) setStep({ is: 'making', share }); });
      if (!signal.aborted) setStep({ is: 'ready', made, url: URL.createObjectURL(made.file) });
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setStep({ is: 'failed', reason: error instanceof Error ? error.message : String(error), isImage: false });
    }
  }, [locale]);

  const draw = useCallback(async () => {
    making.current?.abort();
    const { signal } = (making.current = new AbortController());
    setStep({ is: 'drawing' });
    try {
      const { makeImage } = await import('@/lib/video/make');
      const file = await makeImage(locale);
      if (!signal.aborted) setStep({ is: 'image', file, url: URL.createObjectURL(file) });
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setStep({ is: 'failed', reason: error instanceof Error ? error.message : String(error), isImage: true });
    }
  }, [locale]);

  const send = async (file: File) => {
    try {
      // The file alone: with a text or a link, some apps leave the video out
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setStep({ is: 'failed', reason: error instanceof Error ? error.message : String(error), isImage: file.type === 'image/png' });
    }
  };

  const title = step.is === 'ready' ? 'videoReady' : step.is === 'making' ? 'shareVideo'
    : step.is === 'image' ? 'imageReady' : step.is === 'drawing' ? 'shareImage'
    : step.is === 'failed' ? (step.isImage ? 'imageFailed' : 'videoFailed') : 'share';
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });

  return (
    <div
      data-keeps-replay
      className="absolute inset-x-0 top-0 bottom-[calc(-1*var(--map-under))] z-[150] flex flex-col justify-end bg-black/60"
      onClick={(e) => { if (e.target === e.currentTarget && !isMaking) closeShareMenu(); }}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ui('share', locale)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeShareMenu(); } }}
        className="outline-none w-full max-w-[460px] mx-auto rounded-t-xl bg-surface border-t border-x border-border-default px-4 pt-3 pb-[calc(var(--map-under)+16px+max(0px,var(--bottom-clear)))]"
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-md font-semibold text-text-primary" aria-live="polite">
            {ui(title, locale)}
          </h2>
          <button onClick={closeShareMenu} aria-label={ui('close', locale)} className="w-[44px] h-[44px] -me-2 flex items-center justify-center text-text-secondary">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {step.is === 'choice' && (
          <div className="flex flex-col gap-2">
            <button className={ROW} onClick={() => { closeShareMenu(); onLink(); }}>
              <Link2 size={20} className="flex-shrink-0" aria-hidden="true" />
              <span className="text-md">{ui('shareLink', locale)}</span>
            </button>
            <button className={ROW} onClick={() => { void draw(); }}>
              <ImageIcon size={20} className="flex-shrink-0" aria-hidden="true" />
              <span>
                <span className="block text-md">{ui('shareImage', locale)}</span>
                <span className="block text-xs text-text-secondary">{ui('shareImageHint', locale)}</span>
              </span>
            </button>
            {hasVideo && <button className={ROW} onClick={() => { void make(); }}>
              <Film size={20} className="flex-shrink-0" aria-hidden="true" />
              <span>
                <span className="block text-md">{ui('shareVideo', locale)}</span>
                <span className="block text-xs text-text-secondary">{ui('shareVideoHint', locale)}</span>
              </span>
            </button>}
          </div>
        )}

        {(isMaking || step.is === 'ready' || step.is === 'drawing' || step.is === 'image') && (
          <div className={cn('mx-auto mb-3 h-[min(50vh,440px)] low:h-[45vh] rounded-lg overflow-hidden bg-void', step.is === 'drawing' || step.is === 'image' ? 'aspect-[3/4]' : 'aspect-[4/5]')}>
            {isMaking
              ? <div ref={screen} className="w-full h-full" aria-hidden="true" />
              : step.is === 'ready' ? <video src={step.url} className="w-full h-full" autoPlay loop muted playsInline />
              // eslint-disable-next-line @next/next/no-img-element
              : step.is === 'image' && <img src={step.url} alt="" className="w-full h-full" />}
          </div>
        )}

        {isMaking && (
          <>
            <p className="text-sm text-text-secondary text-center tabular-nums mb-2">{ui('videoMaking', locale, { percent: Math.round(step.share * 100) })}</p>
            <div className="h-1 rounded-full bg-white/15 overflow-hidden" aria-hidden="true">
              <div className="h-full bg-text-primary" style={{ width: `${step.share * 100}%` }} />
            </div>
          </>
        )}

        {step.is === 'image' && (
          <button className={MAIN} onClick={() => { void send(step.file); }}>
            <Share size={18} aria-hidden="true" />
            {ui('imageSend', locale)}
          </button>
        )}

        {step.is === 'ready' && (
          <>
            <button className={MAIN} onClick={() => { void send(step.made.file); }}>
              <Share size={18} aria-hidden="true" />
              {ui('videoSend', locale)}
            </button>
            <p className="mt-2 text-xs text-text-secondary text-center tabular-nums">
              {ui('videoMade', locale, { seconds: format(step.made.seconds), size: format(step.made.file.size / 1e6) })}
            </p>
          </>
        )}

        {step.is === 'failed' && (
          <>
            <p className="mb-3 text-sm text-text-secondary break-words">{step.reason}</p>
            <button className={MAIN} onClick={() => { void (step.isImage ? draw() : make()); }}>{ui('retry', locale)}</button>
          </>
        )}
      </div>
    </div>
  );
}
