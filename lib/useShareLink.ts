'use client';

import { useCallback, useState } from 'react';
import { recordingIn, writeLinkRanking } from '@/lib/linkFavorites';
import { decodeReplay } from '@/lib/replay/codec';
import { recorder } from '@/lib/replay/recorder';
import { CARD_PARAM, writeCard } from '@/lib/share-params';

/** Shares the address of the current view: the phone's own share sheet, a copied link elsewhere */
export function useShareLink() {
  const [isCopied, setIsCopied] = useState(false);
  /** What the link shows besides the view: what the visitor did while the years played, their favourites */
  const [message, setMessage] = useState('linkCopied');

  const share = useCallback(async () => {
    const address = new URL(window.location.href);
    // Without one, the address keeps the replay it came with
    const recording = recorder.hash() ?? recordingIn(address.hash);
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
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        // The person closed the sheet; any other refusal falls back to the copy
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
    } catch {
      // Clipboard blocked: the address bar still holds the link
    }
  }, []);

  const dismiss = useCallback(() => setIsCopied(false), []);
  return { share, isCopied, message, dismiss };
}
