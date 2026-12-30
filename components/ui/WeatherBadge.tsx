import { getWeatherBand, WEATHER_CONFIG } from '@/lib/scoring';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { t } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';
import { cn } from '@/lib/utils/cn';

interface WeatherBadgeProps {
  score: number;
  size?: 'sm' | 'md';
  locale: Locale;
  className?: string;
}

/** Weather glyph and band name of a score */
export function WeatherBadge({ score, size = 'sm', locale, className }: WeatherBadgeProps) {
  const band = getWeatherBand(score);
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-text-primary', size === 'sm' ? 'text-xs' : 'text-sm font-medium', className)}>
      <WeatherIcon band={band} size={size === 'sm' ? 18 : 22} />
      {t(WEATHER_CONFIG[band].label, locale)}
    </span>
  );
}
