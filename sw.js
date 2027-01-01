const BUILD = '__BUILD__';
const scope = new URL(self.registration.scope);
const entry = new URL('index.html', scope);
const cachePrefix = `schitalochka-shell:${scope.pathname}:`;
const cacheName = cachePrefix + BUILD;
const files = [
  'assets/year-forest/entrance.webp', 'assets/year-forest/treasure.webp', 'assets/year-forest/clearing.webp',
  'index.html', 'app-update.js', 'tgbk.js', 'assets/vupsen.js', 'manifest.webmanifest', 'privacy.html',
  'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png',
  'pdf.min.js', 'pdf.worker.min.js', 'xlsx.full.min.js',
  'assets/prediction/CormorantGaramond.woff', 'assets/prediction/usual.png', 'assets/prediction/large.png',
  'assets/forecast-icons/cards.png', 'assets/forecast-icons/basket.png',
  'assets/forecast-icons/pouch.png', 'assets/forecast-icons/crystals.png',
  'assets/legacy-backgrounds/cloud.webp',
  'assets/legacy-backgrounds/dusk.webp',
  'assets/legacy-backgrounds/night.webp',
  'assets/legacy-backgrounds/rain.webp',
  'assets/legacy-backgrounds/snow.webp',
  'assets/legacy-backgrounds/space.webp',
  'assets/legacy-backgrounds/sun.webp',
  'assets/glossy/manifest.json',
  'assets/glossy/wardrobe/accessories.json',
  'assets/glossy/wardrobe/bow.webp',
  'assets/glossy/wardrobe/chef.webp',
  'assets/glossy/wardrobe/coin.webp',
  'assets/glossy/wardrobe/crown.webp',
  'assets/glossy/wardrobe/d3.webp',
  'assets/glossy/wardrobe/fit-data.json',
  'assets/glossy/wardrobe/flower.webp',
  'assets/glossy/wardrobe/halo.webp',
  'assets/glossy/wardrobe/heart.webp',
  'assets/glossy/wardrobe/mask.svg',
  'assets/glossy/wardrobe/moon-beret.svg',
  'assets/glossy/wardrobe/cloud-cap.svg',
  'assets/glossy/wardrobe/dragon-cap.svg',
  'assets/glossy/wardrobe/party.webp',
  'assets/glossy/wardrobe/round.webp',
  'assets/glossy/wardrobe/santa.webp',
  'assets/glossy/wardrobe/star.webp',
  'assets/glossy/wardrobe/sun.webp',
  'assets/glossy/wardrobe/top.webp',
  'assets/glossy/wardrobe/wardrobe.js',
  'assets/glossy/wardrobe/early-clothes.js',
  'assets/glossy/wardrobe/witch.webp',
  'assets/glossy/frames/cat/blink.png',
  'assets/glossy/frames/cat/flip.png',
  'assets/glossy/frames/cat/idle.png',
  'assets/glossy/frames/cat/neutral.png',
  'assets/glossy/frames/cat/react.png',
  'assets/glossy/frames/cat/sad.png',
  'assets/glossy/frames/cat/sleep.png',
  'assets/glossy/frames/cat/think.png',
  'assets/glossy/frames/cat/worried.png',
  'assets/glossy/frames/cher/blink.png',
  'assets/glossy/frames/cher/flip.png',
  'assets/glossy/frames/cher/idle.png',
  'assets/glossy/frames/cher/neutral.png',
  'assets/glossy/frames/cher/react.png',
  'assets/glossy/frames/cher/sad.png',
  'assets/glossy/frames/cher/sleep.png',
  'assets/glossy/frames/cher/think.png',
  'assets/glossy/frames/cher/worried.png',
  'assets/glossy/frames/duck/blink.png',
  'assets/glossy/frames/duck/flip.png',
  'assets/glossy/frames/duck/idle.png',
  'assets/glossy/frames/duck/neutral.png',
  'assets/glossy/frames/duck/react.png',
  'assets/glossy/frames/duck/sad.png',
  'assets/glossy/frames/duck/sleep.png',
  'assets/glossy/frames/duck/think.png',
  'assets/glossy/frames/duck/worried.png',
  'assets/glossy/frames/fluff/blink.png',
  'assets/glossy/frames/fluff/flip.png',
  'assets/glossy/frames/fluff/idle.png',
  'assets/glossy/frames/fluff/neutral.png',
  'assets/glossy/frames/fluff/react.png',
  'assets/glossy/frames/fluff/sad.png',
  'assets/glossy/frames/fluff/sleep.png',
  'assets/glossy/frames/fluff/think.png',
  'assets/glossy/frames/fluff/worried.png',
  'assets/glossy/frames/frog/blink.png',
  'assets/glossy/frames/frog/flip.png',
  'assets/glossy/frames/frog/idle.png',
  'assets/glossy/frames/frog/neutral.png',
  'assets/glossy/frames/frog/react.png',
  'assets/glossy/frames/frog/sad.png',
  'assets/glossy/frames/frog/sleep.png',
  'assets/glossy/frames/frog/think.png',
  'assets/glossy/frames/frog/worried.png',
  'assets/glossy/frames/listik/blink.png',
  'assets/glossy/frames/listik/flip.png',
  'assets/glossy/frames/listik/idle.png',
  'assets/glossy/frames/listik/neutral.png',
  'assets/glossy/frames/listik/react.png',
  'assets/glossy/frames/listik/sad.png',
  'assets/glossy/frames/listik/sleep.png',
  'assets/glossy/frames/listik/think.png',
  'assets/glossy/frames/listik/worried.png',
  'assets/glossy/frames/mouse/blink.png',
  'assets/glossy/frames/mouse/flip.png',
  'assets/glossy/frames/mouse/idle.png',
  'assets/glossy/frames/mouse/neutral.png',
  'assets/glossy/frames/mouse/react.png',
  'assets/glossy/frames/mouse/sad.png',
  'assets/glossy/frames/mouse/sleep.png',
  'assets/glossy/frames/mouse/think.png',
  'assets/glossy/frames/mouse/worried.png',
  'assets/glossy/frames/octopus/blink.png',
  'assets/glossy/frames/octopus/flip.png',
  'assets/glossy/frames/octopus/idle.png',
  'assets/glossy/frames/octopus/neutral.png',
  'assets/glossy/frames/octopus/react.png',
  'assets/glossy/frames/octopus/sad.png',
  'assets/glossy/frames/octopus/sleep.png',
  'assets/glossy/frames/octopus/think.png',
  'assets/glossy/frames/octopus/worried.png',
  'assets/glossy/frames/one_eye/blink.png',
  'assets/glossy/frames/one_eye/flip.png',
  'assets/glossy/frames/one_eye/idle.png',
  'assets/glossy/frames/one_eye/neutral.png',
  'assets/glossy/frames/one_eye/react.png',
  'assets/glossy/frames/one_eye/sad.png',
  'assets/glossy/frames/one_eye/sleep.png',
  'assets/glossy/frames/one_eye/think.png',
  'assets/glossy/frames/one_eye/worried.png',
  'assets/glossy/frames/puff/blink.png',
  'assets/glossy/frames/puff/flip.png',
  'assets/glossy/frames/puff/idle.png',
  'assets/glossy/frames/puff/neutral.png',
  'assets/glossy/frames/puff/react.png',
  'assets/glossy/frames/puff/sad.png',
  'assets/glossy/frames/puff/sleep.png',
  'assets/glossy/frames/puff/think.png',
  'assets/glossy/frames/puff/worried.png',
  'assets/glossy/frames/puhlik/blink.png',
  'assets/glossy/frames/puhlik/flip.png',
  'assets/glossy/frames/puhlik/idle.png',
  'assets/glossy/frames/puhlik/neutral.png',
  'assets/glossy/frames/puhlik/react.png',
  'assets/glossy/frames/puhlik/sad.png',
  'assets/glossy/frames/puhlik/sleep.png',
  'assets/glossy/frames/puhlik/think.png',
  'assets/glossy/frames/puhlik/worried.png',
  'assets/glossy/frames/rat/blink.png',
  'assets/glossy/frames/rat/flip.png',
  'assets/glossy/frames/rat/idle.png',
  'assets/glossy/frames/rat/neutral.png',
  'assets/glossy/frames/rat/react.png',
  'assets/glossy/frames/rat/sad.png',
  'assets/glossy/frames/rat/sleep.png',
  'assets/glossy/frames/rat/think.png',
  'assets/glossy/frames/rat/worried.png',
  'assets/glossy/frames/rozhastik/blink.png',
  'assets/glossy/frames/rozhastik/flip.png',
  'assets/glossy/frames/rozhastik/idle.png',
  'assets/glossy/frames/rozhastik/neutral.png',
  'assets/glossy/frames/rozhastik/react.png',
  'assets/glossy/frames/rozhastik/sad.png',
  'assets/glossy/frames/rozhastik/sleep.png',
  'assets/glossy/frames/rozhastik/think.png',
  'assets/glossy/frames/rozhastik/worried.png',
  'assets/glossy/frames/rozhok/blink.png',
  'assets/glossy/frames/rozhok/flip.png',
  'assets/glossy/frames/rozhok/idle.png',
  'assets/glossy/frames/rozhok/neutral.png',
  'assets/glossy/frames/rozhok/react.png',
  'assets/glossy/frames/rozhok/sad.png',
  'assets/glossy/frames/rozhok/sleep.png',
  'assets/glossy/frames/rozhok/think.png',
  'assets/glossy/frames/rozhok/worried.png',
  'assets/glossy/frames/skel/blink.png',
  'assets/glossy/frames/skel/flip.png',
  'assets/glossy/frames/skel/idle.png',
  'assets/glossy/frames/skel/neutral.png',
  'assets/glossy/frames/skel/react.png',
  'assets/glossy/frames/skel/sad.png',
  'assets/glossy/frames/skel/sleep.png',
  'assets/glossy/frames/skel/think.png',
  'assets/glossy/frames/skel/worried.png',
  'assets/glossy/frames/skelf/blink.png',
  'assets/glossy/frames/skelf/flip.png',
  'assets/glossy/frames/skelf/idle.png',
  'assets/glossy/frames/skelf/neutral.png',
  'assets/glossy/frames/skelf/react.png',
  'assets/glossy/frames/skelf/sad.png',
  'assets/glossy/frames/skelf/sleep.png',
  'assets/glossy/frames/skelf/think.png',
  'assets/glossy/frames/skelf/worried.png',
  'assets/glossy/frames/slime/blink.png',
  'assets/glossy/frames/slime/flip.png',
  'assets/glossy/frames/slime/idle.png',
  'assets/glossy/frames/slime/neutral.png',
  'assets/glossy/frames/slime/react.png',
  'assets/glossy/frames/slime/sad.png',
  'assets/glossy/frames/slime/sleep.png',
  'assets/glossy/frames/slime/think.png',
  'assets/glossy/frames/slime/worried.png',
  'assets/glossy/frames/straw/blink.png',
  'assets/glossy/frames/straw/flip.png',
  'assets/glossy/frames/straw/idle.png',
  'assets/glossy/frames/straw/neutral.png',
  'assets/glossy/frames/straw/react.png',
  'assets/glossy/frames/straw/sad.png',
  'assets/glossy/frames/straw/sleep.png',
  'assets/glossy/frames/straw/think.png',
  'assets/glossy/frames/straw/worried.png',
  'assets/glossy/frames/tonguey/blink.png',
  'assets/glossy/frames/tonguey/flip.png',
  'assets/glossy/frames/tonguey/idle.png',
  'assets/glossy/frames/tonguey/neutral.png',
  'assets/glossy/frames/tonguey/react.png',
  'assets/glossy/frames/tonguey/sad.png',
  'assets/glossy/frames/tonguey/sleep.png',
  'assets/glossy/frames/tonguey/think.png',
  'assets/glossy/frames/tonguey/worried.png',
  'assets/glossy/frames/ushastik/blink.png',
  'assets/glossy/frames/ushastik/flip.png',
  'assets/glossy/frames/ushastik/idle.png',
  'assets/glossy/frames/ushastik/neutral.png',
  'assets/glossy/frames/ushastik/react.png',
  'assets/glossy/frames/ushastik/sad.png',
  'assets/glossy/frames/ushastik/sleep.png',
  'assets/glossy/frames/ushastik/think.png',
  'assets/glossy/frames/ushastik/worried.png',
  'assets/magic/backgrounds/clouddream.webp',
  'assets/magic/backgrounds/crystal.webp',
  'assets/magic/backgrounds/forest.webp',
  'assets/magic/backgrounds/kingdom.webp',
  'assets/magic/backgrounds/observatory.webp',
  'assets/magic/backgrounds/picnic.webp',
  'assets/magic/backgrounds/greenhouse.webp',
  'assets/magic/backgrounds/cozy.webp',
  'assets/magic/backgrounds/starvalley.webp',
  'assets/magic/backgrounds/wizard.webp',
  'assets/magic/icons/about.webp',
  'assets/magic/icons/accounts.webp',
  'assets/magic/icons/add.webp',
  'assets/magic/icons/analysis.webp',
  'assets/magic/icons/appearance.webp',
  'assets/magic/icons/backup.webp',
  'assets/magic/icons/beauty.webp',
  'assets/magic/icons/bell.webp',
  'assets/magic/icons/budget.webp',
  'assets/magic/icons/cafe.webp',
  'assets/magic/icons/cards.webp',
  'assets/magic/icons/chest.webp',
  'assets/magic/icons/chestBeauty.webp',
  'assets/magic/icons/chestFund.webp',
  'assets/magic/icons/chestHair.webp',
  'assets/magic/icons/chestMoon.webp',
  'assets/magic/icons/crystal.webp',
  'assets/magic/icons/debts.webp',
  'assets/magic/icons/deposit.webp',
  'assets/magic/icons/erase.webp',
  'assets/magic/icons/expense.webp',
  'assets/magic/icons/export.webp',
  'assets/magic/icons/food.webp',
  'assets/magic/icons/furniture.webp',
  'assets/magic/icons/gift.webp',
  'assets/magic/icons/health.webp',
  'assets/magic/icons/help.webp',
  'assets/magic/icons/history.webp',
  'assets/magic/icons/home.webp',
  'assets/magic/icons/household.webp',
  'assets/magic/icons/housing.webp',
  'assets/magic/icons/import.webp',
  'assets/magic/icons/importExport.webp',
  'assets/magic/icons/income.webp',
  'assets/magic/icons/incomeBag.webp',
  'assets/magic/icons/money.webp',
  'assets/magic/icons/payments.webp',
  'assets/magic/icons/pets.webp',
  'assets/magic/icons/piggy.webp',
  'assets/magic/icons/plan.webp',
  'assets/magic/icons/prediction.webp',
  'assets/magic/icons/settings.webp',
  'assets/magic/icons/sport.webp',
  'assets/magic/icons/sync.webp',
  'assets/magic/icons/tags.webp',
  'assets/magic/icons/transfer.webp',
  'assets/magic/icons/transport.webp',
  'assets/magic/icons/travel.webp',
  'assets/magic/icons/vacation.webp',
  'assets/magic/icons/wallet.webp',
  'assets/magic/icons/withdraw.webp',
  'assets/magic/manifest.json'
];
const resources = new Set(files.map(file => new URL(file, scope).href));
const cleanup = new URL('.shell-cleanup', scope);
const isOldCache = key => key === 'sch-v1' || (key.startsWith(cachePrefix) && key !== cacheName);

async function sha256Hex(buffer) {
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function assertManifest(manifest) {
  if (!manifest || manifest.build !== BUILD || !manifest.files || typeof manifest.files !== 'object') {
    throw new Error('The app shell and service worker have different builds');
  }
  for (const file of files) {
    if (!/^[0-9a-f]{64}$/.test(manifest.files[file] || '')) throw new Error(`Missing hash for ${file}`);
  }
  return manifest;
}

async function loadManifest() {
  const url = new URL('shell-manifest.json', scope);
  url.searchParams.set('sch-build', BUILD);
  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) throw new Error('Could not load shell manifest');
  return assertManifest(await response.json());
}

const fallbackMarker = new URL('.shell-fallback', scope);
let shellReady = false;

async function storeManifest(cache, manifest) {
  await cache.put(new URL('shell-manifest.json', scope), new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/json' },
  }));
}

async function loadStoredManifest(cache) {
  const hit = await cache.match(new URL('shell-manifest.json', scope));
  if (hit) {
    try {
      return assertManifest(await hit.clone().json());
    } catch (_) {
      // Recover only from the manifest of this same BUILD.
    }
  }
  const manifest = await loadManifest();
  await storeManifest(cache, manifest);
  return manifest;
}

async function cachedMatch(resource) {
  for (const key of await caches.keys()) {
    if (key === cacheName) continue;
    if (!(key === 'sch-v1' || key.startsWith(cachePrefix))) continue;
    const hit = await (await caches.open(key)).match(resource);
    if (hit) return hit;
  }
  return null;
}

function hasExpectedBuild(body) {
  return new TextDecoder().decode(body).includes(`<meta name="app-build" content="${BUILD}">`);
}

function fileFromResource(resource) {
  const path = new URL(resource).pathname;
  return path.slice(scope.pathname.length) || 'index.html';
}

async function responseMatches(response, file, expected) {
  const body = await response.clone().arrayBuffer();
  if (await sha256Hex(body) !== expected) return false;
  return file !== 'index.html' || hasExpectedBuild(body);
}

async function putOriginal(cache, resource, response) {
  await cache.put(resource, response.clone());
}

async function fillFile(cache, file, expected) {
  const resource = new URL(file, scope).href;
  const current = await cache.match(resource);
  if (current && await responseMatches(current, file, expected)) return;
  const reused = await cachedMatch(resource);
  if (reused && await responseMatches(reused, file, expected)) {
    await putOriginal(cache, resource, reused);
    return;
  }
  const url = new URL(resource);
  url.searchParams.set('sch-build', BUILD);
  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) throw new Error(`Could not cache ${url.pathname}`);
  if (!await responseMatches(response, file, expected)) {
    throw new Error(file === 'index.html' ? 'The app shell and service worker have different builds' : `Hash mismatch for ${file}`);
  }
  await putOriginal(cache, resource, response);
}

async function verifyShell(cache, manifest) {
  for (const file of files) {
    const hit = await cache.match(new URL(file, scope));
    if (!hit) throw new Error(`Incomplete shell cache for ${file}`);
    if (!await responseMatches(hit, file, manifest.files[file])) {
      throw new Error(`Hash mismatch for ${file}`);
    }
  }
}

async function ensureReady({ restore }) {
  const cache = await caches.open(cacheName);
  const manifest = await loadStoredManifest(cache);
  if (restore) {
    const repairs = await Promise.allSettled(files.map(file => fillFile(cache, file, manifest.files[file])));
    const failed = repairs.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }
  await verifyShell(cache, manifest);
  await storeManifest(cache, manifest);
  shellReady = true;
  return (await caches.keys()).filter(isOldCache);
}

function cacheBuildOf(key) {
  return key.startsWith(cachePrefix) ? key.slice(cachePrefix.length) : '';
}
function hexHash(value) {
  return /^[0-9a-f]{64}$/.test(value || '');
}
async function requiredCachedFiles(cache) {
  // Judge a previous build by its own shell, not by whether a missing asset
  // happens to be listed in its cached manifest. New builds need all 20 frames.
  const hit = await cache.match(entry);
  if (!hit) return files;
  try {
    const html = await hit.clone().text();
    const vupsen = /(?:src|href)=["']assets\/vupsen\.js["']/.test(html);
    const neutral = html.includes('<meta name="pet-neutral-frames" content="1">');
    const yearForest = html.includes('<meta name="year-forest-scenes" content="1">');
    return files.filter(file => (yearForest || !file.startsWith('assets/year-forest/')) && (vupsen || file !== 'assets/vupsen.js') &&
      (neutral || !/^assets\/glossy\/frames\/[^/]+\/neutral\.png$/.test(file)));
  } catch (_) { return files; }
}
async function cacheHasAllFiles(key) {
  const cache = await caches.open(key);
  if (!await cache.match(entry)) return false;
  const expectedBuild = cacheBuildOf(key);
  const required = await requiredCachedFiles(cache);
  const manifestHit = await cache.match(new URL('shell-manifest.json', scope));
  if (manifestHit) {
    let manifest;
    try { manifest = await manifestHit.clone().json(); }
    catch (_) { return false; }
    if (!manifest || typeof manifest !== 'object') return false;
    if (!expectedBuild || manifest.build !== expectedBuild) return false;
    if (!manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) return false;
    const names = Object.keys(manifest.files);
    if (!names.length) return false;
    for (const file of required) {
      if (!hexHash(manifest.files[file])) return false;
      if (!await cache.match(new URL(file, scope))) return false;
    }
    for (const file of names) {
      if (!hexHash(manifest.files[file])) return false;
    }
    return true;
  }
  // Без манифеста обязательность vupsen.js задаёт сохранённый index.html, а не наличие файла.
  for (const file of required) {
    if (!await cache.match(new URL(file, scope))) return false;
  }
  return true;
}

async function findPreviousShell() {
  const keys = (await caches.keys()).filter(isOldCache);
  for (const key of keys.reverse()) {
    if (await cacheHasAllFiles(key)) return key;
  }
  return null;
}

// Persist document-to-shell routing in CacheStorage: a service worker may
// be suspended while both fallback and recovered documents are still open.
let fallbackQueue = Promise.resolve();
function withFallback(fn) {
  const operation = fallbackQueue.then(fn, fn);
  fallbackQueue = operation.catch(() => {});
  return operation;
}

function validPrevious(name) {
  return typeof name === 'string' && name !== cacheName &&
    (name === 'sch-v1' || name.startsWith(cachePrefix));
}

async function writeFallback(state) {
  const cache = await caches.open(cacheName);
  await cache.put(fallbackMarker, new Response(JSON.stringify(state)));
}

async function keepPreviousShell() {
  shellReady = false;
  const previous = await findPreviousShell();
  if (!previous) throw new Error('No complete previous shell');
  await writeFallback({ previous, pins: {} });
  return previous;
}

async function dropPreviousShells() {
  const cache = await caches.open(cacheName);
  await cache.delete(fallbackMarker);
  const old = (await caches.keys()).filter(isOldCache);
  await Promise.all(old.map(key => caches.delete(key)));
}

async function activeFallback() {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(fallbackMarker);
  if (!hit) return null;
  const body = (await hit.text()).trim();
  let state;
  try { state = JSON.parse(body); }
  catch (_) { state = { previous: body, pins: {} }; }
  if (!state || !validPrevious(state.previous)) return null;
  state.pins = Object.assign(Object.create(null), state.pins || {});
  return state;
}

async function routeFallback(event, appEntry) {
  return withFallback(async () => {
    const state = await activeFallback();
    if (!state) return null;
    // On a navigation the resulting document, not the initiating document,
    // owns the response. Persist its routing before returning the HTML.
    const clientId = appEntry ? (event.resultingClientId || event.clientId) : event.clientId;
    if (appEntry) {
      let chosen = 'old';
      try {
        await ensureReady({ restore: true });
        chosen = 'new';
      } catch (_) {}
      if (event.replacesClientId && event.replacesClientId !== clientId) {
        delete state.pins[event.replacesClientId];
      }
      if (clientId) state.pins[clientId] = chosen;
      // Do not infer death from a missing clients.matchAll entry: a navigation
      // may not have committed yet. Keep old pins until replacement is proven.
      const hasOld = Object.values(state.pins).some(pin => pin === 'old');
      if (chosen === 'new' && clientId && !hasOld) await dropPreviousShells();
      else await writeFallback(state);
      return chosen === 'old' ? state.previous : cacheName;
    }
    const chosen = clientId && state.pins[clientId] === 'new' ? 'new' : 'old';
    if (clientId && !state.pins[clientId]) {
      state.pins[clientId] = chosen;
      await writeFallback(state);
    }
    return chosen === 'old' ? state.previous : cacheName;
  });
}

async function serveFromCache(key, resource) {
  return (await caches.open(key)).match(resource);
}

async function serveNewShell(file, resource) {
  const cache = await caches.open(cacheName);
  let expected = '';
  try {
    expected = (await loadStoredManifest(cache)).files[file] || '';
  } catch (_) {}
  const hit = await cache.match(resource);
  if (hit && expected && await responseMatches(hit, file, expected)) return hit;
  if (expected) {
    try {
      const fresh = new URL(resource);
      fresh.searchParams.set('sch-build', BUILD);
      const response = await fetch(fresh, { cache: 'reload' });
      if (response.ok && await responseMatches(response, file, expected)) {
        await putOriginal(cache, resource, response);
        return response;
      }
    } catch (_) {}
  }
  return new Response('Offline shell file unavailable', { status: 503, statusText: 'Shell Mismatch' });
}

async function prepareShell() {
  const cache = await caches.open(cacheName);
  const manifest = await loadManifest();
  await storeManifest(cache, manifest);
  const downloads = await Promise.allSettled(files.map(file => fillFile(cache, file, manifest.files[file])));
  const failed = downloads.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  await verifyShell(cache, manifest);
  shellReady = true;
  const old = (await caches.keys()).filter(isOldCache);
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
    event.waitUntil((async () => {
      try {
        // Marker .shell-cleanup is not proof: waiting cache may have been damaged after install.
        await ensureReady({ restore: true });
        event.ports[0]?.postMessage({ ok: true });
        await self.skipWaiting();
      } catch (_) {
        event.ports[0]?.postMessage({ ok: false });
      }
    })());
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      await ensureReady({ restore: true });
      await dropPreviousShells();
    } catch (_) {
      // Auto-activation can run with a damaged waiting cache and no network.
      // Keep one complete previous shell instead of serving a mixed cache.
      await keepPreviousShell();
    }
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
    const file = fileFromResource(resource);
    const selected = await routeFallback(event, appEntry);
    if (selected && selected !== cacheName) {
      const hit = await serveFromCache(selected, resource);
      if (hit) return hit;
      return new Response('Offline shell file unavailable', { status: 503, statusText: 'Shell Mismatch' });
    }
    if (selected === cacheName) return serveNewShell(file, resource);
    if (!shellReady) {
      try {
        await ensureReady({ restore: true });
      } catch (_) {}
    }
    return serveNewShell(file, resource);
  })());
});
