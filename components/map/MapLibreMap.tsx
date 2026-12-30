'use client';

import { useContext, useEffect, useLayoutEffect, useRef, useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import type { RefObject } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapTooltip } from '@/components/map/MapTooltip';
import countryCenters from '@/lib/data/country-centers.json';
import { BAND_COLORS, MAP_COLOR_STOPS } from '@/lib/scoring';
import { countryName } from '@/lib/utils/countries';
import { ui } from '@/lib/utils/i18n';
import { currentView, keepView, stopWritingView } from '@/lib/mapView';
import { MIN_ZOOM, boundsAround, cameraOf, constrainLat, initialZoom, lowestZoom } from '@/lib/mapMargins';
import { OrientationContext, isLowScreen, quarterAt, quarterWhileTurning, restingBearing, toInterface, toScreen } from '@/lib/orientation';
import { offsetIn, turnWith } from '@/lib/turnTransition';
import type { Quarter } from '@/lib/orientation';
import type { Margins } from '@/lib/mapMargins';
import type { Camera } from '@/lib/mapMemory';
import type { Bounds } from '@/lib/mapView';
import type { IndicatorDefinition, Locale } from '@/lib/domains/types';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const GEOJSON_URL = `${BASE_PATH}/geo/world-countries.geojson`;

const OCEAN = '#0B1219';

/**
 * Plain ocean by default: the countries are the map, and nothing is fetched from a tile server.
 * Set NEXT_PUBLIC_MAPLIBRE_STYLE to draw them over a base map; its labels then stay on top.
 */
const MAP_STYLE: string | maplibregl.StyleSpecification = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE || {
  version: 8,
  sources: {},
  layers: [{ id: 'ocean', type: 'background', paint: { 'background-color': OCEAN } }],
};

const fillColor = (state: 'below' | 'above') => [
  'case',
  ['<', ['coalesce', ['feature-state', state], -1], 0],
  BAND_COLORS.nodata,
  ['interpolate', ['linear'], ['coalesce', ['feature-state', state], 0], ...MAP_COLOR_STOPS.flat()],
] as unknown as maplibregl.ExpressionSpecification;

/**
 * Two fills, one over the other, so that one map fades into the next: the new scores go into the
 * hidden fill, then only the opacity of the upper one moves. The countries are recoloured once per
 * change, not once per screen refresh, which phones could not follow.
 */
const UPPER_FILL = 'countries-fill-above';

/** Antarctica has no data and would fill a quarter of the view */
const INHABITED: maplibregl.FilterSpecification = ['!=', ['get', 'ISO3166-1-Alpha-2'], 'AQ'];

const CENTERS = countryCenters as unknown as Record<string, [number, number]>;
const START_CENTER: [number, number] = [15, 29];
/** A low screen cannot hold all the land: Europe comes out from under the year, down to Cape Town and Santiago */
const START_CENTER_LOW: [number, number] = [15, 38];
/** For a link that opens on a country, over a sheet: close enough to see it with its neighbours */
const ZOOM_UNDER_SHEET = 0.95;
/** Between the countries and what is written over the map */
const GAP_PX = 6;
/** A country this close to the edge is not really in view */
const IN_VIEW_PX = 40;
const LAYING_MS = 700;
/** Width of the tab of a sheet beside the map */
const TAB_PX = 34;

/** A shift along the lines of the interface, as one on the screen */
const alongScreen = (shift: number, quarter: Quarter): [number, number] =>
  (quarter === 0 ? [shift, 0] : [0, quarter === 90 ? -shift : shift]);

/** Part of the map that lies behind Safari's bar, below the page */
function hiddenBelow(container: HTMLElement, quarter: Quarter): number {
  const pane = container.parentElement;
  if (!pane) return 0;
  return Math.max(0, container.clientHeight - (quarter === 0 ? pane.clientHeight : pane.clientWidth));
}

/** As the interface sees it: on its side, the height of the screen is the width of the map */
const sizeOf = ({ clientWidth, clientHeight }: HTMLElement, quarter: Quarter) =>
  (quarter === 0 ? { width: clientWidth, height: clientHeight } : { width: clientHeight, height: clientWidth });

/** Where the map's centre is drawn, between the margins */
const middle = (container: HTMLElement, { top, bottom, left, right }: Margins): [number, number] =>
  [(left + container.clientWidth - right) / 2, (top + container.clientHeight - bottom) / 2];

const paddingOf = (map: maplibregl.Map): Margins => {
  const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
  return { top, bottom, left, right };
};

/** Margins are kept as the edges of the screen, for the library; these work on those of the interface */
const homeView = (container: HTMLElement, margins: Margins, quarter: Quarter) => {
  const size = sizeOf(container, quarter);
  return { center: isLowScreen(size) ? START_CENTER_LOW : START_CENTER, zoom: initialZoom(size, toInterface(margins, quarter)) };
};

function openOn(map: maplibregl.Map, bounds: Bounds, margins: Margins, quarter: Quarter): void {
  map.setPadding(margins);
  map.jumpTo(cameraOf(bounds, sizeOf(map.getContainer(), quarter), toInterface(margins, quarter)));
}

interface TooltipState {
  x: number;
  y: number;
  countryName: string;
  countryCode: string;
}

export interface MapLibreMapProps {
  scoreMap: Record<string, number>;
  /** What colours the countries, on the scale of the scores: the scores, or the ranks. A new object starts a fade. */
  colorMap: Record<string, number>;
  /** How long the colours take to reach a new scoreMap, in ms */
  fadeMs?: number;
  rankOf: (geoCode: string) => { rank: number; total: number } | null;
  /** The countries are drawn, in their colours */
  onReady?: () => void;
  onCountryClick?: (geoCode: string) => void;
  selectedCode: string | null;
  /** What is written over the top of the map, and the legend at its bottom: the countries can be moved clear of both */
  topRef: RefObject<HTMLElement>;
  bottomRef: RefObject<HTMLElement>;
  /** Share of the map's height under a sheet: a country chosen meanwhile is brought above it */
  coveredShare?: number;
  /** On a low screen the sheet stands beside the map instead: its width in px, for a map this wide */
  sideWidth: (mapWidth: number) => number;
  /** It does, and is not reduced to its tab */
  isBeside: boolean;
  /** The screen is higher than wide: turned enough, the map lays the interface on its side */
  canTurn: boolean;
  onTurn: (quarter: Quarter) => void;
  rawValueMap?: Record<string, number>;
  /** Set when the map shows a past year: that year, or the one of each country's figure */
  yearOf?: ((geoCode: string) => number) | undefined;
  indicator?: IndicatorDefinition;
  /** Where the map opens; without it, on the whole world */
  startsAt?: Camera | null;
  /** Part of the map held by a shared link, shown whole */
  opensOn?: Bounds | null;
  /** Bearing it opens at */
  startBearing?: number;
  onMove?: (camera: Camera) => void;
  locale: Locale;
}

export function MapLibreMap({
  scoreMap,
  colorMap,
  fadeMs = 0,
  rankOf,
  onReady,
  onCountryClick,
  selectedCode,
  topRef,
  bottomRef,
  coveredShare = 0,
  sideWidth,
  isBeside,
  canTurn,
  onTurn,
  rawValueMap,
  yearOf,
  indicator,
  startsAt = null,
  opensOn = null,
  startBearing = 0,
  onMove,
  locale,
}: MapLibreMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { quarter, isLow } = useContext(OrientationContext);
  /** The one the page is laid out for */
  const quarterRef = useRef(quarter);
  const turnRef = useRef({ canTurn, onTurn });
  turnRef.current = { canTurn, onTurn };

  // The interface turns, the map does not: it is turned back, to the exact size of its part of the screen
  useLayoutEffect(() => {
    quarterRef.current = quarter;
    const container = containerRef.current;
    const pane = container?.parentElement;
    if (!container || !pane) return;
    const lay = () => {
      const { clientWidth: width, clientHeight: height } = pane;
      Object.assign(container.style, quarter === 0
        ? { position: '', width: '', height: '', transform: '' }
        : {
          position: 'absolute',
          width: `${height}px`,
          height: `calc(${width}px + var(--screen-under))`,
          transform: quarter === 90 ? `translate(${width}px, 0) rotate(90deg)` : `translate(0, ${height}px) rotate(-90deg)`,
        });
    };
    lay();
    if (quarter === 0) return;
    const sizes = new ResizeObserver(lay);
    sizes.observe(pane);
    return () => sizes.disconnect();
  }, [quarter]);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const geojsonLoaded = useRef(false);

  // Ref to keep the click handler up-to-date without re-registering it
  const onCountryClickRef = useRef<((geoCode: string) => void) | undefined>(onCountryClick);
  useEffect(() => { onCountryClickRef.current = onCountryClick; }, [onCountryClick]);

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  // Colours: write the scores in the hidden fill, then fade to it
  const fade = useRef({ showsAbove: false, frame: 0, written: { below: {}, above: {} } as Record<'below' | 'above', Record<string, number>> });
  const fadeMsRef = useRef(fadeMs);
  fadeMsRef.current = fadeMs;
  const applyScores = useCallback(() => {
    const map = mapRef.current;
    if (!map || !geojsonLoaded.current) return;
    const state = fade.current;
    const setOpacity = (value: number) => map.setPaintProperty(UPPER_FILL, 'fill-opacity', value);

    // A fade still running ends at once: its fill becomes the starting point
    cancelAnimationFrame(state.frame);
    setOpacity(state.showsAbove ? 1 : 0);

    const target = state.showsAbove ? 'below' : 'above';
    const written = state.written[target];
    for (const [geoCode, score] of Object.entries(colorMap)) {
      if (written[geoCode] === score) continue;
      written[geoCode] = score;
      map.setFeatureState({ source: 'countries', id: geoCode }, { [target]: score });
    }
    state.showsAbove = !state.showsAbove;

    const duration = fadeMsRef.current;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const progress = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
      setOpacity(target === 'above' ? progress : 1 - progress);
      if (progress < 1) state.frame = requestAnimationFrame(step);
    };
    if (duration > 0) state.frame = requestAnimationFrame(step);
    else step(0);
  }, [colorMap]);

  // Outline the selected country
  const selectedRef = useRef<string | null>(null);
  const applySelection = useCallback(() => {
    const map = mapRef.current;
    if (!map || !geojsonLoaded.current) return;
    if (selectedRef.current) {
      map.setFeatureState({ source: 'countries', id: selectedRef.current }, { selected: false });
    }
    if (selectedCode) {
      map.setFeatureState({ source: 'countries', id: selectedCode }, { selected: true });
    }
    selectedRef.current = selectedCode;
  }, [selectedCode]);

  // The map finishes loading after the first render: it then needs the latest versions
  const applyRef = useRef({ applyScores, applySelection });
  useEffect(() => { applyRef.current = { applyScores, applySelection }; }, [applyScores, applySelection]);

  /** Set until the map is drawn: the panels that open meanwhile must not move it elsewhere */
  const opening = useRef(opensOn);

  /** Until the visitor moves the map, or came to a given place, it follows the size of the screen */
  const isHome = useRef(!startsAt && !opensOn);
  /** Screen and margins the view was last worked out for */
  const fittedTo = useRef('');
  /** Layout and width, at the same time */
  const wasLaidFor = useRef('');
  /** A phone was just laid down or taken up: its margins change several times, the same point stays in the middle */
  const laying = useRef<{ focus: [number, number]; until: number }>({ focus: START_CENTER, until: 0 });
  /** The map is about to move by itself to its new margins */
  const isSettling = useRef(false);
  /** Margins the map is on its way to, while its destination is worked out */
  const nextMargins = useRef<Margins | null>(null);

  const readMargins = useCallback((): Margins => {
    const container = containerRef.current;
    const pane = container?.parentElement;
    if (!container || !pane) return { top: 0, bottom: 0, left: 0, right: 0 };
    const below = hiddenBelow(container, quarter);
    const under = quarter === 0 ? below : 0;
    const head = topRef.current;
    // Its padding at the bottom only holds the end of the shade
    const top = head && head.offsetHeight > 0 ? head.offsetHeight - parseFloat(getComputedStyle(head).paddingBottom) + GAP_PX : 0;

    let bottom = under;
    const legend = bottomRef.current;
    // A sheet beside the map comes and goes without moving it
    if (coveredShare > 0 && !isLow) {
      bottom += pane.clientHeight * coveredShare;
    } else if (legend) {
      bottom += GAP_PX + pane.clientHeight - offsetIn(pane, legend)[1];
    }

    // On its side, what goes on behind Safari's bar is at the left of the interface, or at its right
    const sides = { left: quarter === 90 ? below : 0, right: quarter === -90 ? below : 0 };
    const margins = { top: Math.round(top), bottom: Math.round(bottom), left: Math.round(sides.left), right: Math.round(sides.right) };
    return toScreen(margins, quarter);
  }, [coveredShare, topRef, bottomRef, quarter, isLow]);
  const isBesideRef = useRef(isBeside);
  isBesideRef.current = isBeside;
  /** What matters goes this far from the middle, so that the sheet can open beside the map without hiding it */
  const shift = useRef(0);
  const clearOfSheet = useCallback((): [number, number] => {
    const width = containerRef.current?.parentElement?.clientWidth ?? 0;
    const room = isLow && coveredShare > 0 ? Math.max(0, width / 2 - (width - sideWidth(width) - TAB_PX - IN_VIEW_PX)) : 0;
    shift.current = document.documentElement.dir === 'rtl' ? room : -room;
    return alongScreen(shift.current, quarter);
  }, [isLow, coveredShare, sideWidth, quarter]);
  /** What was put there, or else the middle of the map */
  const focusOf = useCallback((map: maplibregl.Map): [number, number] => {
    const { lng, lat } = map.getCenter();
    return [lng + (shift.current * 360) / (map.transform.tileSize * 2 ** map.getZoom()), lat];
  }, []);
  /** For the map's own events, set once */
  const measures = useRef({ readMargins, clearOfSheet });
  useLayoutEffect(() => { measures.current = { readMargins, clearOfSheet }; }, [readMargins, clearOfSheet]);

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: startsAt?.center ?? START_CENTER,
      zoom: startsAt?.zoom ?? 1,
      minZoom: MIN_ZOOM,
      maxZoom: 7,
      // Beyond two, a phone draws twice as many points for no visible gain, and drops frames when the years play
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      bearing: startBearing,
      // Its own way to set north up again; see settle
      bearingSnap: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      // A base map brings its own credits; without one there is nothing to credit
      attributionControl: process.env.NEXT_PUBLIC_MAPLIBRE_STYLE ? { compact: true } : false,
    });

    mapRef.current = map;
    if (startBearing !== 0) {
      // A mouse can set straight what a link opened at an angle
      map.dragRotate.enable();
    } else {
      map.keyboard.disableRotation();
    }
    // Replaces the library's own limits, which know nothing of the margins
    map.transform.getConstrained = (center, zoom) => {
      const size = sizeOf(map.getContainer(), quarterRef.current);
      const { top = 0, bottom = 0, left = 0, right = 0 } = nextMargins.current ?? map.transform.padding;
      const margins = toInterface({ top, bottom, left, right }, quarterRef.current);
      const held = Math.min(Math.max(zoom, lowestZoom(size, margins)), map.getMaxZoom());
      return { center: new maplibregl.LngLat(center.lng, constrainLat(center.lat, held, size, margins)), zoom: held };
    };
    // The margins first: they decide where the centre may be
    map.setPadding(startsAt?.padding ?? readMargins());
    if (startsAt) map.jumpTo(startsAt);
    else if (coveredShare > 0) map.jumpTo({ center: START_CENTER, zoom: ZOOM_UNDER_SHEET });
    else map.jumpTo(homeView(map.getContainer(), readMargins(), quarterRef.current));
    map.on('move', () => {
      const { lng, lat } = map.getCenter();
      onMove?.({ center: [lng, lat], zoom: map.getZoom(), bearing: map.getBearing(), padding: paddingOf(map) });
    });

    // Only once the visitor has moved the map, or came by a link that places it
    let isPlaced = false;
    const place = () => {
      isPlaced = true;
      isHome.current = false;
      opening.current = null;
      laying.current.until = 0;
    };
    /** How things were when the fingers took the map */
    let before: { isHome: boolean; quarter: Quarter; center: [number, number] } | null = null;
    const placeByGesture = (e: object) => {
      if (!('originalEvent' in e && e.originalEvent)) return;
      before ??= { isHome: isHome.current, quarter: quarterRef.current, center: focusOf(map) };
      place();
    };
    // At once: what follows measures the page
    const turnPage = (next: Quarter) => {
      const now = quarterRef.current;
      if (next !== now) turnWith(now, next, () => flushSync(() => turnRef.current.onTurn(next)));
    };

    /** Once let go, a map that is almost straight ends up straight. false: it was where it had to be */
    const settle = (): boolean => {
      const held = before;
      before = null;
      const bearing = map.getBearing();
      const { canTurn: isFree } = turnRef.current;
      const rest = restingBearing(bearing, isFree);
      isSettling.current = true;
      turnPage(isFree ? quarterAt(rest) : 0);
      isSettling.current = false;
      const now = quarterRef.current;
      // The whole world stays whole when the interface turns around it
      const staysHome = held !== null && held.isHome && held.quarter !== now;
      const isTurned = held !== null && held.quarter !== now && !staysHome;
      if (staysHome) isHome.current = true;
      if (!staysHome && Math.abs(rest - bearing) < 0.05) return false;
      const padding = measures.current.readMargins();
      const container = map.getContainer();
      const target = staysHome ? homeView(container, padding, now) : { center: isTurned
        // What was in the middle comes back there: the fingers turned the map around themselves
        ? held.center
        : map.unproject(middle(container, padding)) };
      nextMargins.current = padding;
      map.easeTo({ ...target, bearing: rest, padding, duration: 450, ...(isTurned ? { offset: measures.current.clearOfSheet() } : {}) });
      nextMargins.current = null;
      return true;
    };

    // The library does not always say that a move comes from the wheel
    map.on('wheel', place);
    map.on('movestart', placeByGesture);
    map.on('rotate', (e) => {
      if (!e.originalEvent || !turnRef.current.canTurn) return;
      turnPage(quarterWhileTurning(map.getBearing(), quarterRef.current));
    });
    map.on('moveend', (e) => {
      placeByGesture(e);
      if (opening.current || !(isPlaced || currentView())) return;
      if (before && settle()) return;
      const seen = quarterRef.current;
      keepView(boundsAround(map.getCenter(), map.getZoom(), sizeOf(map.getContainer(), seen), toInterface(paddingOf(map), seen)), map.getBearing());
    });

    map.on('load', () => {
      // Add countries source with promoteId for feature state
      map.addSource('countries', {
        type: 'geojson',
        data: GEOJSON_URL,
        promoteId: 'ISO3166-1-Alpha-2',
      });

      const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;

      map.addLayer({
        id: 'countries-fill',
        type: 'fill',
        source: 'countries',
        filter: INHABITED,
        paint: { 'fill-color': fillColor('below') },
      }, firstLabel);

      map.addLayer({
        id: UPPER_FILL,
        type: 'fill',
        source: 'countries',
        filter: INHABITED,
        paint: { 'fill-color': fillColor('above'), 'fill-opacity': 0 },
      }, firstLabel);
      map.setPaintProperty(UPPER_FILL, 'fill-opacity-transition', { duration: 0 });

      // Borders in the ocean colour: a thin gap between countries rather than an outline
      map.addLayer({
        id: 'countries-border',
        type: 'line',
        source: 'countries',
        filter: INHABITED,
        paint: {
          'line-color': OCEAN,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 5, 1.4],
        },
      }, firstLabel);

      map.addLayer({
        id: 'countries-outline',
        type: 'line',
        source: 'countries',
        filter: INHABITED,
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': [
            'case',
            ['boolean', ['feature-state', 'selected'], false], 2.25,
            ['boolean', ['feature-state', 'hover'], false], 1.25,
            0,
          ],
        },
      }, firstLabel);

      geojsonLoaded.current = true;
      applyRef.current.applyScores();
      applyRef.current.applySelection();
      // Nothing left to download nor to draw
      map.once('idle', () => {
        opening.current = null;
        onReadyRef.current?.();
      });
    });

    // Hover
    let hoveredId: string | null = null;

    map.on('mousemove', 'countries-fill', (e) => {
      if (!e.features || e.features.length === 0) return;
      const feature = e.features[0];
      if (!feature) return;

      const id = feature.id as string | undefined;
      const props = feature.properties as Record<string, unknown> | undefined;
      const name = (props?.['name'] ?? props?.['ADMIN'] ?? props?.['NAME'] ?? id ?? 'Unknown') as string;
      const geoCode = id ?? '';

      if (hoveredId && hoveredId !== id) {
        map.setFeatureState({ source: 'countries', id: hoveredId }, { hover: false });
      }
      if (id) {
        hoveredId = id;
        map.setFeatureState({ source: 'countries', id }, { hover: true });
      }

      setTooltip({
        x: e.originalEvent.clientX,
        y: e.originalEvent.clientY,
        countryName: name,
        countryCode: geoCode,
      });

      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', 'countries-fill', () => {
      if (hoveredId) {
        map.setFeatureState({ source: 'countries', id: hoveredId }, { hover: false });
        hoveredId = null;
      }
      setTooltip(null);
      map.getCanvas().style.cursor = '';
    });

    // Click
    map.on('click', 'countries-fill', (e) => {
      if (!e.features || e.features.length === 0) return;
      const feature = e.features[0];
      if (!feature) return;
      const id = feature.id as string | undefined;
      if (id) {
        onCountryClickRef.current?.(id);
        setTooltip(null);
      }
    });

    const colours = fade.current;
    return () => {
      stopWritingView();
      cancelAnimationFrame(colours.frame);
      colours.showsAbove = false;
      colours.written = { below: {}, above: {} };
      map.remove();
      mapRef.current = null;
      geojsonLoaded.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { applyScores(); }, [applyScores]);
  useEffect(() => { applySelection(); }, [applySelection]);

  // Keep the selected country in the part of the map that the sheet leaves free
  const wasCovered = useRef(false);
  const isBack = useRef(startsAt !== null);
  const movedFor = useRef<string | null>(null);
  const lastCode = useRef<string | null>(null);
  /** Beside a sheet: a country chosen out of sight comes into view, any other leaves the map where it is */
  const reveal = useCallback((map: maplibregl.Map, center: [number, number], padding: Margins, always: boolean) => {
    const pane = map.getContainer().parentElement!;
    const { clientWidth: width, clientHeight: height } = pane;
    const side = isBesideRef.current ? sideWidth(width) : 0;
    const [from, to] = document.documentElement.dir === 'rtl' ? [side, width] : [0, width - side];
    const { x, y } = map.project(center);
    const at = quarter === 90 ? { x: width - y, y: x } : quarter === -90 ? { x: y, y: height - x } : { x, y };
    const isSeen = at.x > from + IN_VIEW_PX && at.x < to - IN_VIEW_PX
      && at.y > toInterface(padding, quarter).top && at.y < height - IN_VIEW_PX;
    if (isSeen && !always) return;
    let offset = clearOfSheet();
    if (isBesideRef.current) {
      shift.current = (from + to - width) / 2;
      offset = alongScreen(shift.current, quarter);
    }
    map.easeTo({ center, padding, offset, duration: 500 });
  }, [quarter, sideWidth, clearOfSheet]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (isBack.current) {
      // Already placed around its panel, as the visitor left it
      isBack.current = false;
      wasCovered.current = coveredShare > 0;
      return;
    }
    // The interface only turned: see below
    const reason = `${coveredShare}/${selectedCode ?? ''}`;
    if (movedFor.current === reason && !opening.current) return;
    const isFirst = movedFor.current === null;
    const isNewCode = selectedCode !== lastCode.current;
    lastCode.current = selectedCode;
    movedFor.current = reason;
    const padding = readMargins();
    const moveTo = (options: maplibregl.EaseToOptions) => {
      nextMargins.current = padding;
      map.easeTo({ padding, ...options });
      nextMargins.current = null;
    };
    if (opening.current) {
      openOn(map, opening.current, padding, quarter);
    } else if (isLow) {
      const center = selectedCode && isNewCode ? CENTERS[selectedCode] : undefined;
      if (center) {
        isHome.current = false;
        reveal(map, center, padding, isFirst);
      }
    } else if (coveredShare > 0) {
      const center = selectedCode ? CENTERS[selectedCode] : undefined;
      if (center) isHome.current = false;
      moveTo({ ...(center ? { center } : {}), duration: 500 });
    } else if (wasCovered.current) {
      moveTo({ ...(isHome.current ? homeView(map.getContainer(), padding, quarter) : {}), duration: 500 });
    }
    wasCovered.current = coveredShare > 0;
  }, [coveredShare, selectedCode, readMargins, quarter, isLow, reveal]);

  // The year, the legend and the screen change size: the margins follow
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const follow = () => {
      if (isSettling.current) return;
      const container = map.getContainer();
      // The page has its new size, the map not yet: it says so once it has
      if (map.transform.width !== container.clientWidth || map.transform.height !== container.clientHeight) return;
      const padding = readMargins();
      const fitted = [quarter, container.clientWidth, container.clientHeight, ...Object.values(padding)].join();
      if (map.isMoving() || fitted === fittedTo.current) return;
      fittedTo.current = fitted;
      // A phone laid down changes width first, then layout
      const laidFor = `${isLow}/${container.clientWidth}`;
      const now = performance.now();
      if (wasLaidFor.current !== '' && wasLaidFor.current !== laidFor) {
        const focus = now < laying.current.until ? laying.current.focus : focusOf(map);
        laying.current = { focus, until: now + LAYING_MS };
      }
      const isTurned = now < laying.current.until;
      wasLaidFor.current = laidFor;
      if (opening.current) {
        openOn(map, opening.current, padding, quarter);
      } else if (isHome.current && (coveredShare === 0 || isLow)) {
        map.setPadding(padding);
        map.jumpTo(homeView(container, padding, quarter));
      } else if (!map.transform.isPaddingEqual(padding)) {
        // The countries stay where they are, unless the new margins push them. On a screen that was
        // turned, what was in the middle stays there.
        const center = isTurned ? laying.current.focus : map.unproject(middle(container, padding));
        map.setPadding(padding);
        if (isTurned) map.easeTo({ center, offset: clearOfSheet(), duration: 0 });
        else map.jumpTo({ center });
      }
    };
    const sizes = new ResizeObserver(follow);
    if (topRef.current) sizes.observe(topRef.current);
    if (bottomRef.current) sizes.observe(bottomRef.current);
    map.on('resize', follow);
    // Put off while the map was moving
    map.on('moveend', follow);
    follow();
    return () => {
      sizes.disconnect();
      map.off('resize', follow);
      map.off('moveend', follow);
    };
  }, [coveredShare, readMargins, topRef, bottomRef, quarter, isLow, clearOfSheet, focusOf]);

  // The phone itself is laid on its side, screen included: the map no longer has to be
  useEffect(() => {
    const map = mapRef.current;
    if (!map || canTurn) return;
    const rest = restingBearing(map.getBearing(), false);
    if (rest !== map.getBearing()) map.jumpTo({ bearing: rest });
    turnRef.current.onTurn(0);
  }, [canTurn]);

  const tooltipRank = tooltip && rankOf(tooltip.countryCode);

  return (
    <>
      <div
        ref={containerRef}
        className="top-0 left-0 origin-top-left w-full h-[calc(100%+var(--map-under))]"
        aria-label={ui('mapLabel', locale)}
        role="application"
      />
      {tooltip && quarter === 0 && (
        <MapTooltip
          {...tooltip}
          countryName={countryName(tooltip.countryCode, tooltip.countryName, locale)}
          score={scoreMap[tooltip.countryCode] ?? -1}
          rank={tooltipRank?.rank ?? 0}
          totalRanked={tooltipRank?.total ?? 0}
          rawValue={rawValueMap?.[tooltip.countryCode]}
          year={yearOf?.(tooltip.countryCode)}
          indicator={indicator}
          locale={locale}
        />
      )}
    </>
  );
}
