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
const resources = new Set(files.map(file => new URL(file, scope).href));
const cleanup = new URL('.shell-cleanup', scope);
const isOldCache = key => key === 'sch-v1' || (key.startsWith(cachePrefix) && key !== cacheName);

async function prepareShell() {
  const old = (await caches.keys()).filter(isOldCache);
  const cache = await caches.open(cacheName);
  const downloads = await Promise.allSettled(Array.from(resources, async resource => {
    const url = new URL(resource);
    url.searchParams.set('sch-build', BUILD);
    const response = await fetch(url, { cache: 'reload' });
    if (!response.ok) throw new Error(`Could not cache ${url.pathname}`);
    if (resource === entry.href && !(await response.clone().text()).includes(`<meta name="app-build" content="${BUILD}">`)) {
      throw new Error('The app shell and service worker have different builds');
    }
    await cache.put(resource, response);
  }));
  const failed = downloads.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  await cache.put(cleanup, new Response(JSON.stringify(old)));
  return old;
}

self.addEventListener('install', event => {
  // Первая установка активируется сама. В открытом приложении ждём согласия на обновление.
  event.waitUntil(prepareShell());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'sch-build') event.ports[0]?.postMessage(BUILD);
  if (event.data?.type === 'sch-activate' && event.data.version === BUILD) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cleanupList = await caches.match(cleanup, { cacheName });
    // Предыдущая версия приложения могла удалить кеш при переходе на этот worker.
    const old = cleanupList ? await cleanupList.json() : await prepareShell();
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope.href) ||
      url.pathname === new URL('version.txt', scope).pathname) return;

  const appEntry = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === entry.pathname);
  const resource = appEntry ? entry.href : url.href;
  if (!resources.has(resource)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(resource) || fetch(request);
  })());
});
