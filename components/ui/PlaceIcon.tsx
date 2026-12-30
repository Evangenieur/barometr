import { ArrowDownToLine, Crown } from 'lucide-react';
import { ui } from '@/lib/utils/i18n';
import { cn } from '@/lib/utils/cn';
import type { Place } from '@/lib/standing';
import type { Locale } from '@/lib/domains/types';

const PLACES = {
  first: { icon: Crown,           color: '#FFD666', key: 'firstPlace' },
  last:  { icon: ArrowDownToLine, color: '#F0757D', key: 'lastPlace'  },
} as const;

interface PlaceIconProps {
  place: Place | null;
  size: number;
  className?: string;
  locale: Locale;
}

/** First or last of a ranking. Always there, so that it can fade in and out without moving anything. */
export function PlaceIcon({ place, size, className, locale }: PlaceIconProps) {
  return (
    <span className={cn('relative inline-block flex-shrink-0', className)} style={{ width: size, height: size }}>
      {(['first', 'last'] as const).map((id) => {
        const { icon: Icon, color, key } = PLACES[id];
        const isShown = place === id;
        return (
          <span
            key={id}
            className={cn('absolute inset-0 transition duration-300 motion-reduce:transition-none', isShown ? 'opacity-100' : 'opacity-0 scale-50')}
            {...(isShown ? { role: 'img', 'aria-label': ui(key, locale), title: ui(key, locale) } : { 'aria-hidden': true })}
          >
            <Icon size={size} strokeWidth={2.25} color={color} {...(id === 'first' ? { fill: color, fillOpacity: 0.3 } : {})} aria-hidden="true" />
          </span>
        );
      })}
    </span>
  );
}
