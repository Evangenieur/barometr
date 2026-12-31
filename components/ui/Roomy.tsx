import type { ReactNode } from 'react';

/** Takes the room of its longest text, whichever shows: what follows never moves when the years play */
export function Roomy({ longest, children }: { longest: ReactNode; children: ReactNode }) {
  return (
    <span className="grid tabular-nums">
      <span className="invisible [grid-area:1/1]" aria-hidden="true">{longest}</span>
      <span className="[grid-area:1/1]">{children}</span>
    </span>
  );
}
