const BUILD = '__BUILD__';
const scope = new URL(self.registration.scope);
const entry = new URL('index.html', scope);
const cachePrefix = `schitalochka-shell:${scope.pathname}:`;
const cacheName = cachePrefix + BUILD;
const files = [
  'index.html', 'app-update.js', 'tgbk.js', 'manifest.webmanifest', 'privacy.html',
  'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png',
  'pdf.min.js', 'pdf.worker.min.js', 'xlsx.full.min.js',
  'assets/prediction/CormorantGaramond.woff', 'assets/prediction/usual.png', 'assets/prediction/large.png',
  'assets/forecast-icons/cards.png', 'assets/forecast-icons/basket.png',
  'assets/forecast-icons/pouch.png', 'assets/forecast-icons/crystals.png'
];
const resources = new Map(files.map(file => {
  const url = new URL(file, scope);
  const resource = url.href;
  url.searchParams.set('sch-build', BUILD);
  return [resource, url.href];
}));
const cleanup = new URL('.shell-cleanup', scope);
const isOldCache = key => key === 'sch-v1' || (key.startsWith(cachePrefix) && key !== cacheName);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(isOldCache);
    const cache = await caches.open(cacheName);
    await cache.addAll(Array.from(resources.values(), url => new Request(url, { cache: 'reload' })));
    const html = await (await cache.match(resources.get(entry.href))).text();
    if (!html.includes(`<meta name="app-build" content="${BUILD}">`)) {
      throw new Error('The app shell and service worker have different builds');
    }
    await cache.put(cleanup, new Response(JSON.stringify(old)));
    // Первая установка активируется сама. В открытом приложении ждём согласия на обновление.
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'sch-build') event.ports[0]?.postMessage(BUILD);
  if (event.data?.type === 'sch-activate' && event.data.version === BUILD) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const old = await cache.match(cleanup);
    if (old) await Promise.all((await old.json()).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope.href) ||
      url.pathname === new URL('version.txt', scope).pathname) return;

  const appEntry = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === entry.pathname);
  const resource = resources.get(appEntry ? entry.href : url.href);
  if (!resource) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(resource) || fetch(request);
  })());
});
