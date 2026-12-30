'use client';

import { Star } from 'lucide-react';
import { toggleFavorite, useFavorites } from '@/lib/favorites';
import { localeInfo } from '@/lib/i18n/locales';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

interface FavoriteButtonProps {
  geoCode: string;
  geoName: string;
  locale: Locale;
  size?: number;
  className?: string;
}

/** Star that adds a country to the favourites kept on this device */
export function FavoriteButton({ geoCode, geoName, locale, size = 15, className }: FavoriteButtonProps) {
  const isFavorite = useFavorites().includes(geoCode);
  return (
    <button
      onClick={() => toggleFavorite(geoCode)}
      aria-pressed={isFavorite}
      aria-label={`${ui('favorite', locale)}${localeInfo(locale).colon}${geoName}`}
      title={ui('favorite', locale)}
      className={cn(
        'flex items-center justify-center flex-shrink-0 transition-colors',
        isFavorite ? 'text-score-fair' : 'text-text-muted hover:text-text-primary',
        className
      )}
    >
      <Star size={size} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  );
}
