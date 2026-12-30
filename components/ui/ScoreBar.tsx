import { useGlide } from '@/lib/motion';
import { getScoreColor } from '@/lib/scoring';
import { cn } from '@/lib/utils/cn';

interface ScoreBarProps {
  score: number;
  className?: string;
}

/** Thin 0–100 bar in the colour of the score's band */
export function ScoreBar({ score, className }: ScoreBarProps) {
  const share = Math.max(0, Math.min(100, score)) / 100;
  const glide = useGlide();
  return (
    <span className={cn('block h-[5px] rounded-sm bg-border-default overflow-hidden', className)} aria-hidden="true">
      <span
        className="block h-full rounded-sm origin-left rtl:origin-right motion-reduce:!transition-none"
        style={{ transform: `scaleX(${share})`, backgroundColor: getScoreColor(score), transition: `transform ${glide}, background-color 300ms` }}
      />
    </span>
  );
}
