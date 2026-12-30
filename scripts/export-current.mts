/** Prints the figures now on the site, for fetch-history.mjs:  npx tsx scripts/export-current.mts > /tmp/current.json */
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { getAllDomains } from '@/lib/domains/registry';

const ids = getAllDomains().flatMap((m) => m.definition.indicators.map((i) => i.id));
console.log(JSON.stringify(Object.fromEntries(ids.map((id) => [id, Object.fromEntries(
  AGGREGATE_DATA.filter((a) => a.rawValues[id] !== undefined).map((a) => [a.geoCode, [a.rawValues[id], a.rawMonths[id] ?? a.rawYears[id]]])
)]))));
