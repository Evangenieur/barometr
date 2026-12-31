/** A hint said a few times at most, whatever the number of visits */
export function hintsOf(key: string, max: number) {
  let given = 0;
  const count = (add: number): number => {
    try {
      given = Math.max(given, Number(localStorage.getItem(key)) || 0) + add;
      if (add > 0) localStorage.setItem(key, String(given));
    } catch { /* storage blocked: counted for this visit */ }
    return given;
  };
  return {
    /** true: it can be said once more, and now has been */
    take: (): boolean => count(0) < max && count(1) > 0,
    /** The visitor knows */
    end: (): void => { if (count(0) < max) count(max); },
  };
}
