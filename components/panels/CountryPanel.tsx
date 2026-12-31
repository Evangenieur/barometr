'use client';

import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Flag } from '@/components/ui/Flag';
import { Markable, MarksContext } from '@/components/ui/Markable';
import { isCup, LastMark, PlaceIcon } from '@/components/ui/PlaceIcon';
import { RankText } from '@/components/ui/RankText';
import { Rolling, RollingRank, wholeNumber, wholeYear } from '@/components/ui/Rolling';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { ScoreDial } from '@/components/ui/ScoreDial';
import { TrendBadge } from '@/components/ui/TrendBadge';
import { ComparedCountries } from '@/components/panels/ComparedCountries';
import { OutlookSection } from '@/components/panels/OutlookSection';
import { PanelSize } from '@/components/panels/PanelSize';
import { OrientationContext, middleGap } from '@/lib/orientation';
import { PanelHeader } from '@/components/panels/PanelHeader';
import { DOMAIN_GROUPS, getDomain, getDomainsByGroup, getGroupLabel } from '@/lib/domains/registry';
import { AGGREGATE_DATA, computeGlobalStats, getCountryRank, isWholeSeries } from '@/lib/aggregate';
import { getOutlook, getOutlookRow, getOutlookYear, outlookDomainId, OUTLOOK_YEARS } from '@/lib/outlook';
import { GLOBAL_PAST, loadArchive } from '@/lib/history';
import { useNavigation } from '@/lib/context/NavigationContext';
import { domainMark, indicatorMark, isRowMark, markOfView, marksOfCountry } from '@/lib/marks';
import { SCROLLER, usePanelScroll } from '@/lib/panelScroll';
import { markMember, mixId } from '@/lib/mix';
import { hintsOf } from '@/lib/hints';
import { MotionContext } from '@/lib/motion';
import { isTied, placeOf, rankColor } from '@/lib/standing';
import { getScoreColor, mapColor } from '@/lib/scoring';
import { localeInfo } from '@/lib/i18n/locales';
import { t, ui } from '@/lib/utils/i18n';
import { formatChange, formatHeadline, formatPeriod, formatTurning, formatValue, hasRaisedOrdinals, ordinalSuffix } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import type { SyntheticEvent } from 'react';
import type { PanelScroll } from '@/lib/panelScroll';
import type { Archive, HistoryFrame } from '@/lib/history';
import type { Place, Position } from '@/lib/standing';
import type { Locale } from '@/lib/domains/types';

const compareHints = hintsOf('barometr.compareHint', 3);

type DisplayMode = 'rank' | 'value';
const DISPLAY_MODES: DisplayMode[] = ['rank', 'value'];
const DISPLAY_KEY = 'barometr.display';

interface RankProps {
  position: Position | null;
  /** Neither good nor bad: no colour, cup nor mark of the last */
  isNeutral?: boolean;
  locale: Locale;
}

/** Time the sheet of a phone takes to change size, and a little more */
const SHEET_MOVE_MS = 320;

const COLOR_GLIDE = 'transition-colors duration-300 motion-reduce:transition-none';
/** Appears and leaves without moving anything around it */
const FADE = 'transition-[opacity,visibility] duration-300 motion-reduce:transition-none';
const whenShown = (isShown: boolean) => cn(FADE, !isShown && 'opacity-0 invisible');

/** A row's figure, with its cup just before it, in a room kept free for it */
function Placed({ place, locale, children }: { place: Place | null; locale: Locale; children: React.ReactNode }) {
  return (
    <span className="relative inline-block">
      <PlaceIcon place={place} size={17} className="!absolute end-full me-3.5 top-1/2 -translate-y-1/2" locale={locale} />
      {children}
    </span>
  );
}

/** '25e/170', in the colour of its place. null: the last one stays, for the time it takes to fade. */
function Rank({ position, isNeutral = false, locale }: RankProps) {
  return (
    <span dir="ltr">
      <span className={cn('font-semibold text-text-primary', COLOR_GLIDE)} style={{ color: isNeutral ? undefined : rankColor(position) }}>
        <LastMark place={isNeutral ? null : placeOf(position)} locale={locale}><RollingRank rank={position?.rank ?? null} bare locale={locale} /></LastMark>
      </span>
      {/* Fixed width: the slashes line up from one row to the next */}
      <span className="inline-block w-[26px] text-start text-2xs font-normal text-text-secondary">
        <span aria-hidden="true">/</span><span className="sr-only"> {ui('of', locale)} </span><Rolling value={position?.total ?? null} format={wholeNumber} />
      </span>
    </span>
  );
}

/** Cup of a line that says a rank, and whether other countries share it. Neither moves anything around it. */
function CupAndTie({ position, isNeutral = false, size, className, locale }: RankProps & { size: number; className: string }) {
  const place = isNeutral ? null : placeOf(position);
  return (
    <span className={cn('relative inline-block', className)}>
      <PlaceIcon place={place} size={size} className="align-top" locale={locale} />
      <span className={cn('absolute top-1/2 -translate-y-[calc(50%+3px)] whitespace-nowrap text-xs text-text-muted', isCup(place) ? 'start-full ps-1.5' : '-start-2', whenShown(isTied(position)))}>{ui('tied', locale)}</span>
    </span>
  );
}

/** Domains of the circled indicators */
const getDomainsWith = (marks: string[]) =>
  DOMAIN_GROUPS.flatMap((group) => getDomainsByGroup().get(group.id) ?? [])
    .filter(({ definition }) => definition.indicators.some((ind) => marks.includes(indicatorMark(ind.id))))
    .map(({ definition }) => definition.id);

interface CountryPanelProps {
  countryCode: string;
  countryName: string;
  /** The countries side by side, this one included; empty when it is alone */
  compared: string[];
  /** Past year on the map, for what the map shows */
  viewFrame: HistoryFrame | null;
  /** Another one of them becomes the country of the panel */
  onCountryPick: (geoCode: string) => void;
  /** Takes one away */
  onCountryHold: (geoCode: string) => void;
  activeDomainId: string | null;
  activeIndicatorId: string | null;
  /** Year on the map's dial; null: this view has none */
  year: number | null;
  /** First and latest years of the dial. The same array from one year to the next. */
  years: readonly [number | null, number | null];
  /** The dial stands on the latest year: every figure is then the latest published */
  isLatest: boolean;
  /** Global scores of a past year, when the map shows them */
  pastGlobal: HistoryFrame | null;
  /** What the global score of that year rests on */
  globalNote: string | null;
  /** The map is drawn: the circles of a shared link can be drawn too */
  isMapReady: boolean;
  /** A replay leads: the figures it circles come into view */
  isReplaying: boolean;
  scroll: PanelScroll;
  onClose: () => void;
  /** Shows a figure on the map; null, null: the global score */
  onFigureSelect: (domainId: string | null, indicatorId: string | null) => void;
  onDomainSelect: (domainId: string) => void;
  locale: Locale;
}

export const CountryPanel = memo(function CountryPanel({
  countryCode,
  countryName,
  compared,
  viewFrame,
  onCountryPick,
  onCountryHold,
  activeDomainId,
  activeIndicatorId,
  year,
  years,
  isLatest,
  pastGlobal,
  globalNote,
  isMapReady,
  isReplaying,
  scroll,
  onClose,
  onFigureSelect,
  onDomainSelect,
  locale,
}: CountryPanelProps) {
  const aggregate = AGGREGATE_DATA.find((a) => a.geoCode === countryCode);
  const position = getCountryRank(countryCode);

  // Nothing on the screen says it: a line does, the first times
  const [isHinted, setHinted] = useState(false);
  const isAlone = compared.length === 0;
  useEffect(() => {
    if (!isAlone) compareHints.end();
    else if (!isReplaying && compareHints.take()) setHinted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAlone]);

  // Past years need every series: fetched once, when a country is open next to a dial
  const [archive, setArchive] = useState<Archive | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const hasDial = year !== null;
  useEffect(() => {
    if (!hasDial) return;
    let stale = false;
    setFailed(false);
    loadArchive().then((a) => { if (!stale) setArchive(a); }, () => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [hasDial, attempt]);
  const pastYear = isLatest ? null : year;
  const { playing } = useContext(MotionContext);

  // The years to come, worked out before the dial gets there
  const [firstYear, latestYear] = years;
  useEffect(() => {
    if (!archive || firstYear === null || latestYear === null) return;
    return archive.prepare(Array.from({ length: latestYear - firstYear + 1 }, (_, i) => firstYear + i));
  }, [archive, firstYear, latestYear]);
  // undefined: the latest score; null: none that year
  const globalFrame = activeDomainId === null ? pastGlobal ?? undefined : pastYear === null ? undefined : archive?.global(pastYear) ?? null;
  const shownGlobal = (globalFrame === undefined ? aggregate?.globalScore : globalFrame?.scores[countryCode]) ?? -1;
  const globalPosition = globalFrame === undefined ? position : globalFrame && getCountryRank(countryCode, null, null, globalFrame);

  // A rank speaks to more people than a raw figure; the choice is kept for the next visits
  // unless the link circles some of these figures: they show as they did when they were circled.
  const { nav: { marks, showsValues }, setMarks, setShowsValues } = useNavigation();
  const [linkMarks] = useState(marks);
  const [display, setDisplay] = useState<DisplayMode>(linkMarks.length > 0 && showsValues ? 'value' : 'rank');
  useEffect(() => {
    if (linkMarks.length > 0) return;
    try {
      if (localStorage.getItem(DISPLAY_KEY) === 'value') setDisplay('value');
    } catch { /* storage blocked: keep the default */ }
  }, [linkMarks]);
  const chooseDisplay = (mode: DisplayMode) => {
    setDisplay(mode);
    setShowsValues(mode === 'value');
    try {
      localStorage.setItem(DISPLAY_KEY, mode);
    } catch { /* storage blocked: the choice lasts for this visit */ }
  };

  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(
    () => new Set([
      ...(activeDomainId ? [activeDomainId] : []),
      // A circled indicator must not stay hidden in a closed domain
      ...getDomainsWith(linkMarks),
    ])
  );

  const marking = useMemo(() => ({ marks, isReady: isMapReady }), [marks, isMapReady]);
  const panelSize = useContext(PanelSize);
  const { quarter } = useContext(OrientationContext);
  const quarterRef = useRef(quarter);
  quarterRef.current = quarter;
  const scroller = useRef<HTMLDivElement>(null);
  usePanelScroll(scroller, scroll);
  // The row a replay goes to must not stay hidden in a closed domain
  const { order } = scroll;
  useEffect(() => {
    if (order) setExpandedDomains((open) => new Set([...open, ...getDomainsWith([order.to.split('.')[0]!])]));
  }, [order]);

  // A tap on a figure circles it, or takes its circle off. The last one circled decides the colours of the map.
  const circle = (e: SyntheticEvent) => {
    const figure = (e.target as Element).closest<HTMLElement>('[data-mark]');
    const id = figure?.dataset.mark;
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    const isOn = marks.includes(id);
    const others = marks.filter((m) => m !== id);
    const showsValues = display === 'value';
    const members = marksOfCountry(marks);
    if (marksOfCountry([id]).length === 0) {
      // At the top of the panel, the map has one scale at a time: the rank takes the circles of the score and the value off, and the reverse
      const sameScale = others.filter((m) => marksOfCountry([m]).length > 0 || (m === 'rank') === (id === 'rank'));
      setMarks(isOn ? others : [...sameScale, id], showsValues);
    } else {
      // Figures circled at the top enter the average: their row takes the circle over
      const own = markOfView(activeDomainId, activeIndicatorId);
      if (members.length < marks.length && own !== null && own !== id && !members.includes(own)) {
        members.push(own);
        // Its row can be folded away
        setExpandedDomains((open) => new Set([...open, ...getDomainsWith([own])]));
      }
      const next = isOn ? members.filter((m) => m !== id) : [...members, id];
      // A figure that is neither good nor bad has no score to average: it stays circled beside the others
      const scored = next.filter((m) => !markMember(m)?.indicator?.neutral);
      const averaged = scored.length > 0 ? scored : next.slice(-1);
      const only = averaged.length === 1 ? markMember(averaged[0]!) : null;
      if (averaged.length > 1) onFigureSelect(mixId(averaged), null);
      else onFigureSelect(only?.domain?.id ?? null, only?.indicator?.id ?? null);
      // The global score alone has its own gauge at the top
      setMarks(next.length === 1 && next[0] === 'global' ? ['score'] : next, showsValues);
    }
    // On a phone, the panel can hide the map: it makes room, and brings the row back in view
    if (!panelSize?.showMap?.()) return;
    touched.current = null;
    setTimeout(() => {
      const box = scroller.current;
      if (!box) return;
      const [outer, inner] = [box.getBoundingClientRect(), figure.getBoundingClientRect()];
      box.scrollBy({ top: middleGap(quarter, inner, outer), behavior: 'smooth' });
    }, SHEET_MOVE_MS);
  };

  // A shared link opens on its first circled row, when nothing is circled at the top of the panel
  useEffect(() => {
    if (linkMarks.length === 0 || !linkMarks.every(isRowMark)) return;
    const reveal = () => {
      const box = scroller.current;
      const row = box?.querySelector(linkMarks.map((id) => `[data-mark="${id}"]`).join());
      if (!box || !row) return;
      const [outer, inner] = [box.getBoundingClientRect(), row.getBoundingClientRect()];
      box.scrollTop += middleGap(quarterRef.current, inner, outer);
    };
    reveal();
  }, [linkMarks]);

  // During a replay, each row comes into view as it is circled
  const seenMarks = useRef(marks);
  useEffect(() => {
    const added = marks.filter((id) => isRowMark(id) && !seenMarks.current.includes(id));
    seenMarks.current = marks;
    if (!isReplaying || added.length === 0) return;
    setExpandedDomains((open) => new Set([...open, ...getDomainsWith(added)]));
    // Once the panel has its new shape
    const timer = setTimeout(() => {
      const box = scroller.current;
      const row = box?.querySelector(`[data-mark="${added[added.length - 1]}"]`);
      if (!box || !row) return;
      box.scrollBy({ top: middleGap(quarter, row.getBoundingClientRect(), box.getBoundingClientRect()), behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(timer);
  }, [marks, isReplaying, quarter]);
  useEffect(() => {
    if (isReplaying) setDisplay(showsValues ? 'value' : 'rank');
  }, [isReplaying, showsValues]);

  // The top of the panel changes with the view: the row under the finger stays where it is
  const touched = useRef<{ row: Element; box: DOMRect } | null>(null);
  const hold = (e: SyntheticEvent) => {
    const row = (e.target as Element).closest('[data-row]');
    touched.current = row && { row, box: row.getBoundingClientRect() };
    // The figures of the new view can take a moment
    const held = touched.current;
    setTimeout(() => { if (touched.current === held) touched.current = null; }, 300);
  };
  useLayoutEffect(() => {
    const [box, held] = [scroller.current, touched.current];
    if (box && held?.row.isConnected) box.scrollTop += middleGap(quarter, held.row.getBoundingClientRect(), held.box);
  });

  const toggleDomain = (domainId: string) => {
    setExpandedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domainId)) next.delete(domainId);
      else next.add(domainId);
      return next;
    });
  };

  const header = (
    <PanelHeader
      title={countryName}
      context={!hasDial ? undefined
        : pastYear !== null || playing ? <Rolling value={year} format={wholeYear} className="tabular-nums" />
        : ui('latestFigures', locale)}
      icon={<Flag code={countryCode} className="w-[30px] h-[21px] rounded-[3px]" />}
      action={<FavoriteButton geoCode={countryCode} geoName={countryName} locale={locale} size={18} className="w-[28px] h-[28px] rounded-md hover:bg-elevated" />}
      onClose={onClose}
      locale={locale}
    />
  );

  if (!aggregate) {
    return (
      <aside className="flex flex-col flex-1 overflow-hidden" aria-label={countryName}>
        {header}
        <div className="flex-1 flex items-center justify-center text-text-muted text-sm">
          {ui('noDataAvailable', locale)}
        </div>
      </aside>
    );
  }

  const dataYears = Object.values(aggregate.rawYears);
  const domainsByGroup = getDomainsByGroup();

  /** Figures of the year on the dial: undefined for the latest ones, null when there are none */
  const pastDomain = (id: string) => (pastYear === null ? undefined : archive?.domain(id, pastYear) ?? null);
  const pastIndicator = (id: string) => (pastYear === null ? undefined : archive?.indicator(id, pastYear) ?? null);
  /** With a dial, a year without a figure leaves its place empty: nothing moves when the years play */
  const keepsPlace = hasDial;
  const missing = archive ? ui('noFigureIn', locale, { year: pastYear ?? '' }) : ui(failed ? 'historyError' : 'loading', locale);

  // The panel opens on what the map shows, for the year it shows; the global score comes after it
  const activeView = (() => {
    const definition = activeDomainId ? getDomain(activeDomainId)?.definition : undefined;
    if (!definition) return null;
    const indicator = definition.indicators.find((i) => i.id === activeIndicatorId);
    const past = indicator ? pastIndicator(indicator.id) : pastDomain(definition.id);
    const score = (past === undefined
      ? (indicator ? aggregate.indicatorScores[indicator.id] : aggregate.domainScores[definition.id])
      : past?.scores[countryCode]) ?? -1;
    const value = !indicator ? undefined : past === undefined ? aggregate.rawValues[indicator.id] : past?.rawValues[countryCode];
    const valueYear = !indicator ? undefined : past === undefined ? aggregate.rawYears[indicator.id] : past?.valueYears[countryCode];

    // The figure before: of the raw value for an indicator, of the score for a domain
    const before = ((): { value: number; period: string } | undefined => {
      const outlookYear = getOutlookYear(definition.id);
      if (outlookYear !== null) {
        const i = OUTLOOK_YEARS.findIndex((y) => y.year === outlookYear) - 1;
        const earlier = OUTLOOK_YEARS[i]?.year;
        if (earlier === undefined) return undefined;
        const row = getOutlookRow(indicator?.id ?? null);
        const found = row ? getOutlook(countryCode)?.[row]?.[i] : aggregate.domainScores[outlookDomainId(earlier)];
        return found === undefined || found === null ? undefined : { value: found, period: String(earlier) };
      }
      if (indicator && past === undefined) return aggregate.previous[indicator.id];
      if (indicator) {
        const frame = valueYear === undefined ? null : archive?.indicator(indicator.id, valueYear - 1);
        const found = frame?.rawValues[countryCode];
        return found === undefined ? undefined : { value: found, period: String(frame!.valueYears[countryCode]) };
      }
      const found = year === null ? undefined : archive?.domain(definition.id, year - 1)?.scores[countryCode];
      return found === undefined || found === -1 ? undefined : { value: found, period: String(year! - 1) };
    })();
    const current = indicator ? value : score === -1 ? undefined : score;
    const change = before && current !== undefined ? formatChange(current - before.value, locale) : null;

    const month = indicator && past === undefined ? aggregate.rawMonths[indicator.id] : undefined;
    const period = month ?? (valueYear !== undefined ? String(valueYear) : null);
    const isProvisional = indicator !== undefined && past === undefined && aggregate.provisional.includes(indicator.id);
    return {
      title: t((indicator ?? definition).label, locale),
      score,
      isNeutral: indicator?.neutral === true,
      value: value ?? null,
      isWhole: indicator !== undefined && isWholeSeries(indicator.id),
      unit: indicator ? t(indicator.unitLabel, locale) : null,
      position: past === null ? null : getCountryRank(countryCode, definition.id, indicator?.id ?? null, past),
      valueYear: valueYear ?? null,
      period: period && `${formatPeriod(period, locale)}${isProvisional ? ` · ${ui('provisional', locale)}` : ''}`,
      change: before && current !== undefined
        ? ui(change ? 'changeFrom' : 'unchangedFrom', locale, { change: change ?? '', period: formatPeriod(before.period, locale) })
        : null,
      empty: score !== -1 ? null
        : pastYear !== null ? missing
        : !indicator && definition.indicators.some((i) => aggregate.rawValues[i.id] !== undefined) ? ui('partialData', locale)
        : ui('noDataAvailable', locale),
    };
  })();

  return (
    <MarksContext.Provider value={marking}>
    <aside className="flex flex-col flex-1 overflow-hidden" aria-label={countryName}>
      {header}

      <div
        ref={scroller}
        {...SCROLLER}
        className="relative flex-1 overflow-y-auto"
        onClickCapture={(e) => { hold(e); circle(e); }}
        onKeyDownCapture={(e) => { if (e.key === 'Enter' || e.key === ' ') circle(e); }}
      >
        {compared.length > 0 ? (
          <ComparedCountries codes={compared} main={countryCode} domainId={activeDomainId} indicatorId={activeIndicatorId} frame={viewFrame} onPick={onCountryPick} onHold={onCountryHold} locale={locale} />
        ) : (
        <div className="px-4 pt-4 pb-4 border-b border-border-subtle">
          {activeView ? (
            <div aria-live={hasDial ? undefined : 'polite'}>
              <p className="text-xs font-medium text-text-secondary mb-1.5">{activeView.title}</p>
              <div className="flex items-center justify-between gap-3">
                <div className="relative min-w-0 text-xs text-text-secondary tabular-nums space-y-0.5">
                  {activeView.empty && <p className={cn('text-sm', keepsPlace && 'absolute inset-x-0 top-0')}>{playing ? '–' : activeView.empty}</p>}
                  {activeView.unit !== null && (keepsPlace || activeView.value !== null) && (
                    <p className={cn('pb-0.5', whenShown(activeView.value !== null))}>
                      <Markable id="value">
                      <Rolling
                        value={activeView.value}
                        format={(v, isSettled) => (isSettled ? formatHeadline(v, locale) : formatTurning(v, activeView.value ?? v, activeView.isWhole, locale, true))}
                        className="text-[32px] leading-none font-bold text-text-primary"
                      />{' '}
                      <span className="text-sm">{activeView.unit}</span>
                      </Markable>
                    </p>
                  )}
                  {(keepsPlace || activeView.position) && (
                    <p className={cn('text-sm pt-2 pb-0.5 [--hat-height:84%]', whenShown(activeView.position !== null))}>
                      <Markable id="rank" isTight>
                      <RankText
                        rank={activeView.position?.rank ?? null}
                        total={activeView.position?.total ?? null}
                        place={activeView.isNeutral ? null : placeOf(activeView.position)}
                        rankClassName={cn('font-semibold text-text-primary', COLOR_GLIDE)}
                        rankStyle={{ color: activeView.isNeutral ? undefined : rankColor(activeView.position) }}
                        locale={locale}
                      />
                      </Markable>
                      <CupAndTie position={activeView.position} isNeutral={activeView.isNeutral} size={20} className="ms-4 align-[-4px]" locale={locale} />
                    </p>
                  )}
                  {/* The change from the year before means nothing at this pace: it comes back once the dial stops */}
                  {(keepsPlace || activeView.change) && <p className={cn('min-h-[1.45em]', whenShown(activeView.change !== null && !playing))}>{playing ? null : activeView.change}</p>}
                  {activeView.unit !== null && (keepsPlace || activeView.period) && (
                    <p className={cn('min-h-[1.45em] text-text-muted', whenShown(activeView.period !== null))}>
                      {playing
                        ? <Rolling value={activeView.valueYear} format={(v) => ui('dataYears', locale, { years: wholeYear(v) })} />
                        : activeView.period && ui('dataYears', locale, { years: activeView.period })}
                    </p>
                  )}
                </div>
                {!activeView.isNeutral && (keepsPlace || activeView.score !== -1) && (
                  <div className={cn('flex-shrink-0', whenShown(activeView.score !== -1))}><ScoreDial score={activeView.score} locale={locale} compact mark={<Markable id="score" fills />} /></div>
                )}
              </div>
              {/* For the same year as the view */}
              <button
                data-mark="global"
                className="flex items-baseline justify-between gap-2 w-full mt-3 pt-2.5 border-t border-border-subtle text-start text-xs text-text-muted hover:text-text-secondary tabular-nums transition-colors"
              >
                <span className="min-w-0 truncate">
                  {ui('globalScore', locale)}
                  {(pastYear !== null || playing) && <> · <Rolling value={year} format={wholeYear} /></>}
                </span>
                <span className="relative flex-shrink-0">
                  {shownGlobal === -1 && <span className="absolute end-0">–</span>}
                  <Markable id="global" isTight className={whenShown(shownGlobal !== -1)}>
                    <span dir="ltr"><span className="font-semibold text-text-secondary"><Rolling value={shownGlobal === -1 ? null : shownGlobal} format={wholeNumber} /></span>/100</span>
                    {(keepsPlace || globalPosition) && (
                      <> · {hasRaisedOrdinals(locale)
                        ? <><RollingRank rank={globalPosition?.rank ?? null} locale={locale} /> {ui('of', locale)} <Rolling value={globalPosition?.total ?? null} format={wholeNumber} /></>
                        : <>{ui('rank', locale)} <span dir="ltr"><RollingRank rank={globalPosition?.rank ?? null} bare locale={locale} />/<Rolling value={globalPosition?.total ?? null} format={wholeNumber} /></span></>}</>
                    )}
                  </Markable>
                </span>
              </button>
              {/* Past scores rest on fewer domains than today's */}
              {(hasDial || isTied(globalPosition)) && (
                <p className="mt-0.5 flex justify-between gap-3 text-2xs text-text-muted">
                  <span>{hasDial && (pastYear !== null
                    ? ui('globalPast', locale, { n: GLOBAL_PAST.domains, year: GLOBAL_PAST.from })
                    : ui('globalNow', locale, { n: GLOBAL_PAST.allDomains }))}</span>
                  <span className={cn('flex-shrink-0', whenShown(isTied(globalPosition)))}>{ui('tied', locale)}</span>
                </p>
              )}
            </div>
          ) : (
            <>
              <ScoreDial
                score={shownGlobal}
                locale={locale}
                mark={shownGlobal === -1 ? null : <Markable id="score" fills />}
                reference={{ score: computeGlobalStats(pastGlobal ?? undefined).worldAvgScore, label: ui('worldAvg', locale) }}
              />
              {(keepsPlace || globalPosition) && (
                <p className={cn('text-center text-xs text-text-muted mt-1 tabular-nums', whenShown(globalPosition !== null))}>
                  <span className="relative">
                    <Markable id="rank" isTight>
                    <RankText
                      rank={globalPosition?.rank ?? null}
                      total={globalPosition?.total ?? null}
                      place={placeOf(globalPosition)}
                      label="rankOfRanked"
                      rankClassName={cn('font-semibold', COLOR_GLIDE)}
                      rankStyle={{ color: rankColor(globalPosition) }}
                      locale={locale}
                    />
                      </Markable>
                    <span className="absolute top-0 start-full ps-4 h-full flex items-center"><CupAndTie position={globalPosition} size={18} className="h-[18px]" locale={locale} /></span>
                  </span>
                </p>
              )}
              {globalNote && <p className="text-center text-2xs text-text-muted mt-1">{globalNote}</p>}
            </>
          )}
          {isHinted && <p className="mt-2.5 text-2xs text-text-muted text-center">{ui('holdToCompare', locale)}</p>}
        </div>
        )}

        <OutlookSection aggregate={aggregate} activeYear={getOutlookYear(activeDomainId)} onDomainSelect={onDomainSelect} locale={locale} />

        <div className="flex items-center justify-between gap-2 px-4 pt-3 text-xs text-text-muted">
          <span id="display-mode">{ui('showAs', locale)}</span>
          <div role="group" aria-labelledby="display-mode" className="flex border border-border-subtle rounded-md p-0.5">
            {DISPLAY_MODES.map((mode) => (
              <button
                key={mode}
                onClick={() => chooseDisplay(mode)}
                aria-pressed={display === mode}
                className={cn(
                  'h-[24px] px-2.5 rounded transition-colors duration-100',
                  display === mode ? 'bg-elevated text-text-primary font-medium' : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {ui(mode, locale)}
              </button>
            ))}
          </div>
        </div>

        {/* Without them, every row of a past year is a dash: that must not read as a country without figures */}
        {pastYear !== null && !archive && (
          <p className="flex items-center justify-between gap-2 px-4 pt-3 text-xs text-text-secondary" role="status">
            {ui(failed ? 'historyError' : 'loading', locale)}
            {failed && <button onClick={() => setAttempt((n) => n + 1)} className="min-h-[28px] px-2.5 rounded-md bg-elevated font-medium text-text-primary">{ui('retry', locale)}</button>}
          </p>
        )}

        {DOMAIN_GROUPS.map((group) => {
          const domains = (domainsByGroup.get(group.id) ?? []).filter(
            (mod) => mod.definition.indicators.some((ind) => aggregate.indicatorScores[ind.id] !== undefined)
          );
          if (domains.length === 0) return null;

          return (
            <section key={group.id} className="py-2 border-b border-border-subtle last:border-b-0">
              <h3 className="px-4 py-1 text-xs text-text-muted">{getGroupLabel(group.id, locale)}</h3>
              {domains.map(({ definition }) => {
                const past = pastDomain(definition.id);
                const pastScore = past?.scores[countryCode] ?? -1;
                const domainScore = past === undefined ? aggregate.domainScores[definition.id] : pastScore === -1 ? undefined : pastScore;
                const isActive = activeDomainId === definition.id;
                const isExpanded = expandedDomains.has(definition.id);
                const domainPosition = past !== null ? getCountryRank(countryCode, definition.id, null, past) : null;
                const domainPlace = placeOf(domainPosition);

                return (
                  <div key={definition.id} className={isExpanded ? 'bg-base' : undefined}>
                    <div
                      data-row={domainMark(definition.id)}
                      className={cn(
                        'flex items-center gap-2 h-[34px] pe-3 text-sm transition-colors duration-100 hover:bg-elevated hover:text-text-primary',
                        isActive || isExpanded ? 'text-text-primary' : 'text-text-secondary',
                        isActive && activeIndicatorId === null && 'bg-elevated'
                      )}
                    >
                    <button
                      onClick={() => toggleDomain(definition.id)}
                      className="flex items-center gap-2 flex-1 min-w-0 h-full ps-4 text-start"
                      aria-expanded={isExpanded}
                    >
                      <DomainIcon definition={definition} size={15} className="text-text-muted flex-shrink-0" />
                      <span className={cn('flex-1 min-w-0 truncate', isActive && 'font-medium')}>{t(definition.label, locale)}</span>
                    </button>
                      {aggregate.domainScores[definition.id] === undefined ? (
                        // Too few figures for a score: the ones we have stay readable below
                        <span className="text-2xs text-text-muted flex-shrink-0">{pastYear !== null ? '–' : ui('partialData', locale)}</span>
                      ) : (
                        <button
                          data-mark={domainMark(definition.id)}
                          disabled={domainScore === undefined}
                          aria-pressed={marks.includes(domainMark(definition.id))}
                          aria-label={`${ui('showOnMap', locale)}${localeInfo(locale).colon}${t(definition.label, locale)}`}
                          className="relative flex items-center gap-2 flex-shrink-0 h-full"
                        >
                          <span className={cn('absolute end-0 text-2xs text-text-muted', whenShown(domainScore === undefined))} aria-hidden={domainScore !== undefined}>–</span>
                          {/* A cup says it all: it takes the place of the bar */}
                          <span className={cn('relative flex items-center', display === 'rank' ? 'w-[28px]' : 'w-[48px]')}>
                            <ScoreBar score={domainScore ?? 0} className={cn('w-full', whenShown(domainScore !== undefined && !isCup(domainPlace)))} />
                            {display === 'rank' && (
                              <span className={cn('absolute top-full end-0 pt-[3px] whitespace-nowrap text-[9px] leading-none font-normal text-text-muted', whenShown(isTied(domainPosition)))}>{ui('tied', locale)}</span>
                            )}
                          </span>
                          <span className={cn('text-end font-semibold text-text-primary tabular-nums', display === 'rank' ? 'w-[62px]' : 'w-[24px]', whenShown(domainScore !== undefined))}>
                            <Markable id={domainMark(definition.id)} isRow>
                              <Placed place={domainPlace} locale={locale}>
                                {display === 'rank'
                                  ? <Rank position={domainPosition} locale={locale} />
                                  : <LastMark place={domainPlace} locale={locale}><Rolling value={domainScore ?? null} format={wholeNumber} /></LastMark>}
                              </Placed>
                            </Markable>
                          </span>
                        </button>
                      )}
                      <TrendBadge trend={(pastYear === null && !playing && aggregate.domainTrends[definition.id]) || 'nodata'} locale={locale} />
                    </div>

                    {isExpanded && (
                      <div className="pb-2">
                        {definition.indicators.map((ind) => {
                          if (aggregate.indicatorScores[ind.id] === undefined) return null;
                          const pastInd = pastIndicator(ind.id);
                          const indScore = pastInd === undefined ? aggregate.indicatorScores[ind.id]! : pastInd?.scores[countryCode] ?? -1;
                          const rawValue = pastInd === undefined ? aggregate.rawValues[ind.id] : pastInd?.rawValues[countryCode];
                          const rawYear = pastInd === undefined ? aggregate.rawYears[ind.id] : pastInd?.valueYears[countryCode];
                          const period = (pastInd === undefined ? aggregate.rawMonths[ind.id] : undefined) ?? (rawYear !== undefined ? String(rawYear) : null);
                          const previous = aggregate.previous[ind.id];
                          const isIndActive = activeIndicatorId === ind.id;
                          const indPosition = rawValue !== undefined ? getCountryRank(countryCode, definition.id, ind.id, pastInd ?? undefined) : null;
                          const indPlace = ind.neutral ? null : placeOf(indPosition);
                          const isWhole = isWholeSeries(ind.id);
                          const value = (
                            <Rolling
                              value={rawValue ?? null}
                              format={(v, isSettled) => (isSettled ? formatValue(v, locale) : formatTurning(v, rawValue ?? v, isWhole, locale))}
                            />
                          );
                          const hasFigure = rawValue !== undefined;

                          return (
                            <div
                              key={ind.id}
                              data-row={indicatorMark(ind.id)}
                              className={cn(
                                'flex items-stretch gap-2 pe-3 text-xs transition-colors duration-100 hover:bg-elevated',
                                isIndActive && 'bg-elevated'
                              )}
                            >
                              {/* The whole row takes the tap, as its figure does */}
                              <button
                                data-mark={hasFigure ? indicatorMark(ind.id) : undefined}
                                onClick={() => onFigureSelect(definition.id, ind.id)}
                                className="flex items-start gap-2 flex-1 min-w-0 ps-4 py-1.5 text-start">
                              <span className="relative w-[15px] flex justify-center pt-[5px] flex-shrink-0">
                                <span className="w-[7px] h-[7px] rounded-[2px]" style={{ backgroundColor: ind.neutral ? mapColor(indScore, true) : getScoreColor(indScore) }} aria-hidden="true" />
                              </span>
                              <span className="flex-1 min-w-0 text-text-secondary">
                                {t(ind.label, locale)}
                                {(ind.weight === 0 || definition.inGlobalScore === false) && <span className="text-2xs text-text-muted"> · {ui('notScored', locale)}</span>}
                              </span>
                              </button>
                              <button
                                data-mark={indicatorMark(ind.id)}
                                disabled={!hasFigure}
                                aria-pressed={marks.includes(indicatorMark(ind.id))}
                                className={cn('relative ps-7 py-1.5 text-end flex-shrink-0 tabular-nums', keepsPlace ? 'w-[50%]' : 'max-w-[50%]')}>
                                {!hasFigure && (
                                  <span className={cn('text-2xs text-text-muted', keepsPlace && 'absolute end-0 top-1.5')}>{keepsPlace ? '–' : missing}</span>
                                )}
                                {(keepsPlace || hasFigure) && (
                                  <span className={cn('block', whenShown(hasFigure))} title={hasFigure ? undefined : missing}>
                                    <Markable id={indicatorMark(ind.id)} isRow>
                                    {display === 'rank' ? (
                                      <Placed place={indPlace} locale={locale}><Rank position={indPosition} isNeutral={ind.neutral === true} locale={locale} /></Placed>
                                    ) : (
                                      <>
                                        <Placed place={indPlace} locale={locale}><LastMark place={indPlace} locale={locale}><span className="font-semibold text-text-primary">{value}</span></LastMark></Placed>
                                        {' '}<span className="text-text-secondary">{t(ind.unitLabel, locale)}</span>
                                      </>
                                    )}
                                    </Markable>
                                    <span className="block -ms-7 text-2xs text-text-muted">
                                      {display === 'rank' && isTied(indPosition) && <>{ui('tied', locale)} · </>}
                                      {display === 'rank' && <>{value} {t(ind.unitLabel, locale)} · </>}
                                      {playing
                                        ? <Rolling value={rawYear ?? null} format={wholeYear} />
                                        : period !== null && formatPeriod(period, locale)}
                                      {pastYear === null && !playing && aggregate.provisional.includes(ind.id) && ` · ${ui('provisional', locale)}`}
                                    </span>
                                  </span>
                                )}
                              </button>
                              <span className="py-1.5 w-[14px] flex-shrink-0"><TrendBadge
                                trend={(pastYear === null && !playing && !ind.neutral && aggregate.indicatorTrends[ind.id]) || 'nodata'}
                                locale={locale}
                                since={previous && `${formatValue(previous.value, locale)} (${formatPeriod(previous.period, locale)})`}
                              /></span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}

        {(keepsPlace || pastYear === null) && (
          <p className={cn('px-4 py-3 text-xs text-text-muted', whenShown(pastYear === null))}>
            {ui('dataYears', locale, { years: `${Math.min(...dataYears)}–${Math.max(...dataYears)}` })}
          </p>
        )}
      </div>
    </aside>
    </MarksContext.Provider>
  );
});
