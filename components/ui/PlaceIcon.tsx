import { useRef, useState } from 'react';
import { ui } from '@/lib/utils/i18n';
import { cn } from '@/lib/utils/cn';
import type { ReactNode } from 'react';
import type { Place } from '@/lib/standing';
import type { Locale } from '@/lib/domains/types';

const CUPS = {
  1: { color: '#FFD666', key: 'firstPlace'  },
  2: { color: '#CBD5E1', key: 'secondPlace' },
  3: { color: '#D98E5A', key: 'thirdPlace'  },
} as const;
const LAST_COLOR = '#F0757D';

const CUP = (
  <g strokeWidth="1.8">
    <path fillOpacity=".35" d="M6 2.5h12v7a6 6 0 0 1-12 0z" />
    <path fill="none" d="M6 4.500H2.800V7a3.500 3.500 0 0 0 3.500 3.500M18 4.500h3.200V7a3.500 3.500 0 0 1-3.500 3.500M12 15.500v4" />
    <path d="M7.500 20h9v1.500h-9z" />
  </g>
);

/** Cap with a donkey's ears */
const DONKEY_CAP = (
  <>
    <path strokeWidth="1.2" d="M8 8.500C4.500 7.700 2 4.900 1.600.900c4 .3 7 2.400 8.200 5.600zM16 8.500c3.500-.8 6-3.600 6.400-7.600-4 .3-7 2.400-8.200 5.600z" />
    <path d="M5.500 12.500C5.500 8.500 8 6 12 6s6.500 2.500 6.500 6.500z" />
  </>
);
const DONKEY = <g transform="translate(0 7)">{DONKEY_CAP}<path d="M4.500 12.500h15v2.600h-15z" /></g>;
const DUNCE_CAP = (
  <>
    <path fillOpacity=".3" d="M12 1.800 18.200 19H5.800z" />
    <path fill="none" d="M3 19c3 2.700 15 2.700 18 0M10.300 10.500V16h1.200a2.750 2.750 0 0 0 0-5.500z" />
  </>
);
const ROOSTER = (
  <>
    <path fillOpacity=".3" d="M8 8.500C8 6 9.200 4.800 11 4.800s3 1.300 3.200 3.400c.3 2.400 1.500 3.300 3 2.700 1.300-.5 1.700-2 1.200-4.100 2.700 1.300 3.800 4 3 7-1 3.600-4 5.400-7.400 5.400-4 0-6.600-2.300-6.800-6z" />
    <path d="M8 8 4.800 9.300 8 10.600zM8.800 4.700l-.5-2.100 1.700.8 1-1.800 1 1.800 1.700-.8-.5 2.300zM8 11.500c-1.500.6-1.700 2.700-.4 3.300z" />
    <path fill="none" d="M12.500 19.500V22h-2M16 19.500V22h-2" />
  </>
);
const KEY = (
  <g strokeWidth="2.2">
    <circle cx="7.5" cy="15.5" r="5" fillOpacity=".3" />
    <path fill="none" d="m11.200 11.800 9.300-9.300M15.500 7.500l3.200 3.200 3-3-3.200-3.200" />
  </g>
);
const SNAIL = (
  <>
    <circle cx="9.5" cy="11.5" r="6.7" fillOpacity=".3" />
    <path fill="none" d="M12.600 12a2.700 2.700 0 1 1-2.700-2.900M2.500 20.500h13.700c2.700 0 4.300-1.700 4.300-4.300V9.500l1.800-4M20.500 9.500l-2.300-4" />
  </>
);

const BUCKET = (
  <>
    <path fillOpacity=".3" d="M4.500 10.500h15l-2 11h-11z" />
    <path fill="none" d="M3.800 10.500h16.400M5 10.500C5 5 8 2.500 12 2.500s7 2.500 7 8M5.600 15h12.800" />
  </>
);

/** The last of the class, as each language pictures it */
const LAST: Record<Locale, ReactNode> = {
  fr: DONKEY,
  es: DONKEY,
  pt: DONKEY,
  ar: DONKEY,
  en: DUNCE_CAP,
  // 'Murga', the punished pupil who squats like a rooster
  hi: ROOSTER,
  ur: ROOSTER,
  bn: ROOSTER,
  // 'Juru kunci', the keeper of the keys: the last of a league table
  id: KEY,
  // The 'snail award' given to the slowest administrations
  zh: SNAIL,
  // The pupil sent to stand in the corridor, a bucket of water in each hand
  ja: BUCKET,
};

const STROKES = { fill: 'currentColor', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

const lookOf = (place: Place) => (place === 'last' ? { color: LAST_COLOR, key: 'lastPlace' as const } : CUPS[place]);

/** The drawing alone, in its colour: an image or a video draws it too */
export function PlaceMark({ place, size, locale }: { place: Place; size: number; locale: Locale }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} style={{ color: lookOf(place).color }} {...STROKES}>{place === 'last' ? LAST[locale] : CUP}</svg>;
}

interface PlaceIconProps {
  place: Place | null;
  size: number;
  /** The mark of the last one too, there rather than on its figure */
  withLast?: boolean;
  className?: string;
  locale: Locale;
}

/** Cup of the first three. Always there, so that it can fade in and out without moving anything. */
export function PlaceIcon({ place, size, withLast = false, className, locale }: PlaceIconProps) {
  const isShown = isCup(place) || (withLast && place === 'last');
  // It keeps its metal while it fades
  const last = useRef<Place>(1);
  if (isShown) last.current = place!;
  const drawn = last.current;
  const { key } = lookOf(drawn);
  return (
    <span className={cn('relative inline-block flex-shrink-0', className)} style={{ width: size, height: size }}>
      <span
        // Another place: it comes in again
        key={withLast ? String(drawn) : 'cup'}
        className={cn('absolute inset-0 transition duration-300 motion-reduce:transition-none', isShown ? 'place-in' : 'opacity-0 scale-50')}
        {...(isShown ? { role: 'img', 'aria-label': ui(key, locale), title: ui(key, locale) } : { 'aria-hidden': true })}
      >
        <PlaceMark place={drawn} size={size} locale={locale} />
      </span>
    </span>
  );
}

export const isCup = (place: Place | null): place is 1 | 2 | 3 => place !== null && place !== 'last';

const SPARKS = 'M7 3 2.5 1M6 8H1M7 13l-4.5 2';

/** On the figure of the last one: its mark drops there and stays as long as the place does. A tap makes it drop again. */
export function LastMark({ place, locale, children }: { place: Place | null; locale: Locale; children: ReactNode }) {
  const [taps, setTaps] = useState(0);
  const isLast = place === 'last';
  // Once drawn, it stays to fade out
  const isDrawn = useRef(false);
  if (isLast) isDrawn.current = true;
  return (
    <span className="relative inline-block" title={isLast ? ui('lastPlace', locale) : undefined} onPointerUp={() => setTaps((n) => n + 1)}>
      {children}
      {isLast && <span className="sr-only"> {ui('lastPlace', locale)} </span>}
      {isDrawn.current && (
        <span key={taps} className={cn('last-mark', !isLast && 'last-gone')} style={{ color: LAST_COLOR }} aria-hidden="true">
          <svg viewBox="0 0 24 24" className="last-hat" {...STROKES}>{LAST[locale]}</svg>
          <svg viewBox="0 0 8 16" className="last-spark end-full" {...STROKES}><path d={SPARKS} pathLength={1} /></svg>
          <svg viewBox="0 0 8 16" className="last-spark start-full -scale-x-100" {...STROKES}><path d={SPARKS} pathLength={1} /></svg>
        </span>
      )}
    </span>
  );
}
