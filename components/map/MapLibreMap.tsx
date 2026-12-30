'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapTooltip } from '@/components/map/MapTooltip';
import { BAND_COLORS, MAP_COLOR_STOPS } from '@/lib/scoring';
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

const FILL_COLOR_EXPRESSION = [
  'case',
  ['<', ['coalesce', ['feature-state', 'score'], -1], 0],
  BAND_COLORS.nodata,
  ['interpolate', ['linear'], ['coalesce', ['feature-state', 'score'], 0], ...MAP_COLOR_STOPS.flat()],
] as unknown as maplibregl.ExpressionSpecification;

/** Antarctica has no data and would fill a quarter of the view */
const INHABITED: maplibregl.FilterSpecification = ['!=', ['get', 'ISO3166-1-Alpha-2'], 'AQ'];

/** Share of the world's width that must stay visible at start: the Americas to Japan */
const VISIBLE_WORLD = 0.86;
const TILE_SIZE = 512;

/** Zoom at which that share fills the container; phones get a closer view centred on Europe and Africa */
function initialZoom(containerWidth: number): number {
  return Math.max(0.95, Math.log2(containerWidth / (TILE_SIZE * VISIBLE_WORLD)));
}

interface TooltipState {
  x: number;
  y: number;
  countryName: string;
  countryCode: string;
}

export interface MapLibreMapProps {
  scoreMap: Record<string, number>;
  rankMap: Record<string, number>;
  onCountryClick?: (geoCode: string, geoName: string) => void;
  selectedCode: string | null;
  rawValueMap?: Record<string, number>;
  /** Set when the map shows a past year: that year, or the one of each country's figure */
  yearOf?: ((geoCode: string) => number) | undefined;
  indicator?: IndicatorDefinition;
  locale: Locale;
}

export function MapLibreMap({
  scoreMap,
  rankMap,
  onCountryClick,
  selectedCode,
  rawValueMap,
  yearOf,
  indicator,
  locale,
}: MapLibreMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const geojsonLoaded = useRef(false);

  // Ref to keep the click handler up-to-date without re-registering it
  const onCountryClickRef = useRef<((geoCode: string, geoName: string) => void) | undefined>(onCountryClick);
  useEffect(() => { onCountryClickRef.current = onCountryClick; }, [onCountryClick]);

  // Apply feature states for all countries
  const applyScores = useCallback(() => {
    const map = mapRef.current;
    if (!map || !geojsonLoaded.current) return;

    for (const [geoCode, score] of Object.entries(scoreMap)) {
      map.setFeatureState(
        { source: 'countries', id: geoCode },
        { score }
      );
    }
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

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [15, 29],
      zoom: initialZoom(containerRef.current.clientWidth),
      minZoom: 0.6,
      maxZoom: 7,
      dragRotate: false,
      pitchWithRotate: false,
      // A base map brings its own credits; without one there is nothing to credit
      attributionControl: process.env.NEXT_PUBLIC_MAPLIBRE_STYLE ? { compact: true } : false,
    });

    mapRef.current = map;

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
        paint: { 'fill-color': FILL_COLOR_EXPRESSION },
      }, firstLabel);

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
      const props = feature.properties as Record<string, unknown> | undefined;
      const name = (props?.['name'] ?? props?.['ADMIN'] ?? props?.['NAME'] ?? '') as string;
      if (id && name) {
        onCountryClickRef.current?.(id, name);
        setTooltip(null);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      geojsonLoaded.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { applyScores(); }, [applyScores]);
  useEffect(() => { applySelection(); }, [applySelection]);

  return (
    <>
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Carte du monde interactive"
        role="application"
      />
      {tooltip && (
        <MapTooltip
          {...tooltip}
          score={scoreMap[tooltip.countryCode] ?? -1}
          rank={rankMap[tooltip.countryCode] ?? 0}
          totalRanked={Object.keys(rankMap).length}
          rawValue={rawValueMap?.[tooltip.countryCode]}
          year={yearOf?.(tooltip.countryCode)}
          indicator={indicator}
          locale={locale}
        />
      )}
    </>
  );
}
