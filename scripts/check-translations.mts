/** Lists the texts that a language lacks, or no longer uses. Run: npx tsx scripts/check-translations.mts */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { listInfoTexts, listTexts } from './list-texts.mts';

const places = (text: string) => (text.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort().join();
const CATALOGS = [
  { dir: 'lib/i18n/catalogs', texts: listTexts() },
  { dir: 'lib/info/catalogs', texts: listInfoTexts() },
];
let problems = 0;
const report = (file: string, problem: string, text: string) => { problems++; console.log(`${file}: ${problem}: ${text}`); };

for (const { dir, texts } of CATALOGS) {
  for (const file of readdirSync(join(import.meta.dirname, '..', dir))) {
    const name = `${dir}/${file}`;
    const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '..', name), 'utf8')) as Record<string, string>;
    for (const [english, french] of texts) {
      const text = catalog[english];
      if (!text) report(name, 'missing', `${english} (${french})`);
      else if (places(text) !== places(english)) report(name, 'other {places} or <tags>', english);
    }
    for (const english of Object.keys(catalog)) if (!texts.has(english)) report(name, 'no longer used', english);
  }
}
console.log(problems === 0 ? `${CATALOGS.reduce((n, { texts }) => n + texts.size, 0)} texts, all translated` : `${problems} problems`);
process.exitCode = problems === 0 ? 0 : 1;
