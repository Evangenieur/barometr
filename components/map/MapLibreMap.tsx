'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapTooltip } from '@/components/map/MapTooltip';
import countryCenters from '@/lib/data/country-centers.json';
import { BAND_COLORS, MAP_COLOR_STOPS } from '@/lib/scoring';
import { countryName } from '@/lib/utils/countries';
import { ui } from '@/lib/utils/i18n';
import { currentView, keepView, stopWritingView } from '@/lib/mapView';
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

/** Share of the world's width that must stay visible at start: the Americas to Japan */
const VISIBLE_WORLD = 0.86;
const TILE_SIZE = 512;

/** Zoom at which that share fills the container; phones get a closer view centred on Europe and Africa */
function initialZoom(containerWidth: number): number {
  return Math.max(0.95, Math.log2(containerWidth / (TILE_SIZE * VISIBLE_WORLD)));
}

const CENTERS = countryCenters as unknown as Record<string, [number, number]>;
/** Height of the year dial, over the top of the map */
const DIAL_PX = 104;

/** Part of the map that lies behind Safari's bar, below the page */
function hiddenBelow(container: HTMLElement): number {
  return Math.max(0, container.clientHeight - (container.parentElement?.clientHeight ?? container.clientHeight));
}

/** What shows between the year dial, the sheet and the edges of the screen */
function visibleBounds(map: maplibregl.Map): Bounds {
  const { clientWidth, clientHeight } = map.getContainer();
  const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
  const northWest = map.unproject([left, top]);
  const southEast = map.unproject([clientWidth - right, clientHeight - bottom]);
  return [northWest.lng, southEast.lat, southEast.lng, northWest.lat];
}

interface TooltipState {
  x: number;
  y: number;
  countryName: string;
  countryCode: string;
}

export interface MapLibreMapProps {
  scoreMap: Record<string, number>;
  /** How long the colours take to reach a new scoreMap, in ms */
  fadeMs?: number;
  rankOf: (geoCode: string) => { rank: number; total: number } | null;
  /** The countries are drawn, in their colours */
  onReady?: () => void;
  onCountryClick?: (geoCode: string) => void;
  selectedCode: string | null;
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
  fadeMs = 0,
  rankOf,
  onReady,
  onCountryClick,
  selectedCode,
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
    for (const [geoCode, score] of Object.entries(scoreMap)) {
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
  }, [scoreMap]);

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

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: startsAt?.center ?? [15, 29],
      zoom: startsAt?.zoom ?? initialZoom(containerRef.current.clientWidth),
      minZoom: 0.6,
      maxZoom: 7,
      // Beyond two, a phone draws twice as many points for no visible gain, and drops frames when the years play
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      dragRotate: false,
      pitchWithRotate: false,
      // A base map brings its own credits; without one there is nothing to credit
      attributionControl: process.env.NEXT_PUBLIC_MAPLIBRE_STYLE ? { compact: true } : false,
    });

    mapRef.current = map;
    if (startsAt) map.jumpTo(startsAt);
    else map.setPadding({ top: 0, bottom: hiddenBelow(containerRef.current), left: 0, right: 0 });
    map.on('move', () => {
      const { lng, lat } = map.getCenter();
      const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
      onMove?.({ center: [lng, lat], zoom: map.getZoom(), padding: { top, bottom, left, right } });
    });

    // Only once the visitor has moved the map, or came by a link that places it
    let isPlaced = false;
    const place = () => {
      isPlaced = true;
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
    const container = map.getContainer();
    const below = hiddenBelow(container);
    const padding = coveredShare > 0
      ? {
          top: DIAL_PX + (parseFloat(getComputedStyle(container).getPropertyValue('--map-top')) || 0),
          bottom: below + (container.clientHeight - below) * coveredShare,
          left: 0,
          right: 0,
        }
      : { top: 0, bottom: below, left: 0, right: 0 };
    if (opening.current) {
      map.setPadding(padding);
      const camera = map.cameraForBounds(opening.current);
      if (camera) map.jumpTo(camera);
    } else if (coveredShare > 0) {
      const center = selectedCode ? CENTERS[selectedCode] : undefined;
      map.easeTo({ padding, ...(center ? { center } : {}), duration: 500 });
    } else if (wasCovered.current) {
      map.easeTo({ padding, duration: 500 });
    }
    wasCovered.current = coveredShare > 0;
  }, [coveredShare, selectedCode]);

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
