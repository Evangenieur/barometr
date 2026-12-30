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
 *
 * `seedDataPrev` is rebuilt from sourced figures only: no source, no trend.
 * The PMI domain is maintained by hand and left alone.
 */
import fs from 'node:fs';
import path from 'node:path';

const write = process.argv.includes('--write');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const { data, prevOnly } = read('scripts/data/verified-2026-12.json');
const official = read('scripts/data/official-2026-12.json');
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
  const current = src.slice(0, cut).replace(ROW, (_, head, cc, rowYear, yearsRaw, monthsRaw, valuesRaw) => {
    rows++;
    const years = new Map(parse(yearsRaw));
    const months = new Map(parse(monthsRaw).map(([k, v]) => [k, v.replaceAll("'", '')]));
    const items = [], prev = [], unverified = [], provisional = [];
    for (const [id, old] of parse(valuesRaw)) {
      const f = data[id]?.[cc];
      const o = official[id]?.[cc];
      const po = prevOnly[id]?.[cc];
      const count = (tally[id] ??= { sourced: 0, unverified: 0 });
      let sourced = true;
      let period = months.get(id) ?? years.get(id) ?? rowYear;
      let value = old;
      if (f) {
        [value, period] = [f.value, f.period];
        if (f.estimate) provisional.push(id);
        if (f.prev !== undefined) prev.push([id, f.prev, f.prevPeriod]);
      } else if (po) {
        prev.push([id, po[0], String(po[1])]);
      } else if (o && o[0] === Number(old)) {
        if (o[2] !== null) prev.push([id, o[2], String(o[3])]);
      } else {
        sourced = false;
        unverified.push(id);
      }
      count[sourced ? 'sourced' : 'unverified']++;
      items.push([id, value, period]);
    }
    if (prev.length) prevRows.push(`    ${render(head, prev)} },`);
    const list = (k, ids) => (ids.length ? `${k}: [${ids.map((i) => `'${i}'`).join(', ')}], ` : '');
    return render(head, items, list('provisional', provisional) + list('unverified', unverified));
  });
  const expected = (src.slice(src.indexOf('\n  seedData: ['), cut).match(/geoCode:/g) ?? []).length;
  if (rows !== expected) throw new Error(`${file}: ${rows} rows read, ${expected} expected`);

  const out = `${current}\n  seedDataPrev: [\n${prevRows.join('\n')}${prevRows.length ? '' : '    // No sourced earlier figures yet'}${src.slice(end)}`;
  console.log(name, rows, 'rows,', prevRows.length, 'with earlier figures', JSON.stringify(tally));
  if (write) fs.writeFileSync(file, out);
}
if (!write) console.log('Dry run: nothing written.');
