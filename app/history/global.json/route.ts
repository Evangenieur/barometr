import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGlobalSeries } from '@/lib/history';
import type { SeriesFile } from '@/lib/history';

export const dynamic = 'force-static';

/** Written once when the site is built: the browser would need some forty series to work it out */
export function GET() {
  const read = (id: string) => JSON.parse(readFileSync(join(process.cwd(), 'public', 'history', `${id}.json`), 'utf8')) as SeriesFile;
  return Response.json(buildGlobalSeries(read));
}
