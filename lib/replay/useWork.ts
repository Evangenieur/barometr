import { useEffect } from 'react';
import { isOwnWork, isUnmarked, noteArrival, parkWork, refreshAddress, setWork } from '@/lib/address';
import { isLinkReplay } from '@/lib/replay/address';
import { recorder } from '@/lib/replay/recorder';

/** Safari refuses more than a hundred changes of address in thirty seconds, and the map writes its place there too */
const WRITE_MS = 800;

/** Keeps in the address what the visitor recorded, for the page to find it again when it is loaded again */
export function useWork(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let written: string | null = null;
    const write = () => {
      clearTimeout(timer);
      timer = undefined;
      // The recording of a link stays that of the link while it is only watched
      if (isLinkReplay() || recorder.isRaw()) return;
      const recording = (recorder.isShareable() && recorder.hash()) || '';
      const aside = recorder.aside();
      const work = recording || aside ? { recording, aside, ...(recorder.isLocked() && { isLocked: true }) } : null;
      const text = JSON.stringify(work);
      if (text === written || (!work && !isOwnWork())) return;
      written = text;
      setWork(work);
      refreshAddress();
    };
    const writeSoon = () => { timer ??= setTimeout(write, WRITE_MS); };
    // An entry of the history comes back with what was recorded at the time: the work goes on from where it is
    let late: ReturnType<typeof setTimeout> | undefined;
    const onPop = () => {
      noteArrival();
      if (window.history.state === null) return;
      setTimeout(refreshAddress);
      // Next writes the entry anew a little later, without what it did not put there
      clearTimeout(late);
      late = setTimeout(refreshAddress, WRITE_MS);
    };
    // The phone may close the page without another word
    const onHide = () => {
      if (document.hidden && timer) write();
      if (isUnmarked()) refreshAddress();
    };
    const unsubscribe = recorder.subscribe(writeSoon);
    window.addEventListener('popstate', onPop, true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    writeSoon();
    return () => {
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener('popstate', onPop, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      clearTimeout(late);
      parkWork();
    };
  }, []);
}
