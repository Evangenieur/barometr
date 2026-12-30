import type { ReactNode } from 'react';
import type { WeatherBand } from '@/lib/scoring';

const SUN = '#F7C948';
const CLOUD = '#D5E0EB';
const STORM_CLOUD = '#8EA2B7';
const RAIN = '#6FB1F7';

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

function Sun({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={SUN} />
      {RAYS.map((a) => (
        <line
          key={a}
          x1={cx} y1={cy - r - 1.8} x2={cx} y2={cy - r - 3.6}
          stroke={SUN} strokeWidth="1.7" strokeLinecap="round"
          transform={`rotate(${a} ${cx} ${cy})`}
        />
      ))}
    </>
  );
}

/** Cloud drawn in a 16 × 10 box whose top-left corner is (x, y) */
function Cloud({ x, y, scale = 1, fill = CLOUD }: { x: number; y: number; scale?: number; fill?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill={fill}
      d="M4 10a4 4 0 0 1-.5-7.97A5 5 0 0 1 12.7 3.1 3.5 3.5 0 0 1 12.5 10z"
    />
  );
}

const GLYPHS: Record<WeatherBand, ReactNode> = {
  excellent: <Sun cx={12} cy={12} r={4.8} />,
  good: (
    <>
      <Sun cx={10} cy={10} r={4.3} />
      <Cloud x={9} y={12.5} scale={0.85} />
    </>
  ),
  fair: (
    <>
      <Sun cx={16.5} cy={8} r={3.2} />
      <Cloud x={1.5} y={7.5} scale={1.2} />
    </>
  ),
  poor: (
    <>
      <Cloud x={2.5} y={3} scale={1.2} />
      {[7.5, 12, 16.5].map((x) => (
        <line key={x} x1={x} y1={17.5} x2={x - 1.2} y2={21} stroke={RAIN} strokeWidth="1.8" strokeLinecap="round" />
      ))}
    </>
  ),
  critical: (
    <>
      <Cloud x={2.5} y={2.5} scale={1.2} fill={STORM_CLOUD} />
      <path d="M13 12.5 8.8 18h3.1l-1.4 4.6L15.6 16h-3.2z" fill={SUN} stroke="#121B25" strokeWidth="1" strokeLinejoin="round" paintOrder="stroke" />
    </>
  ),
  nodata: <line x1="8" y1="12" x2="16" y2="12" stroke="#8397AC" strokeWidth="1.8" strokeLinecap="round" />,
};

interface WeatherIconProps {
  band: WeatherBand;
  size?: number;
  /** Accessible name; omit when a visible label sits next to the icon */
  label?: string;
  className?: string;
}

/** Weather glyph of a band. Drawn here rather than an emoji, so it looks the same on every system. */
export function WeatherIcon({ band, size = 20, label, className }: WeatherIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      style={{ flexShrink: 0 }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {GLYPHS[band]}
    </svg>
  );
}
