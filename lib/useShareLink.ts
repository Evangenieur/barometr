'use client';

import { useCallback, useState } from 'react';

/** Shares the address of the current view: the phone's own share sheet, a copied link elsewhere */
export function useShareLink() {
  const [isCopied, setIsCopied] = useState(false);

  const share = useCallback(async () => {
    const url = window.location.href;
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
  return { share, isCopied, dismiss };
}
