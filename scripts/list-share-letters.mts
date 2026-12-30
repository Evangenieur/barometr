/** Letters that each language needs in the shared images: its texts, the country names and the dates */
import { AGGREGATE_DATA } from '../lib/aggregate';
import { loadCatalog, translate } from '../lib/i18n/catalog';
import { LOCALES } from '../lib/i18n/locales';
import { countryName } from '../lib/utils/countries';
import { formatPeriod } from '../lib/utils/format';
import { listTexts } from './list-texts.mts';

const letters: Record<string, string> = {};
for (const { id } of LOCALES) {
  await loadCatalog(id);
  const used = [
    ...[...listTexts().keys()].map((english) => translate(english, id) ?? ''),
    ...AGGREGATE_DATA.map((a) => countryName(a.geoCode, a.geoName, id)),
    ...Array.from({ length: 12 }, (_, i) => formatPeriod(`2026-${String(i + 1).padStart(2, '0')}`, id)),
  ].join('');
  letters[id] = [...new Set(used)].sort().join('');
}
console.log(JSON.stringify(letters));
