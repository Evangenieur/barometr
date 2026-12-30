import { ArrowDownRight, ArrowUpRight, ChevronsDown, ChevronsUp } from 'lucide-react';
import { BAND_COLORS } from '@/lib/scoring';
import { ui } from '@/lib/utils/i18n';
import type { Trend, Locale } from '@/lib/domains/types';

interface TrendBadgeProps {
  trend: Trend;
  locale: Locale;
}

const TREND_CONFIG = {
  up2:   { color: BAND_COLORS.good,     icon: ChevronsUp,     key: 'trendUp2'   },
  up1:   { color: BAND_COLORS.good,     icon: ArrowUpRight,   key: 'trendUp1'   },
  down1: { color: BAND_COLORS.poor,     icon: ArrowDownRight, key: 'trendDown1' },
  down2: { color: BAND_COLORS.critical, icon: ChevronsDown,   key: 'trendDown2' },
} as const;

/** One-year trend. Always takes the same width, so that rows stay aligned; stable scores show nothing. */
export function TrendBadge({ trend, locale }: TrendBadgeProps) {
  if (trend === 'flat' || trend === 'nodata') {
    return <span className="w-[14px] flex-shrink-0" aria-hidden="true" />;
  }
  const { color, icon: Icon, key } = TREND_CONFIG[trend];
  const label = `${ui('trendTitle', locale)} : ${ui(key, locale)}`;
  return (
    <span className="w-[14px] flex-shrink-0 inline-flex" style={{ color }} role="img" aria-label={label} title={label}>
      <Icon size={14} strokeWidth={2.25} aria-hidden="true" />
    </span>
  );
}
