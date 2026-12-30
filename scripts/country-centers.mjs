// Centre of each country's largest polygon, for the map to bring a chosen country into view.
// The 14 MB geojson is already on the map, but MapLibre only gives back the tiles on screen.
// Usage: node scripts/country-centers.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { features } = JSON.parse(readFileSync('public/geo/world-countries.geojson', 'utf8'));
const centers = {};
for (const { properties, geometry } of features) {
  const code = properties['ISO3166-1-Alpha-2'];
  if (!/^[A-Z]{2}$/.test(code) || !geometry) continue;
  const rings = geometry.type === 'Polygon' ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0]);
  let best = 0;
  for (const ring of rings) {
    const xs = ring.map((c) => c[0]);
    const ys = ring.map((c) => c[1]);
    const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const size = (east - west) * (north - south);
    if (size <= best) continue;
    best = size;
    centers[code] = [(west + east) / 2, (south + north) / 2].map((v) => Math.round(v * 10) / 10);
  }
}
const lines = Object.keys(centers).sort().map((c) => `  "${c}": [${centers[c].join(', ')}]`);
writeFileSync('lib/data/country-centers.json', `{\n${lines.join(',\n')}\n}\n`);
console.log(lines.length, 'countries');
