'use client';

import dynamic from 'next/dynamic';
import { useState, useEffect, useCallback, useDeferredValue, useMemo, useRef } from 'react';
import { useNavigation } from '@/lib/context/NavigationContext';
import { AppHeader, MENU_ID } from '@/components/layout/AppHeader';
import { DomainSidebar } from '@/components/navigation/DomainSidebar';
import { CountryPanel } from '@/components/panels/CountryPanel';
import { MobileSheet, SHEET_SHARE, SIDE_SHEET, sideSheetWidth } from '@/components/panels/MobileSheet';
import { ScrollBox } from '@/components/panels/ScrollBox';
import { PanelSize } from '@/components/panels/PanelSize';
import { PanelHeader } from '@/components/panels/PanelHeader';
import { ShareButton } from '@/components/ui/ShareButton';
import { GlobalStatsPanel } from '@/components/panels/GlobalStatsPanel';
import { MapLibreMap } from '@/components/map/MapLibreMap';
import { MapLegend } from '@/components/map/MapLegend';
import { MapSource } from '@/components/map/MapSource';
import { circlesRank, markOfView } from '@/lib/marks';
import { mixesGlobal } from '@/lib/mix';
import { linkRanking, shownRanking } from '@/lib/linkFavorites';
import { currentScroll, FOLLOW } from '@/lib/panelScroll';
import { rankScore } from '@/lib/standing';
import { MapNote } from '@/components/map/MapNote';
import { MapTimeline, MapYear } from '@/components/map/MapTimeline';
import { CURVE_ROOM, TOP_STRIP } from '@/components/map/YearDial';
import {
  computeScoreMap,
  computeRawValueMap,
  computeGlobalStats,
  computeDomainStats,
  computeIndicatorStats,
  getCountryRank,
  getRankedCountries,
  getSoleIndicator,
} from '@/lib/aggregate';
import { OutlookYearFilter } from '@/components/ui/OutlookYearFilter';
import { getDomain } from '@/lib/domains/registry';
import { getOutlookRow, getOutlookYear, outlookDomainId, outlookIndicatorId } from '@/lib/outlook';
import { getCurrentYears, getSeriesInfo, GLOBAL_PAST, loadArchive, pastShareOfMix } from '@/lib/history';
import { comparedIn } from '@/lib/compare';
import { dialCurve } from '@/lib/dialCurve';
import { MotionContext } from '@/lib/motion';
import { viewOf } from '@/lib/replay/carry';
import { recorder } from '@/lib/replay/recorder';
import { useRecorder } from '@/lib/replay/useRecorder';
import { useReplay } from '@/lib/replay/useReplay';
import { useWork } from '@/lib/replay/useWork';
import { openWork } from '@/lib/address';
import { useInstalledApp } from '@/lib/useInstalledApp';
import { onScreen } from '@/lib/video/story';
import { useShareMenu } from '@/lib/video/menu';
import { useTimeline } from '@/lib/useTimeline';
import type { HistoryFrame } from '@/lib/history';
import type { OutlookYear } from '@/lib/outlook';
import { Info, Trophy } from 'lucide-react';
import { Flag } from '@/components/ui/Flag';
import { ShareMenu } from '@/components/ui/ShareMenu';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { cn } from '@/lib/utils/cn';
import { countryName } from '@/lib/utils/countries';
import { forgetMap, freshInfo, isSameNav, keepMap, readNav, recallMap } from '@/lib/mapMemory';
import { currentAngle, openingView } from '@/lib/mapView';
import { OrientationContext, isUpright, restingBearing, useOrientation } from '@/lib/orientation';
import { localeInfo } from '@/lib/i18n/locales';
import { t, ui } from '@/lib/utils/i18n';
import type { NavState, SheetSize } from '@/lib/domains/types';
import type { Camera } from '@/lib/mapMemory';

// Its texts are long and few visitors need them at once
const InfoPanel = dynamic(() => import('@/components/info/InfoPanel'), { ssr: false });
/** It is read more than it is glanced at: a little more room than the other sheets */
const INFO_SHARE = 0.56;
const MAP_WAIT_MS = 15000;
/** Among the panels, the others go by their country */
/** Longer, the years on the dial would pass for those of the new map */
const HOLD_DIAL_MS = 1200;
const RANKING = 'ranking';
const COUNTRY = 'country';
/** Tailwind's lg */
const DESKTOP = '(min-width: 1024px) and (min-height: 500px)';

// ─── Inner app (uses NavigationContext) ───────────────────────────────────────

function MapAppInner() {
  const { nav, setDomain, setIndicator, setView, setCountry, compareCountry, changeNav, setYear, locale, isReady } = useNavigation();

  // Back from the About page: everything as it was left, unless the address asks for another view
  const [left] = useState(() => {
    const memory = recallMap();
    return memory && isSameNav(memory.nav, isReady ? nav : readNav(window.location.search)) ? memory : null;
  });
  useEffect(forgetMap, []);
  // A shared link can hold a part of the map
  const [linkView] = useState(() => (left ? null : openingView()));
  // Or what someone did while the years played, shown again before the map settles on that part
  const showPanel = useRef<(nav: NavState) => void>(() => {});
  // What they recorded themselves, when the page was loaded again
  const [work] = useState(() => openWork(left !== null));
  const [opened] = useState(() => readNav(window.location.search));
  const replay = useReplay(left === null && !work, work, {
    onPanel: (next) => showPanel.current(next),
    changeNav,
    onStart: () => {
      setMobileStatsOpen(false);
      setInfoOpen(false);
    },
    onNav: (next) => {
      if (next.domainId !== nav.domainId || next.indicatorId !== nav.indicatorId) keepPanel.current = true;
      if (next.countryCode !== null && next.countryCode !== nav.countryCode) setTucked(false);
    },
  });
  const [startBearing] = useState(() => restingBearing(
    left ? left.camera?.bearing ?? 0 : replay.replay ? replay.replay.keys[0]!.bearing : linkView ? currentAngle() : 0,
    isUpright()
  ));
  const { orientation, canTurn, setQuarter } = useOrientation(startBearing);
  const { quarter, isLow } = orientation;
  // On a low screen the open panel steps aside, leaving its tab, each time the interface turns
  const [isTucked, setTucked] = useState(true);
  const [tuckedFor, setTuckedFor] = useState(orientation);
  if (tuckedFor !== orientation) {
    setTuckedFor(orientation);
    if (isLow) setTucked(true);
  }
  const [isMobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isMobileStatsOpen, setMobileStatsOpen] = useState(() => left?.isStatsOpen ?? (!replay.replay && (linkRanking()?.opensAt ?? null) !== null));
  /** Takes the place of the other panel, which comes back once it is closed */
  const [isInfoOpen, setInfoOpen] = useState(!!left?.info);
  const infoMemory = useRef(left?.info ?? freshInfo());
  // Closed by the visitor, it opens again on its first tab
  useEffect(() => { if (!isInfoOpen) infoMemory.current = freshInfo(); }, [isInfoOpen]);
  const rememberInfoSize = useCallback((size: SheetSize) => { infoMemory.current.size = size; }, []);
  // Beside the map, it can cover the map too
  const [isInfoWide, setInfoWide] = useState(left?.info?.size === 'full');
  const infoSize = useMemo(() => ({
    isFull: isInfoWide,
    toggleFull: () => { setInfoWide(!isInfoWide); rememberInfoSize(isInfoWide ? 'part' : 'full'); },
  }), [isInfoWide, rememberInfoSize]);
  useEffect(() => { if (!isInfoOpen) setInfoWide(false); }, [isInfoOpen]);
  const camera = useRef<Camera | null>(left?.camera ?? null);
  const mapTopRef = useRef<HTMLDivElement>(null);
  const mapLegendRef = useRef<HTMLDivElement>(null);

  // Track which right panel is active: 'stats' or 'country'
  type RightPanel = 'stats' | 'country' | null;
  const [rightPanel, setRightPanel] = useState<RightPanel>(
    left ? left.rightPanel : nav.countryCode ? 'country' : 'stats'
  );

  // One set of panels at a time: beside the map, or in a sheet over it (Tailwind's lg)
  const [isDesktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // What a recording keeps of the panels. Beside the map the ranking is there from the start:
  // it counts once the visitor opens or scrolls it.
  const [isRankingUsed, setRankingUsed] = useState(false);
  if (isRankingUsed && rightPanel !== 'stats') setRankingUsed(false);
  const isRankingOpen = isDesktop ? isRankingUsed && rightPanel === 'stats' : isMobileStatsOpen;
  const panelKey = isRankingOpen ? RANKING : nav.countryCode ?? '';
  const [scrolled, setScrolled] = useState<{ key: string; to: string; isOrder: boolean } | null>(null);
  // A panel opens at its top
  if (scrolled && scrolled.key !== panelKey) setScrolled(null);
  const scroll = scrolled?.key === panelKey ? scrolled.to : '';
  /** How high the sheet of a phone is; kept beside the map too, for what a replay says of it not to pass for the visitor's doing */
  const panelKind = isRankingOpen ? RANKING : nav.countryCode !== null ? COUNTRY : '';
  const [sized, setSized] = useState<{ kind: string; size: SheetSize } | null>(() => (
    !left && !replay.replay && linkRanking()?.opensAt ? { kind: RANKING, size: linkRanking()!.opensAt! } : null
  ));
  // A sheet opens over part of the map
  if (sized && sized.kind !== panelKind) setSized(null);
  const size = sized?.kind === panelKind ? sized.size : 'part';
  const sheetSize = useMemo(() => ({ size, setSize: (next: SheetSize) => setSized({ kind: panelKind, size: next }) }), [size, panelKind]);
  const seenNav = useMemo(() => ({ ...nav, ranking: isRankingOpen, scroll, size }), [nav, isRankingOpen, scroll, size]);
  const rankingScroll = useMemo(() => ({
    order: scrolled?.isOrder && scrolled.key === RANKING ? scrolled : null,
    onScroll: (to: string) => { setRankingUsed(true); setScrolled({ key: RANKING, to, isOrder: false }); },
    onHand: () => recorder.scroll(),
  }), [scrolled]);
  const countryScroll = useMemo(() => ({
    order: scrolled?.isOrder && scrolled.key !== RANKING ? scrolled : null,
    onScroll: (to: string) => setScrolled({ key: nav.countryCode ?? '', to, isOrder: false }),
    onHand: () => recorder.scroll(),
  }), [scrolled, nav.countryCode]);
  /** The ranking stays, even with another country: chosen there, or by a replay */
  const keepRanking = useRef(false);
  /** The country was chosen in the ranking: it goes with it, its own panel was never asked for */
  const isFollowing = useRef(false);
  showPanel.current = ({ ranking = false, scroll: to = '', size: height = 'part', countryCode }) => {
    // Always: the start of a replay has just closed it
    if (!isDesktop) setMobileStatsOpen(ranking);
    if (ranking !== isRankingOpen) {
      setRankingUsed(ranking);
      if (isDesktop) setRightPanel(ranking ? 'stats' : countryCode ? 'country' : null);
      if (ranking) { setInfoOpen(false); setTucked(false); }
    }
    const kind = ranking ? RANKING : countryCode !== null ? COUNTRY : '';
    if (kind !== panelKind || height !== size) setSized({ kind, size: height });
    keepRanking.current = ranking && countryCode !== nav.countryCode;
    isFollowing.current = ranking && countryCode !== null && to === FOLLOW;
    const key = ranking ? RANKING : countryCode ?? '';
    if (key !== panelKey || to !== scroll || (to === FOLLOW && keepRanking.current)) setScrolled(key === panelKey || to !== '' ? { key, to, isOrder: true } : null);
  };

  // Switch to country panel when a country is selected
  const prevCountryRef = useRef(nav.countryCode);
  useEffect(() => {
    if (nav.countryCode !== null && nav.countryCode !== prevCountryRef.current && !keepRanking.current) {
      setRightPanel('country');
    }
    if (nav.countryCode === null && prevCountryRef.current !== null && !keepRanking.current) {
      setRightPanel('stats');
    }
    keepRanking.current = false;
    prevCountryRef.current = nav.countryCode;
  }, [nav.countryCode, nav.domainId]);

  // Another year of the same view: the open country stays open, with that year's figures
  const keepPanel = useRef(false);

  // Switch to stats panel when an indicator is selected
  const prevIndicatorRef = useRef(nav.indicatorId);
  useEffect(() => {
    if (nav.indicatorId !== null && nav.indicatorId !== prevIndicatorRef.current && !keepPanel.current) {
      setRightPanel('stats');
    }
    prevIndicatorRef.current = nav.indicatorId;
  }, [nav.indicatorId]);

  // Show stats panel when a domain is selected
  const prevDomainRef = useRef(nav.domainId);
  useEffect(() => {
    if (nav.domainId !== null && nav.domainId !== prevDomainRef.current && !keepPanel.current) {
      setRightPanel('stats');
    }
    if (nav.domainId === null && prevDomainRef.current !== null && rightPanel !== 'country') {
      setRightPanel('stats');
    }
    prevDomainRef.current = nav.domainId;
  }, [nav.domainId, rightPanel]);
  // Once both have run
  useEffect(() => { keepPanel.current = false; }, [nav.domainId, nav.indicatorId]);

  // Computed maps
  // Kept between renders: a new object would start the colour fade again
  const scoreMap = useMemo(() => computeScoreMap(nav.domainId, nav.indicatorId), [nav.domainId, nav.indicatorId]);

  const rawValueMap = nav.indicatorId !== null
    ? computeRawValueMap(nav.indicatorId)
    : undefined;

  const activeDomain = nav.domainId ? getDomain(nav.domainId)?.definition : undefined;
  const activeIndicator = activeDomain?.indicators.find((i) => i.id === nav.indicatorId);
  const viewTitle = activeIndicator
    ? t(activeIndicator.label, locale)
    : activeDomain
    ? t(activeDomain.label, locale)
    : null;

  // The years wait for the countries to be drawn; not forever, should the map fail
  const [isMapReady, setMapReady] = useState(false);
  const showMap = useCallback(() => setMapReady(true), []);
  useEffect(() => {
    const timer = setTimeout(showMap, MAP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [showMap]);

  // Nor without the figures of the country the page opens on
  const [isDetailReady, setDetailReady] = useState(nav.countryCode === null);
  useEffect(() => {
    if (isDetailReady) return;
    const show = () => setDetailReady(true);
    const timer = setTimeout(show, MAP_WAIT_MS);
    loadArchive().then(show, show);
    return () => clearTimeout(timer);
  }, [isDetailReady]);

  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const shareMenu = useShareMenu();
  const isCovered = shareMenu !== null || isMobileSidebarOpen || !isMapReady || !isDetailReady;
  // Past years: played when a map opens, once it is drawn and the menu no longer covers it
  const { status: historyStatus, timeline, retry } = useTimeline(nav.domainId, nav.indicatorId, isCovered, { year: nav.year, setYear },
    // On the year it was on, without playing
    work && !left ? { view: viewOf(opened), year: opened.year ?? Infinity, isPlaying: false }
      : left && left.year !== null ? { view: `${left.nav.domainId ?? ''}/${left.nav.indicatorId ?? ''}`, year: left.year, isPlaying: left.isPlaying && !work } : null,
    { isDriven: () => replay.isOn || (!reducedMotion && recorder.awaits()), heldYear: () => recorder.opensOn, rests: recorder.rests });
  replay.live.current = { nav: seenNav, timeline, status: historyStatus, isReady: isReady && isMapReady };
  useWork();
  const [isAwaited, setAwaited] = useRecorder(timeline, seenNav, replay);
  const { play: playAgain, leave: leaveMap, isOn: isReplaying, takeBack } = replay;
  const isBackAtWork = useRef(work === null);
  useEffect(() => {
    if (isBackAtWork.current || !timeline || !isReady || !isMapReady) return;
    isBackAtWork.current = true;
    takeBack();
  }, [timeline, isReady, isMapReady, takeBack]);
  // Recorded on another map, played on this one as the years of a map do when it opens
  useEffect(() => {
    if (!isAwaited || !timeline || isCovered) return;
    setAwaited(false);
    if (!playAgain(null) && !timeline.isPlaying) timeline.toggle();
  }, [isAwaited, setAwaited, timeline, isCovered, playAgain]);
  // The button of the dial plays what was recorded, from the year it stands on; from the start on the latest one
  const dial = useMemo(() => timeline && {
    ...timeline,
    toggle: () => {
      if (isReplaying) { timeline.toggle(); return; }
      // What was just done counts, even if the map has barely come to rest
      if (!timeline.isPlaying) recorder.settle();
      if (!timeline.isPlaying && playAgain(timeline.isLatest ? null : timeline.frames[timeline.index]!.year)) return;
      leaveMap();
      timeline.toggle();
    },
  }, [timeline, isReplaying, playAgain, leaveMap]);
  // The comment of the year on the dial is being written; turned elsewhere, or playing again, it is done
  const [writingFor, setWritingFor] = useState<HistoryFrame | null>(null);
  const dialFrame = timeline?.frames[timeline.index] ?? null;
  if (writingFor && (writingFor !== dialFrame || timeline?.isPlaying)) setWritingFor(null);
  // A circled rank: the map takes the colour of each country's rank
  const isRankMap = nav.countryCode !== null && circlesRank(nav.marks, nav.showsValues, markOfView(nav.domainId, nav.indicatorId));
  const isNeutralMap = activeIndicator?.neutral === true;
  // The graduations of the dial rise to the figures of the selected country
  const dialFrames = timeline?.frames;
  // The same array for the same countries, though the address is read again
  const comparedKey = comparedIn(nav).join('.');
  const compared = useMemo(() => (comparedKey ? comparedKey.split('.') : []), [comparedKey]);
  const curve = useMemo(() => {
    const { domainId, indicatorId, countryCode: code } = nav;
    return !dialFrames || code === null ? null : dialCurve(dialFrames, { domainId, indicatorId, code, compared, isRankMap, isNeutral: isNeutralMap });
  }, [dialFrames, nav.countryCode, nav.domainId, nav.indicatorId, isRankMap, isNeutralMap, compared]); // eslint-disable-line react-hooks/exhaustive-deps
  // Its place stays while the years of another map download: the year would jump up, then down again
  const hasCurveRoom = curve !== null || (nav.countryCode !== null && historyStatus === 'loading');
  const curveRoom = !hasCurveRoom ? 'none' : compared.length > 0 ? 'many' : 'one';
  // So does the dial itself, for a moment: its graduations and its curves then slide to those of the other map
  const lastDial = useRef<{ dial: NonNullable<typeof dial>; curve: typeof curve } | null>(null);
  if (dial) lastDial.current = { dial, curve };
  const [isHoldOver, setHoldOver] = useState(false);
  const isLoading = historyStatus === 'loading';
  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setHoldOver(true), HOLD_DIAL_MS);
    return () => { clearTimeout(timer); setHoldOver(false); };
  }, [isLoading]);
  const held = !dial && isLoading && !isHoldOver ? lastDial.current : null;
  const seenDial = dial ?? (held && { ...held.dial, clock: null });
  const latestFrame = timeline?.frames[timeline.frames.length - 1];
  const pastFrame = timeline && timeline.mapFrame !== latestFrame ? timeline.mapFrame : null;
  // The panels follow the dial without holding back the map: a slow phone skips some of their years.
  // Until they catch up with a new view, a frame of the one before must not be read as its own.
  const deferredStep = useDeferredValue(timeline?.panel ?? null);
  const panelStep = deferredStep && timeline?.frames.includes(deferredStep.frame) ? deferredStep : null;
  const panelFrame = panelStep && panelStep.frame !== latestFrame ? panelStep.frame : null;

  /** Nothing is worked out for a ranking that is not on screen */
  const showsStats = isDesktop ? rightPanel === 'stats' : isMobileStatsOpen;
  const showsRanking = useRef(showsStats);
  showsRanking.current = showsStats;
  // For the link: whether the favourites are there to be seen
  useEffect(() => {
    shownRanking.current = showsStats && !isInfoOpen ? { size: isDesktop ? null : size } : null;
    return () => { shownRanking.current = null; };
  }, [showsStats, isInfoOpen, isDesktop, size]);

  // Stats for the sidebar panel
  const stats = useMemo(() => {
    if (!showsStats) return null;
    const past = panelFrame ?? undefined;
    if (nav.indicatorId !== null) return computeIndicatorStats(nav.indicatorId, past);
    if (nav.domainId !== null) return computeDomainStats(nav.domainId, past);
    return computeGlobalStats(past);
  }, [showsStats, nav.domainId, nav.indicatorId, panelFrame]);

  const statsMode = nav.indicatorId !== null
    ? 'indicator' as const
    : nav.domainId !== null
    ? 'domain' as const
    : 'global' as const;

  const rankedCountries = useMemo(
    () => (showsStats ? getRankedCountries(nav.domainId, nav.indicatorId, panelFrame ?? undefined) : []),
    [showsStats, nav.domainId, nav.indicatorId, panelFrame]
  );
  /** For the country under the pointer */
  const rankOf = (code: string) => getCountryRank(code, nav.domainId, nav.indicatorId, pastFrame ?? undefined);

  const shownScores = pastFrame?.scores ?? scoreMap;
  const rankMap = useMemo(() => {
    if (!isRankMap) return null;
    let total = 0;
    const colors = Object.fromEntries(Object.entries(shownScores).map(([code, score]) => {
      const position = getCountryRank(code, nav.domainId, nav.indicatorId, pastFrame ?? undefined);
      total = position?.total ?? total;
      return [code, rankScore(position) ?? score];
    }));
    return { colors, total };
  }, [isRankMap, shownScores, pastFrame, nav.domainId, nav.indicatorId]);

  // Equal scores at different ranks need a word
  const decider = nav.indicatorId === null ? getSoleIndicator(nav.domainId) : undefined;
  const settledBy = decider && ui('settledBy', locale, { name: t(decider.label, locale) });

  // Said in the ranking, next to the number of countries
  const shownFrame = panelFrame ?? latestFrame;
  const noteOf = (isPast: boolean, older: number) => [
    nav.indicatorId === null ? (isPast ? ui('completeOnly', locale) : undefined)
      : older > 0 ? ui('nOlderFigures', locale, { n: older })
      : undefined,
    settledBy,
  ].filter(Boolean).join(' · ');
  const rankingNote = noteOf(panelFrame !== null, shownFrame?.older ?? 0);
  // The longest one of all the years: its place stays, for the rows not to jump when it comes and goes
  const longestNote = noteOf(timeline !== null, Math.max(0, ...(timeline?.frames.map(({ older }) => older) ?? [])));

  // The past global score rests on fewer domains than today's: said next to the year it changes
  const mixShare = useMemo(() => pastShareOfMix(nav.domainId), [nav.domainId]);
  const basisNote = (isPast: boolean) => mixShare
    ? isPast ? ui('mixPast', locale, { n: mixShare.past, all: mixShare.all }) : ui('mixNow', locale, { n: mixShare.all })
    : globalNote(isPast);
  const globalNote = (isPast: boolean) => (nav.domainId !== null && !mixesGlobal(nav.domainId)) || nav.indicatorId !== null ? null
    : isPast ? ui('globalPast', locale, { n: GLOBAL_PAST.domains, year: GLOBAL_PAST.from })
    : ui('globalNow', locale, { n: GLOBAL_PAST.allDomains });

  const pastYears = useMemo(() => {
    if (!panelFrame) return undefined;
    const years = Object.values(panelFrame.valueYears);
    if (years.length === 0) return String(panelFrame.year);
    const [from, to] = [Math.min(...years), Math.max(...years)];
    return from === to ? String(to) : `${from}–${to}`;
  }, [panelFrame]);

  // Estimates and forecasts: same view, another year
  const outlookYear = getOutlookYear(nav.domainId);
  const changeOutlookYear = (year: OutlookYear) => {
    if (year === outlookYear) return;
    keepPanel.current = true;
    const row = getOutlookRow(nav.indicatorId);
    setDomain(outlookDomainId(year));
    if (row) setIndicator(outlookIndicatorId(year, row));
  };
  const yearFilter = outlookYear !== null && (
    <OutlookYearFilter year={outlookYear} onChange={changeOutlookYear} locale={locale} />
  );

  const [firstYear, lastYear] = [timeline?.frames[0]?.year ?? null, latestFrame?.year ?? null];
  const dialYears = useMemo(() => [firstYear, lastYear] as const, [firstYear, lastYear]);
  // The figures of a panel turn with the dial
  const motion = useMemo(
    () => ({ ms: reducedMotion ? 0 : panelStep?.ms ?? 300, playing: panelStep?.playing ?? false }),
    [reducedMotion, panelStep]
  );
  const seriesInfo = timeline ? getSeriesInfo(nav.indicatorId) : undefined;
  const currentYears = useMemo(() => getCurrentYears(nav.domainId, nav.indicatorId), [nav.domainId, nav.indicatorId]);
  // For an image of the screen. While a replay leads the map, the recorder does not follow it.
  const { pilot } = replay;
  const shownYear = timeline ? timeline.frames[timeline.index]!.year : outlookYear !== null ? Number(outlookYear) : currentYears?.to ?? new Date().getFullYear();
  useEffect(() => {
    onScreen.current = () => ({ nav: seenNav, year: shownYear, place: pilot ? pilot.now() : recorder.place });
    return () => { onScreen.current = null; };
  }, [seenNav, shownYear, pilot]);

  const handleCountryClick = useCallback((code: string) => {
    setTucked(false);
    setCountry(code, true);
    // Followed in the ranking until now, it is no other country
    setRightPanel('country');
    isFollowing.current = false;
    setMobileStatsOpen(false);
    setInfoOpen(false);
  }, [setCountry]);

  const handleCountrySelect = useCallback((code: string) => {
    setTucked(false);
    setCountry(code);
    setRightPanel('country');
    isFollowing.current = false;
    setMobileSidebarOpen(false);
    setMobileStatsOpen(false);
    setInfoOpen(false);
  }, [setCountry]);

  /** From the search */
  const handleViewSelect = useCallback((domainId: string, indicatorId: string | null) => {
    setView(domainId, indicatorId, null);
    setMobileSidebarOpen(false);
  }, [setView]);

  const closeRanking = () => {
    setMobileStatsOpen(false);
    // Chosen there to be compared: their figures come next
    if (isDesktop) setRightPanel(compared.length > 0 ? 'country' : null);
    if (!isFollowing.current) return;
    isFollowing.current = false;
    if (compared.length > 0) return;
    keepRanking.current = true;
    setCountry(null);
  };
  const closeRankingRef = useRef(closeRanking);
  closeRankingRef.current = closeRanking;

  const handleClose = useCallback(() => {
    setCountry(null);
  }, [setCountry]);

  const closeCountryPanel = useCallback(() => {
    handleClose();
    setRightPanel(nav.domainId ? 'stats' : null);
  }, [handleClose, nav.domainId]);

  /** A long press on a country: opens it, puts it beside the ones already there, or takes it away. The last one gone, the panel closes. Each time, the keyframe of the year on the dial. */
  const toggleCountry = useCallback((code: string) => {
    const isOpen = code === nav.countryCode;
    // The ranking stays on the screen whatever happens to the country followed there
    const stays = showsRanking.current;
    if (nav.countryCode === null) { handleCountryClick(code); return; }
    if (isOpen && compared.length === 0) {
      isFollowing.current = false;
      if (!stays) { closeCountryPanel(); return; }
      keepRanking.current = true;
      setScrolled({ key: RANKING, to: currentScroll(), isOrder: false });
      setCountry(null);
      return;
    }
    keepRanking.current = stays && isOpen;
    if (keepRanking.current) setScrolled({ key: RANKING, to: currentScroll(), isOrder: false });
    if (!stays) setInfoOpen(false);
    compareCountry(code);
  }, [nav.countryCode, compared, handleCountryClick, closeCountryPanel, compareCountry, setCountry]);

  /** A tap on a country: that one alone, in place of those already there. Open alone, it closes. */
  const pickCountry = useCallback((code: string) => {
    if (code === nav.countryCode && compared.length === 0) toggleCountry(code);
    else handleCountryClick(code);
  }, [nav.countryCode, compared, toggleCountry, handleCountryClick]);

  /** Same from its row in the ranking, which follows it from rank to rank */
  const followRow = useCallback((code: string) => {
    setRankingUsed(true);
    // Followed to see where it comes from: it alone goes for all the years, and so does letting it go.
    // Countries side by side have years of their own, which stay.
    if (compared.length === 0) recorder.chooseForAllYears();
    if (code === nav.countryCode && compared.length === 0) { toggleCountry(code); return; }
    keepRanking.current = true;
    isFollowing.current = true;
    setScrolled({ key: RANKING, to: FOLLOW, isOrder: true });
    setCountry(code, true);
  }, [nav.countryCode, compared, toggleCountry, setCountry]);

  const holdRow = useCallback((code: string) => {
    if (nav.countryCode === null || (code === nav.countryCode && compared.length === 0)) { followRow(code); return; }
    setRankingUsed(true);
    toggleCountry(code);
  }, [nav.countryCode, compared, followRow, toggleCountry]);

  /** From a figure of the country panel: its map, for the year of the figure. The panel stays. */
  const panelYear = panelFrame?.year ?? null;
  const openFigure = useCallback((domainId: string | null, indicatorId: string | null) => {
    if (domainId === nav.domainId && indicatorId === nav.indicatorId) return;
    keepPanel.current = true;
    setView(domainId, indicatorId, panelYear ?? recorder.heldYear ?? new Date().getFullYear());
  }, [nav.domainId, nav.indicatorId, panelYear, setView]);

  const openDomain = useCallback((domainId: string) => {
    setDomain(domainId);
    setRightPanel('stats');
  }, [setDomain]);

  // Leaving for the About page: what to find again on the way back
  const latest = useRef<() => void>(() => {});
  latest.current = () => keepMap({
    nav,
    camera: camera.current,
    rightPanel,
    isStatsOpen: isMobileStatsOpen,
    info: isInfoOpen ? infoMemory.current : null,
    year: timeline?.frames[timeline.index]?.year ?? null,
    isPlaying: timeline?.isPlaying ?? false,
  });
  useEffect(() => () => latest.current(), []);

  // Safari ignores touch-action for some pinches: refuse the page zoom there too
  useEffect(() => {
    const refuse = (e: Event) => e.preventDefault();
    const events = ['gesturestart', 'gesturechange'];
    events.forEach((name) => document.addEventListener(name, refuse, { passive: false }));
    return () => events.forEach((name) => document.removeEventListener(name, refuse));
  }, []);

  // The map goes on below the page, behind Safari's bar: nothing may scroll the page down to it,
  // which would push the year out of sight. Only the keyboard moves it, while a field has the focus.
  useEffect(() => {
    const isTyping = () => document.activeElement?.matches('input, select, textarea') ?? false;
    // The scroll of the next page can come before this listener is removed
    const isOnMap = () => document.querySelector('.app-shell') !== null;
    const restore = () => { if (window.scrollY !== 0 && isOnMap() && !isTyping()) window.scrollTo(0, 0); };
    const hold = (e: TouchEvent) => {
      if (e.cancelable && !(e.target as Element).closest('.overflow-y-auto')) e.preventDefault();
    };
    const afterFocus = () => setTimeout(restore, 100);
    window.addEventListener('scroll', restore);
    document.addEventListener('focusout', afterFocus);
    document.addEventListener('touchmove', hold, { passive: false });
    return () => {
      window.removeEventListener('scroll', restore);
      document.removeEventListener('focusout', afterFocus);
      document.removeEventListener('touchmove', hold);
    };
  }, []);

  // The menu sits after the map in the page: take the focus there, and back to the logo
  const wasMenuOpen = useRef(false);
  useEffect(() => {
    if (isMobileSidebarOpen) menuRef.current?.focus();
    else if (wasMenuOpen.current) menuButtonRef.current?.focus();
    wasMenuOpen.current = isMobileSidebarOpen;
  }, [isMobileSidebarOpen]);

  // Close panels on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // A comment being written has its own use for it
      if (e.key === 'Escape' && !(e.target instanceof HTMLTextAreaElement)) {
        if (isMobileSidebarOpen) {
          setMobileSidebarOpen(false);
        } else if (isInfoOpen) {
          setInfoOpen(false);
        } else if (!isDesktop && isMobileStatsOpen) {
          closeRankingRef.current();
        } else if (nav.countryCode !== null && (!isDesktop || rightPanel === 'country')) {
          closeCountryPanel();
        } else if (isDesktop && rightPanel === 'stats') {
          closeRankingRef.current();
        } else if (nav.domainId !== null) {
          setDomain(null);
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isDesktop, isMobileSidebarOpen, isInfoOpen, isMobileStatsOpen, rightPanel, nav.domainId, nav.countryCode, closeCountryPanel, setDomain]);

  const mapButton = 'bg-surface border border-border-default rounded-lg w-[44px] h-[44px] flex items-center justify-center shadow-md text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors';

  // Same content for the desktop panel and the mobile sheet
  const renderStats = (onClose: () => void) => stats && (
    <>
      <PanelHeader
        title={viewTitle ?? ui('worldStats', locale)}
        context={[
          activeIndicator && activeDomain ? t(activeDomain.label, locale) : null,
          panelFrame ? panelFrame.year : timeline ? ui('latestFigures', locale) : null,
        ].filter((part) => part !== null).join(' · ') || undefined}
        action={<ShareButton locale={locale} className="lg:hidden" />}
        onClose={onClose}
        locale={locale}
      />
      <ScrollBox scroll={rankingScroll}>
        {yearFilter && <div className="px-4 pt-3">{yearFilter}</div>}
        <GlobalStatsPanel
          stats={stats}
          mode={statsMode}
          locale={locale}
          rankedCountries={rankedCountries}
          activeCountryCode={nav.countryCode}
          onCountryFollow={followRow}
          onCountryHold={holdRow}
          compared={compared}
          onCountrySelect={handleCountrySelect}
          pastYears={pastYears}
          hasPast={timeline !== null}
          rankingNote={rankingNote}
          longestNote={longestNote}
          activeDomainId={nav.domainId}
          activeIndicatorId={nav.indicatorId}
          {...(activeIndicator ? { rawUnit: t(activeIndicator.unitLabel, locale) } : {})}
        />
      </ScrollBox>
    </>
  );

  const countryPanel = nav.countryCode !== null && (
    <CountryPanel
      // Another one of the countries side by side: the figures turn, the panel stays
      key={compared[0] ?? nav.countryCode}
      countryCode={nav.countryCode}
      countryName={countryName(nav.countryCode, nav.countryCode, locale)}
      compared={compared}
      viewFrame={panelFrame}
      onCountryPick={setCountry}
      onCountryHold={toggleCountry}
      activeDomainId={nav.domainId}
      activeIndicatorId={nav.indicatorId}
      year={latestFrame ? panelFrame?.year ?? latestFrame.year : null}
      years={dialYears}
      isLatest={panelFrame === null}
      pastGlobal={nav.domainId === null ? panelFrame : null}
      globalNote={timeline ? globalNote(panelFrame !== null) : null}
      isMapReady={isMapReady}
      isReplaying={replay.isOn}
      scroll={countryScroll}
      onClose={closeCountryPanel}
      onFigureSelect={openFigure}
      onDomainSelect={openDomain}
      locale={locale}
    />
  );
  const infoPanel = isInfoOpen && (
    <InfoPanel
      view={viewTitle ?? ui('globalScore', locale)}
      domainId={nav.domainId}
      indicatorId={nav.indicatorId}
      countryCode={nav.countryCode}
      onDomainSelect={setDomain}
      onIndicatorSelect={setIndicator}
      onClose={() => setInfoOpen(false)}
      memory={infoMemory.current}
      locale={locale}
    />
  );
  const sheet = isDesktop ? null : infoPanel ? 'info' : isMobileStatsOpen ? 'stats' : countryPanel ? 'country' : null;

  /** Open next to the map, on a low screen */
  const isBeside = isLow && sheet !== null && !isTucked;
  const tuck = { isTucked, onTuck: setTucked };

  return (
    <MotionContext.Provider value={motion}>
    <OrientationContext.Provider value={orientation}>
    <div className="h-app relative overflow-x-clip bg-void">
    <div className={cn('app-shell h-app relative flex flex-col', quarter === 0 && 'overflow-x-clip')} data-quarter={quarter} data-low={isLow ? '' : undefined}>
      <AppHeader
        ref={menuButtonRef}
        view={viewTitle ?? ui('globalScore', locale)}
        isMenuOpen={isMobileSidebarOpen}
        isTight={isBeside}
        onMenuToggle={() => setMobileSidebarOpen((v) => !v)}
        isInfoOpen={isInfoOpen}
        onInfoToggle={() => {
          setInfoOpen(!isInfoOpen || (isLow && isTucked));
          setTucked(false);
        }}
      />

      <div className="flex flex-1 min-h-0 relative">
        {/* Left sidebar — hidden on mobile */}
        <div className="hidden md:flex w-[264px] flex-shrink-0 z-10 pt-12 bg-surface border-e border-border-subtle">
          <DomainSidebar
            activeDomainId={nav.domainId}
            activeIndicatorId={nav.indicatorId}
            onDomainSelect={setDomain}
            onIndicatorSelect={setIndicator}
            onCountrySelect={handleCountrySelect}
            onViewSelect={handleViewSelect}
            locale={locale}
          />
        </div>

        {/* Map container */}
        <div className={cn('flex-1 min-w-0 relative', CURVE_ROOM[curveRoom], quarter === 0 && 'overflow-x-clip')}>
          <MapLibreMap
            scoreMap={shownScores}
            colorMap={rankMap?.colors ?? shownScores}
            fadeMs={reducedMotion ? 0 : timeline?.fadeMs ?? 300}
            rankOf={rankOf}
            topRef={mapTopRef}
            bottomRef={mapLegendRef}
            coveredShare={sheet === 'info' ? INFO_SHARE : sheet ? SHEET_SHARE : 0}
            sideWidth={sideSheetWidth}
            isBeside={isBeside}
            canTurn={canTurn}
            onTurn={setQuarter}
            startBearing={startBearing}
            yearOf={pastFrame ? (code) => pastFrame.valueYears[code] ?? pastFrame.year : undefined}
            onReady={showMap}
            onCountryClick={pickCountry}
            onCountryHold={toggleCountry}
            selectedCode={nav.countryCode}
            compared={compared}
            startsAt={left?.camera ?? null}
            opensOn={replay.isOn ? null : linkView}
            pilot={replay.pilot}
            onMove={(next) => { camera.current = next; }}
            locale={locale}
            {...(rawValueMap !== undefined ? { rawValueMap: pastFrame?.rawValues ?? rawValueMap } : {})}
            {...(activeIndicator ? { indicator: activeIndicator } : {})}
          />

          {/* On mobile its shade also carries the header */}
          <div ref={mapTopRef} data-turns className={cn('map-overlay map-overlay-top low:transition-[left,right] low:duration-[420ms]', rightPanel === 'stats' && yearFilter && 'lg:hidden')}
            // Between the logo and the panel beside the map
            style={isLow ? { [localeInfo(locale).dir === 'rtl' ? 'left' : 'right']: isBeside ? SIDE_SHEET : '0px' } : undefined}>
            {seenDial && <MapTimeline timeline={seenDial} curve={held && nav.countryCode !== null ? held.curve : curve} room={curveRoom} isHeld={held !== null} onAmend={replay.amend} onShift={replay.shift} onLock={replay.toggleLock} onHalt={replay.halt} onScrub={replay.scrub} isWriting={writingFor !== null} onWriting={(is) => setWritingFor(is ? dialFrame : null)} reducedMotion={reducedMotion} note={basisNote(!seenDial.isLatest)} locale={locale} />}
            {!seenDial && <div className={TOP_STRIP} />}
            {/* The year never leaves its place, whether or not there are others to turn to */}
            {!seenDial && outlookYear === null && currentYears && <MapYear status={historyStatus} years={currentYears} onRetry={retry} locale={locale} />}
            {/* The stats panel has its own */}
            {yearFilter && <div className={cn('pointer-events-auto w-[264px]', rightPanel === 'stats' && !isInfoOpen && 'lg:hidden')}>{yearFilter}</div>}
          </div>

          {timeline && <MapNote timeline={timeline} isWriting={writingFor !== null} onWriting={(is) => setWritingFor(is ? dialFrame : null)} isCovered={sheet !== null && sheet !== 'info' && size !== 'part' && !isLow} locale={locale} />}

          {(sheet === null || isLow) && (
            <div data-turns className="map-overlay map-overlay-bottom">
              <div className="flex items-end justify-between gap-2.5">
                <div className="map-legend-shade">
                  <div ref={mapLegendRef}>
                    <MapLegend
                      title={viewTitle ?? ui('globalScore', locale)}
                      locale={locale}
                      {...(activeIndicator ? { indicator: activeIndicator } : {})}
                      ranked={rankMap?.total ?? null}
                    />
                  </div>
                </div>
                {/* The source ends on the line of the legend's figures */}
                <div className="flex flex-col items-end gap-2 min-w-0 pe-4">
                  <button
                    className={cn(mapButton, 'lg:hidden pointer-events-auto')}
                    onClick={() => { setMobileStatsOpen(true); setInfoOpen(false); setTucked(false); }}
                    aria-label={ui('fullRanking', locale)}
                  >
                    <Trophy size={20} aria-hidden="true" />
                  </button>
                  {seriesInfo && <MapSource info={seriesInfo} locale={locale} />}
                </div>
              </div>
            </div>
          )}

          {/* Reopens the right panel once closed (desktop) */}
          {rightPanel === null && !isInfoOpen && (
            <button
              className={cn(mapButton, 'hidden lg:flex absolute top-4 end-4 z-10')}
              onClick={() => { setRightPanel('stats'); setRankingUsed(true); }}
              aria-label={ui('fullRanking', locale)}
              title={ui('fullRanking', locale)}
            >
              <Trophy size={20} aria-hidden="true" />
            </button>
          )}

          {/* Below the desktop width, the panels open over part of the map: the year dial stays in reach */}
          {sheet === 'info' && (
            <MobileSheet key="info" {...tuck} tab={<Info size={18} aria-hidden="true" />} label={ui('about', locale)} share={INFO_SHARE} followsDial={false} startSize={infoMemory.current.size} onResize={rememberInfoSize} locale={locale}>
              {infoPanel}
            </MobileSheet>
          )}
          {sheet === 'stats' && (
            <MobileSheet key="stats" {...tuck} tab={<Trophy size={18} aria-hidden="true" />} label={ui('fullRanking', locale)} held={sheetSize} locale={locale}>
              {renderStats(closeRanking)}
            </MobileSheet>
          )}
          {sheet === 'country' && (
            <MobileSheet key="country" {...tuck} tab={<Flag code={nav.countryCode ?? ''} />} label={countryName(nav.countryCode ?? '', '', locale)} held={sheetSize} locale={locale}>
              {countryPanel}
            </MobileSheet>
          )}
        </div>

        {/* Right panel — single slot, same width */}
        {isDesktop && (infoPanel || rightPanel !== null) && (
          <div className={cn('hidden lg:flex flex-col bg-surface', infoPanel && isInfoWide ? 'absolute inset-0 z-[50]' : 'w-[344px] flex-shrink-0 border-s border-border-subtle z-10')}>
            {infoPanel && <PanelSize.Provider value={infoSize}>{infoPanel}</PanelSize.Provider>}

            {!infoPanel && rightPanel === 'stats' && renderStats(closeRanking)}

            {!infoPanel && rightPanel === 'country' && countryPanel}
          </div>
        )}

        {/* Mobile menu — the header stays above it, so that the logo that opened it can close it */}
        {isMobileSidebarOpen && (
          <>
          <div className="md:hidden absolute inset-x-0 top-0 bottom-[calc(-1*var(--map-under))] z-30 bg-black/50" onClick={() => setMobileSidebarOpen(false)} aria-hidden="true" />
          <nav id={MENU_ID} ref={menuRef} tabIndex={-1} aria-label={ui('domains', locale)} className="md:hidden outline-none absolute top-0 bottom-[calc(-1*var(--map-under))] start-0 z-40 w-[300px] max-w-[85vw] ltr:pl-[var(--side-left)] rtl:pr-[var(--side-right)] pt-12 pb-[calc(var(--map-under)+max(0px,var(--bottom-clear)))] bg-surface border-e border-border-default animate-slide-in-left rtl:animate-slide-in-right flex flex-col">
            <DomainSidebar
              activeDomainId={nav.domainId}
              activeIndicatorId={nav.indicatorId}
              onDomainSelect={(id) => { setDomain(id); }}
              onIndicatorSelect={(id) => { setIndicator(id); if (id !== null) setMobileSidebarOpen(false); }}
              onCountrySelect={(code) => { handleCountrySelect(code); setMobileSidebarOpen(false); }}
              onViewSelect={handleViewSelect}
              locale={locale}
            />
          </nav>
          </>
        )}
      </div>
      {shareMenu && <ShareMenu onLink={shareMenu} locale={locale} />}
    </div>
    </div>
    </OrientationContext.Provider>
    </MotionContext.Provider>
  );
}

// ─── Public export ────────────────────────────────────────────────────────────

export default function MapApp() {
  const { isReady } = useNavigation();
  useInstalledApp();
  return (
    <>
      {/* Hides the first language while the one of the address downloads */}
      {!isReady && <LoadingScreen className="fixed inset-0 z-[300]" />}
      <MapAppInner />
    </>
  );
}
