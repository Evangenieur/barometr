/**
 * Applies official figures (scripts/data/*.json) to the static domain files.
 *
 *   node scripts/apply-official-data.mjs scripts/data/official-2026-12.json          # dry run
 *   node scripts/apply-official-data.mjs scripts/data/official-2026-12.json --write
 *
 * JSON format: { indicatorId: { ISO2: [value, year, previousValue|null, previousYear|null] } }
 *
 * A figure is applied only when its year is at least the row's `dataYear`
 * (except the indicators in ALWAYS_LATEST).
 * Its year is recorded in the row's `years`, so untouched indicators keep theirs.
 * The previous value goes to `seedDataPrev`; with none, the old one is dropped
 * because it comes from another series and would create a false trend.
 */
import fs from 'node:fs';
import path from 'node:path';

const [file, flag] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const root = 'lib/domains';
const report = [];

// Published once a year: the latest edition applies even to rows dated later.
const ALWAYS_LATEST = new Set(['political_stability']);

for (const name of fs.readdirSync(root)) {
  const p = path.join(root, name, 'index.ts');
  if (!fs.existsSync(p)) continue;
  const src = fs.readFileSync(p, 'utf8');
  const cut = src.indexOf('seedDataPrev:');
  if (cut < 0) continue;

  const updated = new Set(); // "CC/indicator" applied to the current rows

  const edit = (text, isPrev) =>
    text.replace(
      /(geoCode: '(\w+)'.*?dataYear: (\d+), )(?:years: \{([^}]*)\}, )?values: \{([^}]*)\}/g,
      (all, head, cc, rowYear, yearsRaw, valuesRaw) => {
        const parse = (s) =>
          (s ?? '').split(',').map((x) => x.trim()).filter(Boolean)
            .map((x) => x.split(':').map((y) => y.trim()));
        const years = new Map(parse(yearsRaw));
        let changed = false;
        const values = [];
        for (const [id, old] of parse(valuesRaw)) {
          const f = data[id]?.[cc];
          if (!isPrev) {
            if (f && (f[1] >= Number(rowYear) || ALWAYS_LATEST.has(id))) {
              updated.add(`${cc}/${id}`);
              report.push({ domain: name, id, cc, old: Number(old), new: f[0], year: f[1] });
              values.push([id, f[0]]);
              if (f[1] !== Number(rowYear)) years.set(id, f[1]);
              changed = true;
            } else values.push([id, old]);
          } else if (updated.has(`${cc}/${id}`)) {
            changed = true;
            if (f[2] !== null) {
              values.push([id, f[2]]);
              if (f[3] !== Number(rowYear)) years.set(id, f[3]);
            }
          } else values.push([id, old]);
        }
        if (!changed) return all;
        const fmt = (e) => e.map(([k, v]) => `${k}: ${v}`).join(', ');
        const y = years.size ? `years: { ${fmt([...years])} }, ` : '';
        return `${head}${y}values: { ${fmt(values)} }`;
      }
    );

  const out = edit(src.slice(0, cut), false) + edit(src.slice(cut), true);
  if (flag === '--write' && out !== src) fs.writeFileSync(p, out);
}

const byInd = Map.groupBy ? Map.groupBy(report, (r) => `${r.domain}/${r.id}`) : report.reduce(
  (m, r) => m.set(`${r.domain}/${r.id}`, [...(m.get(`${r.domain}/${r.id}`) ?? []), r]), new Map());
for (const [k, rows] of byInd) {
  const d = rows.map((r) => Math.abs(r.new - r.old)).sort((a, b) => a - b);
  const top = [...rows].sort((a, b) => Math.abs(b.new - b.old) - Math.abs(a.new - a.old)).slice(0, 5);
  console.log(`${k}: ${rows.length} updated, median |Δ| ${d[d.length >> 1].toFixed(2)}; largest: ` +
    top.map((r) => `${r.cc} ${r.old}→${r.new} (${r.year})`).join(', '));
}
if (flag !== '--write') console.log('Dry run: nothing written.');
