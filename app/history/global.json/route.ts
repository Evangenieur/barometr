import { buildGlobalSeries } from '@/lib/history';
import { readSeries } from '@/lib/series-reader';

export const dynamic = 'force-static';

/** Written once when the site is built: the browser would need some forty series to work it out */
export function GET() {
  return Response.json(buildGlobalSeries(readSeries));
}
