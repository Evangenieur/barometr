import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';

export const dynamic = 'force-static';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/**
 * The service worker of the installed app: assets/service-worker.js, with the list of the files of this build.
 * Written during the build, once these files exist. A new list, code or data makes a new version.
 */
export function GET() {
  const root = process.cwd();
  const read = (...path: string[]) => readFileSync(join(root, ...path));
  const files = readdirSync(join(root, '.next', 'static'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(js|css|woff2?)$/.test(entry.name))
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name).slice(join(root, '.next').length + 1).split(sep).join('/'))
    .map((path) => `${BASE_PATH}/_next/${path}`)
    .sort();
  const code = read('assets', 'service-worker.js').toString();

  const hash = createHash('sha256').update(code).update(files.join());
  hash.update(read('public', 'geo', 'world-countries.topo.json'));
  for (const name of readdirSync(join(root, 'public', 'history')).sort()) hash.update(read('public', 'history', name));

  const constants = Object.entries({ VERSION: hash.digest('hex').slice(0, 16), BASE: BASE_PATH, FILES: files })
    .map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`);
  return new Response([...constants, code].join('\n'), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  });
}
