/**
 * Builds the yearly series behind the map animation, from the same sources as the current figures.
 *
 *   node scripts/fetch-history.mjs current.json           # report only
 *   node scripts/fetch-history.mjs current.json --write
 *   node scripts/fetch-history.mjs current.json --write employment_rate,gini_coefficient   # these only
 *
 * current.json: { indicatorId: { ISO2: [value, period] } }, the figures now on the site
 * (scripts/export-current.mts prints them). Each series is compared with them for the same year:
 * a series that does not match is another measure, and must not be animated.
 *
 * Writes public/history/<indicator>.json (loaded when a map opens) and lib/data/history-index.json.
 * Nothing is interpolated: a year without a published figure stays empty.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const [, , currentFile, flag, only] = process.argv;
const current = JSON.parse(fs.readFileSync(currentFile, 'utf8'));
const THIS_YEAR = new Date().getFullYear();

const run = promisify(execFile);
let oecdQueue = Promise.resolve();
/** curl rather than fetch: the IMF refuses Node's requests. The OECD gets one request at a time. */
async function get(url, type = 'json', headers = {}) {
  const args = ['-sSfL', '--max-time', '90', '--retry', '3', '--retry-delay', '3', '--retry-all-errors',
    ...Object.entries(headers).flatMap(([k, v]) => ['-H', `${k}: ${v}`]), url];
  const call = async () => (await run('curl', args, { maxBuffer: 2 ** 28 })).stdout;
  const pending = url.includes('sdmx.oecd.org') ? (oecdQueue = oecdQueue.catch(() => {}).then(call)) : call();
  const text = await pending;
  return type === 'json' ? JSON.parse(text) : text;
}

// ISO3 → ISO2, from the World Bank; the site's own country list decides what is kept
const wbCountries = (await get('https://api.worldbank.org/v2/country?format=json&per_page=400'))[1];
const ISO2 = Object.fromEntries(wbCountries.map((c) => [c.id, c.iso2Code]));
Object.assign(ISO2, { TWN: 'TW', UVK: 'XK', OWID_KOS: 'XK', KOS: 'XK' });
const SITE = new Set(Object.values(current).flatMap((v) => Object.keys(v)));

/** Rows [ISO2, year, value] */
const csv = (text) => {
  const [head, ...lines] = text.trim().split('\n').map((l) => l.replace(/\r$/, ''));
  const cols = head.split(',');
  const cells = (l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, ''));
  return lines.map((l) => { const c = cells(l); return Object.fromEntries(cols.map((k, i) => [k, c[i]])); });
};
const num = (s) => (s === undefined || s === '' || s === null || Number.isNaN(Number(s)) ? null : Number(s));

/** Rows of one sheet of a workbook, as arrays of cells */
async function sheet(url, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-'));
  const file = path.join(dir, 'book.xlsx');
  try {
    await run('curl', ['-sSfL', '--max-time', '90', '--retry', '3', '-o', file, url]);
    const part = async (p) => (await run('unzip', ['-p', file, p], { maxBuffer: 2 ** 29 })).stdout;
    const id = (await part('xl/workbook.xml')).match(new RegExp(`<sheet [^>]*name="${name}"[^>]*r:id="(\\w+)"`))[1];
    const rels = [...(await part('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]);
    const target = rels.find((r) => r.includes(`Id="${id}"`)).match(/Target="\/?(?:xl\/)?([^"]+)"/)[1];
    const text = (x) => [...x.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join('');
    const strings = [...(await part('xl/sharedStrings.xml')).matchAll(/<si>(.*?)<\/si>/gs)].map((m) => text(m[1]));
    const column = (ref) => [...ref.replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    return [...(await part(`xl/${target}`)).matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) => {
      const out = [];
      for (const [, attrs, body] of row.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
        const v = body?.match(/<v>([^<]*)<\/v>/)?.[1];
        out[column(attrs.match(/r="(\w+)"/)[1])] = attrs.includes('t="s"') ? strings[Number(v)] : v ?? (body ? text(body) : undefined);
      }
      return out;
    });
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

const wb = (code, source = 2) => async () =>
  (await get(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=25000&source=${source}`))[1]
    .map((r) => [r.country.id, Number(r.date), r.value]);
const imf = (code, map = (v) => v) => async () =>
  Object.entries((await get(`https://www.imf.org/external/datamapper/api/v1/${code}`)).values[code])
    .flatMap(([iso3, years]) => Object.entries(years).map(([y, v]) => [ISO2[iso3], Number(y), map(v)]));
const owid = (slug, col, map = (v) => v) => async () =>
  csv(await get(`https://ourworldindata.org/grapher/${slug}.csv?csvType=full&useColumnShortNames=true`, 'text'))
    .map((r) => {
      const v = typeof col === 'function' ? col(r) : num(r[col]);
      return [ISO2[r.code], Number(r.year), v === null ? null : map(v)];
    });
const oecd = (path, keep = () => true) => async () =>
  csv(await get(`https://sdmx.oecd.org/public/rest/data/${path}`, 'text', { Accept: 'application/vnd.sdmx.data+csv; charset=utf-8' }))
    .filter(keep)
    .map((r) => [ISO2[r.REF_AREA], r.TIME_PERIOD, num(r.OBS_VALUE)]);
const dbnomics = (set, dims) => async () => {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const q = `observations=1&limit=1000&offset=${offset}${dims ? `&dimensions=${encodeURIComponent(JSON.stringify(dims))}` : ''}`;
    const { series } = await get(`https://api.db.nomics.world/v22/series/${set}?${q}`);
    for (const s of series.docs) {
      const geo = s.dimensions.country ?? s.dimensions.geo;
      const cc = geo.length === 3 ? ISO2[geo] : { EL: 'GR', UK: 'GB' }[geo] ?? geo;
      s.period.forEach((p, i) => rows.push([cc, Number(p), num(s.value[i])]));
    }
    if (offset + 1000 >= series.num_found) return rows;
  }
};
/** Mean of the months (or quarters) of each year; a year needs all of them */
const yearly = (load, parts = 12) => async () => {
  const acc = new Map();
  for (const [cc, period, v] of await load()) {
    if (v === null) continue;
    const k = `${cc}|${String(period).slice(0, 4)}`;
    acc.set(k, [...(acc.get(k) ?? []), v]);
  }
  return [...acc].filter(([, v]) => v.length === parts)
    .map(([k, v]) => [k.split('|')[0], Number(k.split('|')[1]), v.reduce((a, b) => a + b) / parts]);
};
/** Several series added or averaged: only where all of them have a figure */
const combine = (loads, fn) => async () => {
  const maps = (await Promise.all(loads.map((l) => l())))
    .map((rows) => new Map(rows.filter(([, , v]) => v !== null).map(([c, y, v]) => [`${c}|${y}`, v])));
  return [...maps[0].keys()].filter((k) => maps.every((m) => m.has(k)))
    .map((k) => [k.split('|')[0], Number(k.split('|')[1]), fn(maps.map((m) => m.get(k)))]);
};
/** Share of countries below, as the site does for the governance indicators */
const percentile = (load) => async () => {
  const rows = (await load()).filter(([, , v]) => v !== null);
  const byYear = Map.groupBy(rows, ([, y]) => y);
  return rows.map(([c, y, v]) => {
    const all = byYear.get(y);
    return [c, y, (100 * all.filter((r) => r[2] < v).length) / (all.length - 1)];
  });
};
const smooth10 = (load) => async () => {
  const m = new Map((await load()).filter(([c, , v]) => c && v !== null).map(([c, y, v]) => [`${c}|${y}`, v]));
  return [...m.keys()].flatMap((k) => {
    const [c, y] = [k.split('|')[0], Number(k.split('|')[1])];
    const w = Array.from({ length: 10 }, (_, i) => m.get(`${c}|${y - i}`));
    return w.includes(undefined) ? [] : [[c, y, w.reduce((a, b) => a + b) / 10]];
  });
};

const WB = (code) => ['Banque mondiale', `https://data.worldbank.org/indicator/${code}`, wb(code)];
const IMF = (code, map) => ['FMI', `https://www.imf.org/external/datamapper/${code}@WEO`, imf(code, map)];
const OW = (name, slug, col, map) => [name, `https://ourworldindata.org/grapher/${slug}`, owid(slug, col, map)];
const WGI = (code) => ['Banque mondiale (WGI)', 'https://www.worldbank.org/en/publication/worldwide-governance-indicators', percentile(wb(`GOV_WGI_${code}.EST`, 3))];
const NDG = (set) => ['ND-GAIN', 'https://gain.nd.edu/our-work/country-index/', dbnomics(`ND_GAIN/${set}`)];
const MEAN = 'yearlyMean';

/** indicator: [source, page, loader, note?] */
const SERIES = {
  life_expectancy: WB('SP.DYN.LE00.IN'),
  health_expenditure_gdp: WB('SH.XPD.CHEX.GD.ZS'),
  hospital_beds: WB('SH.MED.BEDS.ZS'),
  uhc_index: OW('OMS', 'universal-health-coverage-index', 'uhc_service_coverage_index__sdg_3_8_1'),
  old_age_dependency: WB('SP.POP.DPND.OL'),
  pension_assets_gdp: ['OCDE', 'https://www.oecd.org/en/topics/pensions.html',
    oecd('OECD.DAF.CM,DSD_FP@DF_FPS,/.A.1000.PT_B1GQ._T._T._T?dimensionAtObservation=AllDimensions')],
  life_satisfaction: OW('World Happiness Report', 'happiness-cantril-ladder', 'cantril_ladder_score'),
  working_hours: OW('Penn World Table, OCDE', 'annual-working-hours-per-worker', 'working_hours_omm'),
  pisa_score: ['OCDE (PISA)', 'https://www.oecd.org/pisa/', combine([
    owid('pisa-test-score-mean-performance-on-the-reading-scale', 'pisa_reading_all_average'),
    owid('pisa-test-score-mean-performance-on-the-mathematics-scale', 'pisa_math_all_average'),
    owid('average-performance-of-15-year-olds-on-the-science-scale', 'pisa_science_all_average'),
  ], (v) => (v[0] + v[1] + v[2]) / 3)],
  higher_education_rate: ['OCDE', 'https://www.oecd.org/en/data/indicators/adult-education-level.html',
    oecd('OECD.EDU.IMEP,DSD_EAG_LSO_EA@DF_LSO_NEAC_DISTR_EA,/._T.Y25T64.ISCED11A_5T8.............?dimensionAtObservation=AllDimensions',
      (r) => r.STATISTICAL_OPERATION === 'OBS' && r.UNIT_MEASURE === 'PT_POP_SEX_AGE')],
  r_and_d_gdp_share: WB('GB.XPD.RSDV.GD.ZS'),
  literacy_rate: WB('SE.ADT.LITR.ZS'),
  fertility_rate: WB('SP.DYN.TFRT.IN'),
  median_age: OW('ONU', 'median-age', 'median_age__sex_all__age_all__variant_estimates'),
  urbanization_rate: WB('SP.URB.TOTL.IN.ZS'),
  population_growth: WB('SP.POP.GROW'),
  internet_access: WB('IT.NET.USER.ZS'),
  logistics_performance: WB('LP.LPI.OVRL.XQ'),
  electricity_access: WB('EG.ELC.ACCS.ZS'),
  road_deaths: WB('SH.STA.TRAF.P5'),
  women_parliament: WB('SG.GEN.PARL.ZS'),
  gender_wage_gap: ['OCDE', 'https://www.oecd.org/en/data/indicators/gender-wage-gap.html',
    oecd('OECD.ELS.SAE,DSD_EARNINGS@GENDER_WAGE_GAP,/all?dimensionAtObservation=AllDimensions',
      (r) => r.AGGREGATION_OPERATION === 'MEDIAN' && r.MEASURE === 'GWP' && r.SEX === '_T')],
  gii_index: OW('PNUD', 'gender-inequality-index-from-the-human-development-report', 'gii'),
  digital_skills: ['Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/isoc_sk_dskl_i21/default/table',
    dbnomics('Eurostat/isoc_sk_dskl_i21', { ind_type: ['IND_TOTAL'], indic_is: ['I_DSK2_BAB'], unit: ['PC_IND'] })],
  cci_index: ['OCDE', 'https://www.oecd.org/en/data/indicators/consumer-confidence-index-cci.html',
    yearly(oecd('OECD.SDD.STES,DSD_STES@DF_CLI,/.M.CCICP.......?dimensionAtObservation=AllDimensions')), MEAN],
  consumer_spending_growth: WB('NE.CON.PRVT.KD.ZG'),
  housing_cost_ratio: ['Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_lvho08a/default/table',
    dbnomics('Eurostat/ilc_lvho08a', { incgrp: ['TOTAL'], age: ['TOTAL'], sex: ['T'] })],
  energy_poverty_rate: ['Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_mdes01/default/table',
    dbnomics('Eurostat/ilc_mdes01', { incgrp: ['TOTAL'], hhtyp: ['TOTAL'] })],
  gini_coefficient: WB('SI.POV.GINI'),
  median_income: OW('Banque mondiale', 'daily-median-income', 'median__ppp_version_2021__welfare_type_income_or_consumption__period_day__table_income_or_consumption_consolidated__survey_comparability_no_spells'),
  public_debt_gdp: IMF('GGXWDG_NGDP'),
  budget_balance_gdp: IMF('GGXCNL_NGDP'),
  public_expenditure_gdp: ['FMI', 'https://www.imf.org/external/datamapper/G_X_G01_GDP_PT@FM', imf('G_X_G01_GDP_PT')],
  tax_burden_gdp: ['OCDE', 'https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html',
    oecd('OECD.CTP.TPS,DSD_REV_COMP_GLOBAL@DF_RSGLOBAL,/.TAX_REV.S13._T._T.PT_B1GQ.A?dimensionAtObservation=AllDimensions',
      (r) => Number(r.OBS_VALUE) > 0)],
  gdp_per_capita: ['Banque mondiale', 'https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.CD',
    async () => (await wb('NY.GDP.PCAP.PP.CD')()).map(([c, y, v]) => [c, y, v === null ? null : v / 1000]), 'currentPrices'],
  employment_rate: WB('SL.EMP.TOTL.SP.ZS'),
  unemployment_rate: WB('SL.UEM.TOTL.ZS'),
  // Left out: over 20 points away from the IMF's figure for the same year (Burundi 2025: 47.8 / 12.9)
  national_savings_gdp: ['Banque mondiale', 'https://data.worldbank.org/indicator/NY.GNS.ICTR.ZS',
    async () => (await wb('NY.GNS.ICTR.ZS')()).filter(([c]) => !['BI', 'GN', 'KG'].includes(c))],
  services_share: WB('NV.SRV.TOTL.ZS'),
  manufacturing_share: WB('NV.IND.MANF.ZS'),
  energy_import_dependence: ['Banque mondiale', 'https://data.worldbank.org/indicator/EG.IMP.CONS.ZS',
    async () => (await wb('EG.IMP.CONS.ZS')()).map(([c, y, v]) => [c, y, v === null ? null : Math.max(0, v)])],
  food_insecurity: WB('SN.ITK.MSFI.ZS'),
  commodity_export_ratio: ['Banque mondiale', 'https://data.worldbank.org/indicator/TX.VAL.FUEL.ZS.UN',
    combine([wb('TX.VAL.FUEL.ZS.UN'), wb('TX.VAL.MMTL.ZS.UN'), wb('TX.VAL.AGRI.ZS.UN')], (v) => v[0] + v[1] + v[2])],
  fiscal_space_index: ['Banque mondiale', 'https://www.worldbank.org/en/research/brief/fiscal-space', async () => {
    const [head, ...rows] = await sheet('https://www.worldbank.org/content/dam/theworldbankgroupasset/document/2026/fiscal-space-database/Fiscal-space-data.xlsx', 'sovrate');
    return rows.flatMap((r) => head.flatMap((h, i) => (/^\d{4}$/.test(h) ? [[ISO2[r[0]], Number(h), num(r[i])]] : [])));
  }],
  wui_index: ['Ahir, Bloom et Furceri (WUI)', 'https://worlduncertaintyindex.com/data/', yearly(async () => {
    const [head, ...rows] = await sheet('https://worlduncertaintyindex.com/wp-content/uploads/2026/10/WUI_Data.xlsx', 'T2');
    return rows.flatMap((r) => head.slice(1).map((iso3, i) => [ISO2[iso3], r[0], num(r[i + 1])]));
  }, 4), MEAN],
  epu_index: ['Baker, Bloom et Davis', 'https://www.policyuncertainty.com/all_country_data.html',
    yearly(async () => csv(await get('https://raw.githubusercontent.com/datasets/economic-policy-uncertainty/main/data/countries.csv', 'text'))
      .map((r) => [ISO2[r.country_code], r.month, num(r.index)])), MEAN],
  gpr_index: ['Caldara et Iacoviello', 'https://www.matteoiacoviello.com/gpr.htm',
    yearly(async () => csv(await get('https://raw.githubusercontent.com/datasets/geopolitical-risk-index/main/data/countries.csv', 'text'))
      .map((r) => [ISO2[r.country_code], r.month, num(r.share_recent)])), MEAN],
  cpi_annual: IMF('PCPIPCH'),
  food_inflation: ['OCDE', 'https://www.oecd.org/en/data/indicators/inflation-cpi.html',
    oecd('OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,/.A.N.CPI.PA.CP01.N.GY?dimensionAtObservation=AllDimensions'), MEAN],
  cpi_score: OW('Transparency International', 'ti-corruption-perception-index', 'cpi_score'),
  homicide_rate: WB('VC.IHR.PSRC.P5'),
  rule_of_law: WGI('RL'),
  political_stability: WGI('PV'),
  conflict_death_rate: OW('UCDP', 'death-rate-in-armed-conflicts-by-type-and-country', (r) => {
    const v = Object.entries(r).filter(([k]) => k.startsWith('number_deaths_ongoing')).map(([, x]) => num(x));
    return v.every((x) => x === null) ? null : v.reduce((a, b) => a + (b ?? 0), 0);
  }),
  freedom_score: OW('Freedom House', 'freedom-score-fh', 'total_score'),
  co2_per_capita: WB('EN.GHG.CO2.PC.CE.AR5'),
  renewables_share: OW('Ember, Energy Institute', 'share-electricity-renewables', 'renewable_share_of_electricity__pct'),
  forest_coverage: WB('AG.LND.FRST.ZS'),
  pm25_exposure: WB('EN.ATM.PM25.MC.M3'),
  safe_water_access: WB('SH.H2O.SMDW.ZS'),
  water_stress: WB('ER.H2O.FWST.ZS'),
  red_list_index: OW('UICN', 'red-list-index', '_15_5_1__er_rsk_lst'),
  protected_areas: WB('ER.LND.PTLD.ZS'),
  nd_gain_readiness: NDG('readiness'),
  climate_vulnerability: NDG('vulnerability'),
  natural_disaster_deaths: ['IHME', 'https://ourworldindata.org/grapher/death-rate-from-natural-disasters',
    smooth10(owid('death-rate-from-natural-disasters', 'death_rate100k__age_group_allages__sex_both_sexes__cause_natural_disasters', (v) => v * 10)), 'tenYearMean'],
};

const compact = (v) => Number(v.toPrecision(4));
const wanted = only?.split(',') ?? Object.keys(SERIES);
const index = only ? JSON.parse(fs.readFileSync('lib/data/history-index.json', 'utf8')) : {};

const results = await Promise.all(Object.entries(SERIES).filter(([id]) => wanted.includes(id)).map(async ([id, [source, url, load, note]]) => {
  try { return { id, source, url, note, rows: await load() }; } catch (error) { return { id, error }; }
}));

for (const { id, source, url, note, rows, error } of results) {
  if (error) { console.log(id.padEnd(26), 'FAILED', error.message); continue; }
  const now = current[id];
  const last = Math.max(...Object.values(now).map(([, p]) => Number(String(p).slice(0, 4))));
  const values = new Map(); // ISO2 → Map(year → value)
  for (const [cc, y, v] of rows) {
    const year = Number(y);
    if (!SITE.has(cc) || v === null || !Number.isFinite(v) || year > last || year > THIS_YEAR) continue;
    if (!values.has(cc)) values.set(cc, new Map());
    values.get(cc).set(year, v);
  }
  let same = 0;
  const differ = [];
  for (const [cc, [v, p]] of Object.entries(now)) {
    if (String(p).length > 4) continue; // a month cannot be compared with a year
    const w = values.get(cc)?.get(Number(p));
    if (w === undefined) continue;
    if (Math.abs(w - v) <= Math.max(0.06, Math.abs(v) * 0.03)) same++;
    else differ.push(`${cc} ${p}: ${v} / ${compact(w)}`);
  }

  // A missing year keeps the last figure for as long as the current map does (3 years at least)
  const hold = Math.max(3, last - Math.min(...Object.values(now).map(([, p]) => Number(String(p).slice(0, 4)))));
  const years = [...new Set([...values.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  const shown = (y) => [...values.values()].filter((m) => [...m.keys()].some((k) => k <= y && y - k <= hold)).length;
  const total = Object.keys(now).length;
  const from = years.find((y) => shown(y) >= total / 3);
  console.log(id.padEnd(26), `same ${same} differ ${differ.length} / ${total}`.padEnd(30),
    `first ${years[0]} (${shown(years[0])}), from ${from} (${shown(from)}) to ${last}, ${years.filter((y) => y >= from).length} years, hold ${hold}`, differ.slice(0, 4).join('; '));

  const kept = years.filter((y) => y >= from - hold);
  if (flag === '--write') {
    fs.mkdirSync('public/history', { recursive: true });
    const out = Object.fromEntries([...values].sort(([a], [b]) => a.localeCompare(b))
      .map(([cc, m]) => [cc, kept.map((y) => (m.has(y) ? compact(m.get(y)) : null))])
      .filter(([, v]) => v.some((x) => x !== null)));
    fs.writeFileSync(`public/history/${id}.json`, JSON.stringify({ years: kept, values: out }));
  }
  index[id] = { from, to: last, hold, source, url, ...(note ? { note } : {}) };
}
if (flag === '--write') {
  fs.writeFileSync('lib/data/history-index.json', `${JSON.stringify(index, null, 1)}\n`);
}
