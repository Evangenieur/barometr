import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildGlobalSeries } from '@/lib/history';
import type { SeriesFile } from '@/lib/history';

export const dynamic = 'force-static';

/** Every series in one download, for a country's panel: on a phone, one of sixty requests was bound to be lost */
export function GET() {
  const dir = join(process.cwd(), 'public', 'history');
  const names = readdirSync(dir).filter((name) => name.endsWith('.json'));
  const all: Record<string, SeriesFile> = Object.fromEntries(names.map((name) => [name.replace(/\.json$/, ''), JSON.parse(readFileSync(join(dir, name), 'utf8'))]));
  return Response.json({ ...all, global: buildGlobalSeries((id) => all[id]!) });
}
