import { memo, useContext, useRef } from 'react';
import { Flag } from '@/components/ui/Flag';
import { Markable } from '@/components/ui/Markable';
import { PlaceIcon } from '@/components/ui/PlaceIcon';
import { Rolling, RollingRank, wholeNumber, wholeYear } from '@/components/ui/Rolling';
import { AGGREGATE_DATA, getCountryRank, isWholeSeries } from '@/lib/aggregate';
import { COMPARE_COLORS } from '@/lib/compare';
import { getDomain } from '@/lib/domains/registry';
import { MotionContext } from '@/lib/motion';
import { useHoldCountry } from '@/lib/hold';
import { useRankGlide } from '@/lib/rankGlide';
import { placesAmong } from '@/lib/standing';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { formatChange, formatHeadline, formatPeriod, formatTurning, formatValue } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { HistoryFrame } from '@/lib/history';
import type { Locale } from '@/lib/domains/types';

interface ComparedCountriesProps {
  codes: string[];
  /** The one whose panel it is: the gaps are counted from it */
  main: string;
  domainId: string | null;
  indicatorId: string | null;
  /** Past year on the map; null: the latest figures */
  frame: HistoryFrame | null;
  onPick: (geoCode: string) => void;
  onHold: (geoCode: string) => void;
  locale: Locale;
}

/** From there on, a decimal says nothing. Below, the gaps must add up with the figures. */
const BIG = 1000;
const show = (value: number, locale: Locale) => (Math.abs(value) < BIG ? formatHeadline : formatValue)(value, locale);

/** Same grid for all the rows: the figures line up. Same height: they slide by whole rows. */
const COMPARED_PX = 38;
const ROW = 'grid grid-cols-[minmax(0,1fr)_64px_56px_54px] items-center gap-x-1.5 w-full h-[38px] ps-4 pe-4 text-start';
const FIGURE = 'text-end tabular-nums whitespace-nowrap';

function figuresOf(code: string, { domainId, indicatorId, frame }: Pick<ComparedCountriesProps, 'domainId' | 'indicatorId' | 'frame'>) {
  const now = frame ? undefined : AGGREGATE_DATA.find(({ geoCode }) => geoCode === code);
  const position = getCountryRank(code, domainId, indicatorId, frame ?? undefined);
  if (indicatorId !== null) {
    const year = frame ? frame.valueYears[code] : now?.rawYears[indicatorId];
    return {
      value: (frame ? frame.rawValues[code] : now?.rawValues[indicatorId]) ?? null,
      period: now?.rawMonths[indicatorId] ?? (year === undefined ? null : String(year)),
      position,
    };
  }
  const score = (frame ? frame.scores[code] : domainId === null ? now?.globalScore : now?.domainScores[domainId]) ?? -1;
  return { value: score === -1 ? null : score, period: null, position };
}

/** The countries side by side on what the map shows, in place of the figures of one alone */
export const ComparedCountries = memo(function ComparedCountries({ codes, main, domainId, indicatorId, frame, onPick, onHold, locale }: ComparedCountriesProps) {
  const { playing } = useContext(MotionContext);
  const definition = domainId ? getDomain(domainId)?.definition : undefined;
  const indicator = definition?.indicators.find(({ id }) => id === indicatorId);
  const title = indicator ? t(indicator.label, locale) : definition ? t(definition.label, locale) : ui('globalScore', locale);
  const unit = indicator ? t(indicator.unitLabel, locale) : '/100';
  const isWhole = !indicator || isWholeSeries(indicator.id);
  const rows = codes.map((code) => ({ code, name: countryName(code, code, locale), tone: COMPARE_COLORS[codes.indexOf(code)], ...figuresOf(code, { domainId, indicatorId, frame }) }));
  // A ranking of their own, by their rank in the world; without a figure, below. Equal, in the order they were chosen.
  const places = placesAmong(rows.map(({ position }) => position?.rank ?? null));
  const ranked = rows.map((row, i) => ({ ...row, place: places[i]! })).sort((a, b) => (a.position?.rank ?? Infinity) - (b.position?.rank ?? Infinity) || 0);
  const list = useRef<HTMLDivElement>(null);
  useRankGlide(list, COMPARED_PX);
  useHoldCountry(list, onHold);
  const own = rows.find(({ code }) => code === main)!;

  return (
    <div className="pt-3 pb-2.5 border-b border-border-subtle">
      <p className="px-4 text-xs font-medium text-text-secondary">
        {title}
        {/* Some names say it already */}
        {!title.includes(unit) && <span className="font-normal text-text-muted"> · {indicator ? unit : <bdi dir="ltr">{unit}</bdi>}</span>}
      </p>
      <div className={cn(ROW, '!h-[20px] text-2xs text-text-muted')} aria-hidden="true">
        <span /><span /><span className={FIGURE}>{ui('gap', locale)}</span><span className={FIGURE}>{ui('rank', locale)}</span>
      </div>
      <div ref={list}>
        {ranked.map(({ code, name, tone, value, period, position, place }) => {
          const isMain = code === main;
          const gap = isMain || value === null || own.value === null ? null : value - own.value;
          const figure = (
            <Rolling
              value={value}
              format={(v, isSettled) => (isSettled ? show(v, locale) : formatTurning(v, value ?? v, isWhole, locale, Math.abs(value ?? v) < BIG))}
              className="text-md font-bold text-text-primary"
            />
          );
          const rank = <><span className="font-semibold text-text-primary"><RollingRank rank={position?.rank ?? null} bare locale={locale} /></span><span className="text-2xs">/<Rolling value={position?.total ?? null} format={wholeNumber} /></span></>;
          const cells = (
            <>
              <span className="absolute start-0 inset-y-[6px] w-[4px] rounded-e-full" style={{ backgroundColor: tone }} aria-hidden="true" />
              <span className="min-w-0 flex items-center gap-2">
                {/* As on a podium. Neither good nor bad: in order, no cups. */}
                {indicator?.neutral !== true && <PlaceIcon place={place} size={17} withLast locale={locale} />}
                <Flag code={code} />
                <span className="min-w-0">
                  <span className={cn('block truncate text-sm leading-tight', isMain ? 'font-semibold text-text-primary' : 'text-text-secondary')}>{name}</span>
                  {/* They do not all publish for the same year */}
                  {indicator && <span className="block min-h-[1.3em] text-2xs leading-tight text-text-muted tabular-nums">{playing ? <Rolling value={period === null ? null : Number.parseInt(period, 10)} format={wholeYear} /> : period && formatPeriod(period, locale)}</span>}
                </span>
              </span>
              <span className={cn(FIGURE, 'relative')}>
                {value === null && <span className="absolute end-0 text-text-muted">–</span>}
                <span dir="ltr" className={cn(value === null && 'invisible')}>{isMain ? <Markable id={indicator ? 'value' : 'score'} isTight>{figure}</Markable> : figure}</span>
              </span>
              <span className={cn(FIGURE, 'text-xs text-text-secondary', gap === null && 'invisible')}>
                <Rolling value={gap} format={(v, isSettled) => (isSettled || Math.abs(v) < 0.005 ? formatChange(v, locale) ?? '=' : `${v > 0 ? '+' : '−'}${formatTurning(Math.abs(v), value ?? v, isWhole, locale, true)}`)} />
              </span>
              <span dir="ltr" className={cn(FIGURE, 'text-xs text-text-secondary', position === null && 'invisible')}>
                {isMain ? <Markable id="rank" isTight>{rank}</Markable> : rank}
              </span>
            </>
          );
          return isMain
            ? <div key={code} data-country={code} className={cn(ROW, 'relative z-[1] bg-elevated')}>{cells}</div>
            : <button key={code} data-country={code} onClick={() => onPick(code)} className={cn(ROW, 'relative bg-surface hover:bg-elevated transition-colors')}>{cells}</button>;
        })}
      </div>
      <p className={cn('px-4 pt-1.5 text-2xs text-text-muted', playing && 'invisible')}>{ui('compareHelp', locale)}</p>
    </div>
  );
});
