/**
 * Builds the light map of the site, public/geo/world-countries.topo.json, from the detailed
 * assets/geo/world-countries.geojson. Run again after a change to that file: node scripts/build-map.mjs
 *
 * An outline never moves by more than TOLERANCE pixels on the screen at the closest zoom, and by half
 * as much at each zoom further out. Borders shared by two countries are simplified once, so they still
 * touch, and every island is kept, however small.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { feature } from 'topojson-client';

const SOURCE = 'assets/geo/world-countries.geojson';
const TARGET = 'public/geo/world-countries.topo.json';
/** maxZoom of the map in components/map/MapLibreMap.tsx */
const MAX_ZOOM = 7;
const TOLERANCE = 1;
/** Grid of about 60 m: a coarser one flattens the smallest islands, then the Vatican */
const GRID = 700000;

const metersPerPixel = 40075016.7 / (512 * 2 ** MAX_ZOOM);
const mapshaper = (...args) =>
  execFileSync('npx', ['-y', 'mapshaper@0.8.40', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });

const light = join(mkdtempSync(join(tmpdir(), 'map-')), 'countries.geojson');
mapshaper(SOURCE,
  // Never drawn, for lack of data
  '-filter', `this.properties['ISO3166-1-Alpha-2'] !== 'AQ'`,
  // One shape per island, for keep-shapes to keep them all
  '-each', 'n = this.id', '-explode',
  '-proj', 'webmercator',
  '-simplify', 'dp', 'planar', `interval=${metersPerPixel * TOLERANCE}`, 'keep-shapes',
  '-proj', 'wgs84',
  '-dissolve', 'n', 'copy-fields=ISO3166-1-Alpha-2,name',
  '-filter-fields', 'ISO3166-1-Alpha-2,name',
  '-o', light);
mapshaper(light, '-rename-layers', 'countries', '-o', TARGET, 'format=topojson', `quantization=${GRID}`);

const islands = ({ geometry }) => (geometry?.type === 'Polygon' ? 1 : geometry?.coordinates.length ?? 0);
const before = JSON.parse(readFileSync(SOURCE, 'utf8')).features.filter((f) => f.properties['ISO3166-1-Alpha-2'] !== 'AQ');
const topology = JSON.parse(readFileSync(TARGET, 'utf8'));
const after = feature(topology, topology.objects.countries).features;
before.forEach((country, i) => {
  if (country.properties.name !== after[i]?.properties.name || islands(country) !== islands(after[i])) {
    throw new Error(`${country.properties.name}: some land is missing from the light map`);
  }
});
console.log(`${TARGET}: ${after.length} countries and territories, all their islands kept`);
