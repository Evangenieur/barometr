import { BANDS, BAND_COLORS, WEATHER_CONFIG, getWeatherBand } from '@/lib/scoring';
import { useGlide } from '@/lib/motion';
import { Rolling, RollingTspan, wholeNumber } from '@/components/ui/Rolling';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { t } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/domains/types';

interface ScoreDialProps {
  score: number;
  locale: Locale;
  /** Score marked outside the arc for comparison, e.g. the world average */
  reference?: { score: number; label: string };
  /** Small enough to sit beside a figure */
  compact?: boolean;
  /** Laid over the number */
  mark?: ReactNode;
}

const CX = 100;
const CY = 96;
const R = 78;
const STROKE = 11;
/** Where the mark of the reference points, outside the arc */
const TIP = R + STROKE / 2 + 3;
const GAP = 1.1; // degrees kept free on each side of a segment

/** Point on the dial: score 0 at the left end, 100 at the right end */
function point(score: number, radius: number, offsetDeg = 0): [number, number] {
  const a = Math.PI - ((score / 100) * 180 + offsetDeg) * (Math.PI / 180);
  return [CX + radius * Math.cos(a), CY - radius * Math.sin(a)];
}

function arc(from: number, to: number): string {
  const [x1, y1] = point(from, R, from === 0 ? 0 : GAP);
  const [x2, y2] = point(to, R, to === 100 ? 0 : -GAP);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Barometer dial: where a score sits on the five weather bands */
export function ScoreDial({ score, locale, reference, compact = false, mark }: ScoreDialProps) {
  const band = getWeatherBand(score);
  const label = t(WEATHER_CONFIG[band].label, locale);
  const hasScore = score >= 0;
  const glide = useGlide();

  const refAngle = reference ? (reference.score / 100) * 180 - 90 : 0;

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
      <svg
        viewBox="0 0 200 104"
        className={compact ? 'block w-[124px] h-auto' : 'block w-[216px] h-auto'}
        role="img"
        direction="ltr"
        aria-label={`${hasScore ? score : '—'} / 100 — ${label}${reference ? ` · ${reference.label} ${reference.score}` : ''}`}
      >
        {BANDS.map(({ band: b, min, max }) => (
          <path key={b} d={arc(min, max)} stroke={BAND_COLORS[b]} strokeWidth={STROKE} fill="none" />
        ))}

        {reference && (
          <path
            d={`M${CX} ${CY - TIP}l-4 -7h8Z`}
            className="fill-text-secondary motion-reduce:!transition-none"
            style={{ transform: `rotate(${refAngle.toFixed(1)}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: `transform ${glide}` }}
          />
        )}

        {hasScore && (
          // Drawn at zero then turned: a new score that comes during a turn carries on from where the needle is
          <g
            className="motion-reduce:!transition-none"
            style={{ transform: `rotate(${score * 1.8}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: `transform ${glide}` }}
          >
            <line x1={CX - R + STROKE / 2 + 5} y1={CY} x2={CX - R - STROKE / 2 - 3} y2={CY} className="stroke-surface" strokeWidth="8" strokeLinecap="round" />
            <line x1={CX - R + STROKE / 2 + 5} y1={CY} x2={CX - R - STROKE / 2 - 3} y2={CY} className="stroke-text-primary" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}

        <text x={CX} y={CY - 8} textAnchor="middle" className="fill-text-primary" style={{ fontSize: 44, fontWeight: 700, letterSpacing: '-0.03em' }}>
          {hasScore ? <RollingTspan value={score} format={wholeNumber} /> : '—'}
          {hasScore && (
            <tspan className="fill-text-muted" dx="4" style={{ fontSize: 15, fontWeight: 400, letterSpacing: 0 }}>/100</tspan>
          )}
        </text>
      </svg>
      {mark && <div className="absolute left-[25%] right-[25%] top-[50%] bottom-[9%]">{mark}</div>}
      </div>

      <div key={band} className="flex items-center gap-1.5 mt-1 animate-fade-in">
        <WeatherIcon band={band} size={compact ? 16 : 20} />
        <span className={compact ? 'text-xs text-text-primary' : 'text-sm font-medium text-text-primary'}>{label}</span>
      </div>

      {reference && (
        <div className="flex items-center gap-1.5 mt-1 text-xs text-text-muted">
          <svg width="8" height="7" viewBox="0 0 8 7" aria-hidden="true"><path d="M4 7L0 0H8Z" className="fill-text-secondary" /></svg>
          <span>{reference.label} <Rolling value={reference.score} format={wholeNumber} className="tabular-nums" /></span>
        </div>
      )}
    </div>
  );
}
