import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Built by scripts/build-map.mjs. Borders are stored once for two neighbours, which halves the download. */
export const COUNTRIES_URL = `${BASE_PATH}/geo/world-countries.topo.json`;

export async function loadCountryShapes(): Promise<GeoJSON.FeatureCollection> {
  const response = await fetch(COUNTRIES_URL);
  if (!response.ok) throw new Error(`${COUNTRIES_URL}: ${response.status}`);
  const topology = (await response.json()) as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  return feature(topology, topology.objects.countries);
}
