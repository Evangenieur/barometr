'use client';

import { useCallback, useState } from 'react';
import { recorder } from '@/lib/replay/recorder';

/** Shares the address of the current view: the phone's own share sheet, a copied link elsewhere */
export function useShareLink() {
  const [isCopied, setIsCopied] = useState(false);
  /** The link shows again what the visitor did while the years played */
  const [hasMoves, setHasMoves] = useState(false);

  const share = useCallback(async () => {
    const address = new URL(window.location.href);
    // Without one, the address keeps the replay it came with
    address.hash = recorder.hash() ?? address.hash;
    setHasMoves(address.hash !== '');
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
  return { share, isCopied, hasMoves, dismiss };
}
