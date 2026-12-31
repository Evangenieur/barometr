'use client';

import { useEffect } from 'react';
import { isInstalled } from '@/lib/installed';
import { recorder } from '@/lib/replay/recorder';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
/** Back sooner than this, the visitor finds the app as it was */
const LONG_AWAY_MS = 10 * 60 * 1000;
/** Later than this, a reload would come in the middle of something */
const RETURN_MS = 6000;

/**
 * Keeps an offline copy of the site (assets/service-worker.js) once it is installed.
 * A phone can leave the app open for days: on return, it moves to the version published since.
 */
export function useInstalledApp(): void {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !isInstalled() || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    const registered = workers.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/`, updateViaCache: 'none' }).catch(() => null);

    let leftAt = Infinity;
    let returnedAt = -Infinity;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        leftAt = Date.now();
        returnedAt = -Infinity;
      } else if (Date.now() - leftAt >= LONG_AWAY_MS) {
        returnedAt = Date.now();
        void registered.then((registration) => registration?.update()).catch(() => { /* offline */ });
      }
    };
    const onTouch = () => { returnedAt = -Infinity; };
    // The address holds the view, but not the gestures recorded and not yet shared
    const onNewVersion = () => {
      if (Date.now() - returnedAt < RETURN_MS && recorder.hash() === null) window.location.reload();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onTouch, true);
    workers.addEventListener('controllerchange', onNewVersion);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onTouch, true);
      workers.removeEventListener('controllerchange', onNewVersion);
    };
  }, []);
}
