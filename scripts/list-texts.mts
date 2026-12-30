/** Every text of the site as [English, French], without the country names, which come from the browser */
import { DOMAIN_GROUPS, getAllDomains, getDomain } from '../lib/domains/registry';
import historyIndex from '../lib/data/history-index.json';
import { sourceRecord } from '../lib/history';
import { OUTLOOK_SOURCES, OUTLOOK_YEARS, outlookDomainId } from '../lib/outlook';
import { WEATHER_CONFIG } from '../lib/scoring';
import { UI_LABELS } from '../lib/utils/i18n';
import { ABOUT_TEXT, CREDITS } from '../lib/about';
import { INDICATOR_NOTES, OUTLOOK_TEXTS, PUBLISHER_NAMES } from '../lib/info/notes';
import { INFO_TEXT } from '../lib/info/text';

export function listTexts(): Map<string, string> {
  const texts = new Map<string, string>();
  const add = (record: Record<string, string> | undefined) => {
    if (record?.en) texts.set(record.en, texts.get(record.en) ?? record.fr ?? '');
  };
  Object.values(UI_LABELS).forEach(add);
  Object.values(ABOUT_TEXT).forEach(add);
  CREDITS.forEach(({ name }) => add(name));
  Object.values(WEATHER_CONFIG).forEach(({ label }) => add(label));
  DOMAIN_GROUPS.forEach(({ label }) => add(label));
  Object.values(historyIndex).forEach(({ source }) => add(sourceRecord(source)));
  OUTLOOK_SOURCES.forEach(({ label }) => add(label));
  for (const { definition } of [...getAllDomains(), ...OUTLOOK_YEARS.map(({ year }) => getDomain(outlookDomainId(year))!)]) {
    add(definition.label);
    add(definition.description);
    for (const { label, description, unitLabel } of definition.indicators) [label, description, unitLabel].forEach(add);
  }
  return texts;
}

/** Same, for the information panel: its catalogs are in lib/info/catalogs and hold only what the main ones lack */
export function listInfoTexts(): Map<string, string> {
  const main = listTexts();
  const texts = [...Object.values(INFO_TEXT), ...Object.values(INDICATOR_NOTES), ...OUTLOOK_TEXTS, ...PUBLISHER_NAMES] as Array<Record<string, string>>;
  return new Map(texts.filter(({ en }) => en && !main.has(en)).map(({ en, fr }) => [en!, fr ?? '']));
}
