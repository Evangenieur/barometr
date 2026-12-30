/** Lists the texts that a language lacks, or no longer uses. Run: npx tsx scripts/check-translations.mts */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { listTexts } from './list-texts.mts';

const DIR = join(import.meta.dirname, '../lib/i18n/catalogs');
const places = (text: string) => (text.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort().join();
const texts = listTexts();
let problems = 0;
const report = (file: string, problem: string, text: string) => { problems++; console.log(`${file}: ${problem}: ${text}`); };

for (const file of readdirSync(DIR)) {
  const catalog = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, string>;
  for (const [english, french] of texts) {
    const text = catalog[english];
    if (!text) report(file, 'missing', `${english} (${french})`);
    else if (places(text) !== places(english)) report(file, 'other {places} or <tags>', english);
  }
  for (const english of Object.keys(catalog)) if (!texts.has(english)) report(file, 'no longer used', english);
}
console.log(problems === 0 ? `${texts.size} texts, all translated` : `${problems} problems`);
process.exitCode = problems === 0 ? 0 : 1;
