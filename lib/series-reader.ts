/** The past figures, read on the server from the site's own files */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SeriesFile } from '@/lib/history';

const files = new Map<string, SeriesFile>();

/** Each file is read once: the global score asks for the same ones for every country and every year */
export function readSeries(id: string): SeriesFile {
  let file = files.get(id);
  if (!file) {
    file = JSON.parse(readFileSync(join(process.cwd(), `public/history/${id}.json`), 'utf8')) as SeriesFile;
    files.set(id, file);
  }
  return file;
}
