import { getScoreColor } from '@/lib/scoring';
import { cn } from '@/lib/utils/cn';

interface ScoreBarProps {
  score: number;
  className?: string;
}

/** Thin 0–100 bar in the colour of the score's band */
export function ScoreBar({ score, className }: ScoreBarProps) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <span className={cn('block h-[5px] rounded-sm bg-border-default overflow-hidden', className)} aria-hidden="true">
      <span
        className="block h-full rounded-sm transition-[width] duration-300 ease-out"
        style={{ width: `${pct}%`, backgroundColor: getScoreColor(score) }}
      />
    </span>
  );
}
