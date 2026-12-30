/**
 * Applies sourced figures to lib/domains and marks every other value as unverified.
 *
 *   node scripts/apply-verified-data.mjs           # dry run
 *   node scripts/apply-verified-data.mjs --write
 *
 * scripts/data/verified-2026-12.json:
 *   data:     { indicatorId: { ISO2: { value, period, prev?, prevPeriod?, estimate? } } }
 *             period is '2026' or '2026-11'
 *   prevOnly: { indicatorId: { ISO2: [previousValue, year] } } — current figure already right
 * scripts/data/official-2026-12.json (see apply-official-data.mjs) also counts as sourced.
 *   replaced: [indicatorId] — the measure or its scale changed: old values without a source are deleted
 *
 * Countries left without any value are removed.
 * Countries that have a sourced figure but no value (or no row) in a domain are added.
 *
 * `seedDataPrev` is rebuilt from sourced figures only: no source, no trend.
 * The PMI domain is maintained by hand and left alone.
 */
import fs from 'node:fs';
import path from 'node:path';

const write = process.argv.includes('--write');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const { data, prevOnly, replaced } = read('scripts/data/verified-2026-12.json');
const official = read('scripts/data/official-2026-12.json');
const REPLACED = new Set(replaced ?? []);
/** Marks the rows to drop: every value they had came from a measure that changed */
const GONE = '@@gone@@';
const HAND_MAINTAINED = new Set(['pmi']);

const parse = (s) =>
  (s ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(':').map((y) => y.trim()));
const obj = (entries) => entries.map(([k, v]) => `${k}: ${v}`).join(', ');

const ROW =
  /(\{ geoCode: '(\w+)',\s*geoName: (?:'[^']*'|"[^"]*"),\s*)dataYear: (\d+),\s*(?:years: \{([^}]*)\},\s*)?(?:months: \{([^}]*)\},\s*)?(?:(?:provisional|unverified): \[[^\]]*\],\s*)*values: \{([^}]*)\}/g;

/** dataYear + optional years / months for a list of [indicator, value, period] */
function render(head, items, flags = '') {
  const count = new Map();
  for (const [, , p] of items) count.set(p.slice(0, 4), (count.get(p.slice(0, 4)) ?? 0) + 1);
  const base = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const years = items.filter(([, , p]) => p.slice(0, 4) !== base).map(([id, , p]) => [id, p.slice(0, 4)]);
  const months = items.filter(([, , p]) => p.length > 4).map(([id, , p]) => [id, `'${p}'`]);
  return `${head}dataYear: ${base}, ${years.length ? `years: { ${obj(years)} }, ` : ''}` +
    `${months.length ? `months: { ${obj(months)} }, ` : ''}${flags}values: { ${obj(items)} }`;
}

/** Country names already used on the site, most frequent spelling first */
const NAMES = {};
{
  const seen = {};
  for (const name of fs.readdirSync('lib/domains')) {
    const file = path.join('lib/domains', name, 'index.ts');
    if (!fs.existsSync(file)) continue;
    for (const [, cc, geoName] of fs.readFileSync(file, 'utf8').matchAll(/geoCode: '(\w+)',\s*geoName: ('[^']*'|"[^"]*")/g)) {
      const names = (seen[cc] ??= {});
      names[geoName] = (names[geoName] ?? 0) + 1;
    }
  }
  for (const [cc, names] of Object.entries(seen)) NAMES[cc] = Object.entries(names).sort((a, b) => b[1] - a[1])[0][0];
}

for (const name of fs.readdirSync('lib/domains')) {
  const file = path.join('lib/domains', name, 'index.ts');
  if (HAND_MAINTAINED.has(name) || !fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, 'utf8');
  const cut = src.search(/\n  seedDataPrev: \[/);
  const end = src.lastIndexOf('\n  ],\n};');
  if (cut < 0 || end < cut) throw new Error(`${file}: unexpected layout`);

  const prevRows = [];
  const tally = {};
  let rows = 0;
  const indicators = [...src.slice(src.indexOf('indicators: ['), src.indexOf('\n  seedData: [')).matchAll(/^\s{8}id: '(\w+)'/gm)].map((m) => m[1]);
  const present = new Set();
  const buildRow = (head, cc, rowYear, years, months, values) => {
    const items = [], prev = [], unverified = [], provisional = [];
    for (const id of new Set([...values.keys(), ...indicators])) {
      const old = values.get(id);
      const f = data[id]?.[cc];
      const o = official[id]?.[cc];
      const po = prevOnly[id]?.[cc];
      if (old === undefined && !f && !o) continue;
      if (REPLACED.has(id) && !f) continue;
      const count = (tally[id] ??= { sourced: 0, unverified: 0 });
      let sourced = true;
      let period = months.get(id) ?? years.get(id) ?? rowYear;
      let value = old;
      if (f) {
        [value, period] = [f.value, f.period];
        if (f.estimate) provisional.push(id);
        if (f.prev !== undefined) prev.push([id, f.prev, f.prevPeriod]);
      } else if (po && old !== undefined) {
        prev.push([id, po[0], String(po[1])]);
      } else if (o) {
        [value, period] = [o[0], String(o[1])];
        if (o[2] !== null) prev.push([id, o[2], String(o[3])]);
      } else {
        sourced = false;
        unverified.push(id);
      }
      count[sourced ? 'sourced' : 'unverified']++;
      items.push([id, value, period]);
    }
    if (!items.length) return null;
    if (prev.length) prevRows.push(`    ${render(head, prev)} },`);
    const list = (k, ids) => (ids.length ? `${k}: [${ids.map((i) => `'${i}'`).join(', ')}], ` : '');
    return render(head, items, list('provisional', provisional) + list('unverified', unverified));
  };
  let current = src.slice(0, cut).replace(ROW, (_, head, cc, rowYear, yearsRaw, monthsRaw, valuesRaw) => {
    rows++;
    present.add(cc);
    const months = new Map(parse(monthsRaw).map(([k, v]) => [k, v.replaceAll("'", '')]));
    const row = buildRow(head, cc, rowYear, new Map(parse(yearsRaw)), months, new Map(parse(valuesRaw)));
    if (!row) console.log('  removed, nothing left for', cc);
    return row ?? `${GONE}{ values: {}`;
  });
  current = current.split('\n').filter((line) => !line.includes(GONE)).join('\n');
  const expected = (src.slice(src.indexOf('\n  seedData: ['), cut).match(/geoCode:/g) ?? []).length;
  if (rows !== expected) throw new Error(`${file}: ${rows} rows read, ${expected} expected`);

  const added = Object.keys(NAMES).sort()
    .filter((cc) => !present.has(cc))
    .map((cc) => [cc, buildRow(`{ geoCode: '${cc}', geoName: ${NAMES[cc]}, `, cc, '', new Map(), new Map(), new Map())])
    .filter(([, row]) => row);
  if (added.length) {
    const at = current.lastIndexOf('\n  ],');
    current = `${current.slice(0, at)}\n${added.map(([, row]) => `    ${row} },`).join('\n')}${current.slice(at)}`;
    console.log('  added', added.map(([cc]) => cc).join(' '));
  }

  const out = `${current}\n  seedDataPrev: [\n${prevRows.join('\n')}${prevRows.length ? '' : '    // No sourced earlier figures yet'}${src.slice(end)}`;
  console.log(name, rows, 'rows,', prevRows.length, 'with earlier figures', JSON.stringify(tally));
  if (write) fs.writeFileSync(file, out);
}
if (!write) console.log('Dry run: nothing written.');
