'use client';

import { useCallback, useRef, useState } from 'react';
import { copyText } from '@/lib/copy';
import { isOwnWork, recordingIn } from '@/lib/address';
import { writeLinkRanking } from '@/lib/linkFavorites';
import { decodeReplay } from '@/lib/replay/codec';
import { recorder } from '@/lib/replay/recorder';
import { flyToShare } from '@/lib/shareFlight';
import { offersMenu, openShareMenu } from '@/lib/video/menu';
import { CARD_PARAM, writeCard } from '@/lib/share-params';
import { warmPreview } from '@/lib/warmPreview';

const LABEL_MS = 1600;

/** Shares the address of the current view: the phone's own share sheet, a copied link elsewhere */
export function useShareLink() {
  /** Says what became of the link */
  const [isShown, setIsShown] = useState(false);
  const [isFailed, setFailed] = useState(false);
  /** What the link shows besides the view: what the visitor did while the years played, their favourites */
  const [message, setMessage] = useState('linkCopied');

  /** It leaves with an animation, which the button says */
  const [isSending, setSending] = useState(false);
  const isBusy = useRef(false);

  /** `button`: where the dots of the keyframes go */
  const shareLink = useCallback(async (button: Element) => {
    if (isBusy.current) return;
    const address = new URL(window.location.href);
    // Without one, the address keeps the replay it came with, if any
    const recording = recorder.hash() ?? (isOwnWork() ? '' : recordingIn(address.hash));
    const stacks = decodeReplay(recording)?.stacks ?? [];
    const favorites = writeLinkRanking(recording !== '', stacks.some(({ nav }) => nav.ranking));
    address.hash = [recording, favorites].filter(Boolean).join('&');
    setMessage(!favorites ? (recording ? 'linkCopiedMoves' : 'linkCopied') : recording ? 'linkCopiedBoth' : 'linkCopiedFavorites');
    // Social networks never see what follows the # sign: the last country shown on the way is told apart, with its circled figures
    const shown = address.searchParams.has('country') ? undefined
      : stacks.findLast(({ nav }) => nav.countryCode !== null)?.nav;
    if (shown) address.searchParams.set(CARD_PARAM, writeCard(shown));
    else address.searchParams.delete(CARD_PARAM);
    const url = address.href;
    void warmPreview(url);
    let flight = 0;
    if (recording && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flight = flyToShare(button, 'share');
      setSending(true);
      setTimeout(() => setSending(false), LABEL_MS);
    }
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      // The share sheet needs a tap still fresh, which less than a second leaves it: only where the browser can tell
      if (flight > 0 && navigator.userActivation) {
        isBusy.current = true;
        await new Promise((done) => setTimeout(done, flight));
        isBusy.current = false;
      }
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        // The person closed the sheet; any other refusal falls back to the copy
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const isDone = await copyText(url);
    if (!isDone) {
      setSending(false);
      setMessage('linkNotCopied');
    }
    setFailed(!isDone);
    setIsShown(true);
  }, []);

  const share = useCallback(async (button: Element) => {
    if (offersMenu()) openShareMenu(() => { void shareLink(button); });
    else await shareLink(button);
  }, [shareLink]);

  const dismiss = useCallback(() => setIsShown(false), []);
  return { share, isShown, isFailed, message, isSending, dismiss };
}
