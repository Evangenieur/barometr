'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import type { RefObject } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapTooltip } from '@/components/map/MapTooltip';
import countryCenters from '@/lib/data/country-centers.json';
import { BAND_COLORS, MAP_COLOR_STOPS } from '@/lib/scoring';
import { countryName } from '@/lib/utils/countries';
import { ui } from '@/lib/utils/i18n';
import { currentView, keepView, stopWritingView } from '@/lib/mapView';
import { MIN_ZOOM, constrainLat, initialZoom, lowestZoom } from '@/lib/mapMargins';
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
/** For a link that opens on a country, over a sheet: close enough to see it with its neighbours */
const ZOOM_UNDER_SHEET = 0.95;
/** Between the countries and what is written over the map */
const GAP_PX = 6;

/** Part of the map that lies behind Safari's bar, below the page */
function hiddenBelow(container: HTMLElement): number {
  return Math.max(0, container.clientHeight - (container.parentElement?.clientHeight ?? container.clientHeight));
}

const sizeOf = (container: HTMLElement) => ({ width: container.clientWidth, height: container.clientHeight });

/** Where the map's centre is drawn, between the margins */
const middle = (container: HTMLElement, { top, bottom, left, right }: Margins): [number, number] =>
  [(left + container.clientWidth - right) / 2, (top + container.clientHeight - bottom) / 2];

/** What shows between the year dial, the sheet and the edges of the screen */
function visibleBounds(map: maplibregl.Map): Bounds {
  const { clientWidth, clientHeight } = map.getContainer();
  const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
  const northWest = map.unproject([left, top]);
  const southEast = map.unproject([clientWidth - right, clientHeight - bottom]);
  return [northWest.lng, southEast.lat, southEast.lng, northWest.lat];
}

const homeView = (container: HTMLElement, margins: Margins) =>
  ({ center: START_CENTER, zoom: initialZoom(sizeOf(container), margins) });

function openOn(map: maplibregl.Map, bounds: Bounds, padding: Margins): void {
  map.setPadding(padding);
  const camera = map.cameraForBounds(bounds);
  if (camera) map.jumpTo(camera);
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
  rawValueMap?: Record<string, number>;
  /** Set when the map shows a past year: that year, or the one of each country's figure */
  yearOf?: ((geoCode: string) => number) | undefined;
  indicator?: IndicatorDefinition;
  /** Where the map opens; without it, on the whole world */
  startsAt?: Camera | null;
  /** Part of the map held by a shared link, shown whole */
  opensOn?: Bounds | null;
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
  rawValueMap,
  yearOf,
  indicator,
  startsAt = null,
  opensOn = null,
  onMove,
  locale,
}: MapLibreMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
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
  /** Margins the map is on its way to, while its destination is worked out */
  const nextMargins = useRef<Margins | null>(null);

  const readMargins = useCallback((): Margins => {
    const container = containerRef.current;
    if (!container) return { top: 0, bottom: 0, left: 0, right: 0 };
    const box = container.getBoundingClientRect();
    const below = hiddenBelow(container);
    let top = 0;
    const head = topRef.current;
    if (head && head.offsetHeight > 0) {
      // Its padding at the bottom only holds the end of the shade
      top = head.getBoundingClientRect().bottom - parseFloat(getComputedStyle(head).paddingBottom) - box.top + GAP_PX;
    }
    const legend = bottomRef.current;
    const bottom = coveredShare > 0
      ? below + (container.clientHeight - below) * coveredShare
      : legend ? box.bottom - legend.getBoundingClientRect().top + GAP_PX : below;
    return { top: Math.round(top), bottom: Math.round(bottom), left: 0, right: 0 };
  }, [coveredShare, topRef, bottomRef]);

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
      dragRotate: false,
      pitchWithRotate: false,
      // A base map brings its own credits; without one there is nothing to credit
      attributionControl: process.env.NEXT_PUBLIC_MAPLIBRE_STYLE ? { compact: true } : false,
    });

    mapRef.current = map;
    // Replaces the library's own limits, which know nothing of the margins
    map.transform.getConstrained = (center, zoom) => {
      const size = sizeOf(map.getContainer());
      const { top = 0, bottom = 0, left = 0, right = 0 } = nextMargins.current ?? map.transform.padding;
      const margins = { top, bottom, left, right };
      const held = Math.min(Math.max(zoom, lowestZoom(size, margins)), map.getMaxZoom());
      return { center: new maplibregl.LngLat(center.lng, constrainLat(center.lat, held, size, margins)), zoom: held };
    };
    // The margins first: they decide where the centre may be
    map.setPadding(startsAt?.padding ?? readMargins());
    if (startsAt) map.jumpTo(startsAt);
    else if (coveredShare > 0) map.jumpTo({ center: START_CENTER, zoom: ZOOM_UNDER_SHEET });
    else map.jumpTo(homeView(map.getContainer(), readMargins()));
    map.on('move', () => {
      const { lng, lat } = map.getCenter();
      const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
      onMove?.({ center: [lng, lat], zoom: map.getZoom(), padding: { top, bottom, left, right } });
    });

    // Only once the visitor has moved the map, or came by a link that places it
    let isPlaced = false;
    const place = () => {
      isPlaced = true;
      isHome.current = false;
      opening.current = null;
    };
    const placeByGesture = (e: object) => { if ('originalEvent' in e && e.originalEvent) place(); };
    // The library does not always say that a move comes from the wheel
    map.on('wheel', place);
    map.on('movestart', placeByGesture);
    map.on('moveend', (e) => {
      placeByGesture(e);
      if (opening.current || !(isPlaced || currentView())) return;
      keepView(visibleBounds(map));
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
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (isBack.current) {
      // Already placed around its panel, as the visitor left it
      isBack.current = false;
      wasCovered.current = coveredShare > 0;
      return;
    }
    const padding = readMargins();
    const moveTo = (options: maplibregl.EaseToOptions) => {
      nextMargins.current = padding;
      map.easeTo({ padding, ...options });
      nextMargins.current = null;
    };
    if (opening.current) {
      openOn(map, opening.current, padding);
    } else if (coveredShare > 0) {
      const center = selectedCode ? CENTERS[selectedCode] : undefined;
      if (center) isHome.current = false;
      moveTo({ ...(center ? { center } : {}), duration: 500 });
    } else if (wasCovered.current) {
      moveTo({ ...(isHome.current ? homeView(map.getContainer(), padding) : {}), duration: 500 });
    }
    wasCovered.current = coveredShare > 0;
  }, [coveredShare, selectedCode, readMargins]);

  // The year, the legend and the screen change size: the margins follow
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const follow = () => {
      const container = map.getContainer();
      const padding = readMargins();
      const fitted = [container.clientWidth, container.clientHeight, padding.top, padding.bottom].join();
      if (map.isMoving() || fitted === fittedTo.current) return;
      fittedTo.current = fitted;
      if (opening.current) {
        openOn(map, opening.current, padding);
      } else if (isHome.current && coveredShare === 0) {
        map.setPadding(padding);
        map.jumpTo(homeView(container, padding));
      } else if (!map.transform.isPaddingEqual(padding)) {
        // The countries stay where they are, unless the new margins push them
        const center = map.unproject(middle(container, padding));
        map.setPadding(padding);
        map.jumpTo({ center });
      }
    };
    const sizes = new ResizeObserver(follow);
    if (topRef.current) sizes.observe(topRef.current);
    if (bottomRef.current) sizes.observe(bottomRef.current);
    map.on('resize', follow);
    // Put off while the map was moving
    map.on('moveend', follow);
    return () => {
      sizes.disconnect();
      map.off('resize', follow);
      map.off('moveend', follow);
    };
  }, [coveredShare, readMargins, topRef, bottomRef]);

  const tooltipRank = tooltip && rankOf(tooltip.countryCode);

  return (
    <>
      <div
        ref={containerRef}
        className="w-full h-[calc(100%+var(--map-under))]"
        aria-label={ui('mapLabel', locale)}
        role="application"
      />
      {tooltip && (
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
