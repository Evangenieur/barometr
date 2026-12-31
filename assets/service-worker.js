/**
 * Offline copy of the site, for the installed app only: an ordinary visit never registers it
 * (lib/useInstalledApp.ts). app/sw.js/route.ts puts VERSION, BASE and FILES before this code.
 *
 * The network always comes first for the pages and the data, so that a publication shows at once.
 * The copy of a version is complete or absent, and it replaces the former one in a single step.
 */
const PREFIX = 'barometr-';
const CACHE = PREFIX + VERSION;
const PAGES = [`${BASE}/`, `${BASE}/about/`];
const ALL_SERIES = `${BASE}/history/all.json`;
const DATA = [ALL_SERIES, `${BASE}/geo/world-countries.topo.json`];
/** Their names change with their content */
const STATIC = `${BASE}/_next/static/`;

async function keepCopy() {
  const cache = await caches.open(CACHE);
  const keep = async (url, options) => {
    // Most files of a version were already in the one before
    const known = url.startsWith(STATIC) && await caches.match(url);
    const response = known || await fetch(url, options);
    if (!response.ok || response.redirected) throw new Error(`${response.status} ${url}`);
    await cache.put(url, response);
  };
  try {
    await Promise.all([
      ...[...PAGES, ...DATA].map((url) => keep(url, { cache: 'no-cache' })),
      ...FILES.map((url) => keep(url)),
    ]);
  } catch (error) {
    await caches.delete(CACHE);
    throw error; // the browser tries again at the next opening, and keeps the former version until then
  }
}

async function dropFormerCopies() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(keepCopy().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(dropFormerCopies().then(() => self.clients.claim()));
});

/** What the copy holds for an address, if anything */
async function fromCopy(path, isPage) {
  const cache = await caches.open(CACHE);
  if (isPage) return cache.match(path.endsWith('/') ? path : `${path}/`);
  const exact = await cache.match(path);
  if (exact) return exact;
  // One series: the file of all of them holds it
  const id = path.startsWith(`${BASE}/history/`) && path.slice(`${BASE}/history/`.length).replace(/\.json$/, '');
  const all = id && await cache.match(ALL_SERIES);
  const series = all && (await all.json())[id];
  return series ? Response.json(series) : undefined;
}

async function networkFirst(request, path, isPage) {
  try {
    return await fetch(request);
  } catch (error) {
    const copy = await fromCopy(path, isPage);
    if (copy) return copy;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (pathname.startsWith(STATIC)) {
    event.respondWith(fromCopy(pathname, false).then((copy) => copy || fetch(request)));
  } else if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, pathname, true));
  } else if (pathname.startsWith(`${BASE}/history/`) || pathname.startsWith(`${BASE}/geo/`)) {
    event.respondWith(networkFirst(request, pathname, false));
  }
});
