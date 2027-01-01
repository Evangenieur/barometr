/** The curve the dial shows for the countries chosen on a map, and that an image or a video draws too */
import { getCountryRank } from '@/lib/aggregate';
import { COMPARE_COLORS } from '@/lib/compare';
import { curveOf, curvesOf } from '@/lib/curve';
import { pastShareOfMix } from '@/lib/history';
import { mixesGlobal } from '@/lib/mix';
import { mapColor } from '@/lib/scoring';
import { rankScore } from '@/lib/standing';
import type { Curve } from '@/lib/curve';
import type { HistoryFrame } from '@/lib/history';

interface DialCurveOptions {
  domainId: string | null;
  indicatorId: string | null;
  /** The country of the panel, and those side by side: none, or this one among them */
  code: string;
  compared: string[];
  /** The map has the colours of the ranks */
  isRankMap: boolean;
  isNeutral: boolean;
}

export function dialCurve(frames: HistoryFrame[], { domainId, indicatorId, code, compared, isRankMap, isNeutral }: DialCurveOptions): Curve | null {
  const isIndicator = indicatorId !== null;
  const isLatestApart = !isIndicator && (domainId === null || mixesGlobal(domainId) || pastShareOfMix(domainId) !== null);
  // Side by side, the colour says which country; that of its figure is on the map
  if (compared.length > 0) return curvesOf(frames, compared, code, (one) => COMPARE_COLORS[compared.indexOf(one)]!, { isIndicator, isLatestApart });
  return curveOf(frames, code, {
    isIndicator,
    isLatestApart,
    // As on the map: that of its rank once one is circled
    colorOf: (frame) => {
      const past = frame === frames[frames.length - 1] ? undefined : frame;
      const rank = isRankMap ? rankScore(getCountryRank(code, domainId, indicatorId, past)) : null;
      return mapColor(rank ?? frame.scores[code] ?? -1, isNeutral);
    },
  });
}
