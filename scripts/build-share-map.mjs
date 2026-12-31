/**
 * Draws the small world map of the link previews from assets/geo/world-countries.geojson.
 * Run again after a change to that file: node scripts/build-share-map.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = join(mkdtempSync(join(tmpdir(), 'share-map-')), 'world.svg');
execFileSync('npx', ['-y', 'mapshaper@0.8.40', 'assets/geo/world-countries.geojson',
  '-filter', `this.properties['ISO3166-1-Alpha-2'] !== 'AQ'`,
  '-proj', 'robin',
  '-simplify', '1.5%', 'keep-shapes',
  '-filter-islands', 'min-area=3000km2',
  '-o', out, 'format=svg', 'width=700', 'margin=2', 'precision=0.1', 'id-field=ISO3166-1-Alpha-2',
], { stdio: ['ignore', 'inherit', 'inherit'] });

const svg = readFileSync(out, 'utf8');
const [, width, height] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
const shapes = [...svg.matchAll(/<path d="([^"]+)"[^>]* id="([^"]+)"/g)]
  // The source file gives Taiwan another code than the site's data
  .map(([, d, id]) => [id === 'CN-TW' ? 'TW' : id, d.replace(/ ([MZ]) ?/g, '$1').replace(/^M /, 'M')]);
if (shapes.length < 180) throw new Error(`only ${shapes.length} countries read from the map`);
writeFileSync('lib/data/share-map.json', JSON.stringify({ width: Number(width), height: Number(height), shapes }) + '\n');
console.log(`lib/data/share-map.json: ${shapes.length} shapes`);
