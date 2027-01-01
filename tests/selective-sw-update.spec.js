const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CURRENT = 'a'.repeat(40);
const NEXT = 'b'.repeat(40);
const root = path.join(__dirname, '..');
const legacySw = fsSync.readFileSync(path.join(__dirname, 'fixtures/legacy-shell-sw.js'), 'utf8');
const forestMarker = '<meta name="year-forest-scenes" content="1">';
const neutralMarker = '<meta name="pet-neutral-frames" content="1">';
const shellFiles = (() => {
  const sw = fsSync.readFileSync(path.join(root, 'sw.js'), 'utf8');
  return [...sw.split('const files = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map(match => match[1]);
})();

const forestFiles = shellFiles.filter(file => file.startsWith('assets/year-forest/'));
const neutralFiles = shellFiles.filter(file => file.endsWith('/neutral.png'));

function intendedFile(file, build, extras = {}) {
  return publishedFile(file, build, { ...extras, corruptNetwork: null });
}

async function publishedFile(file, build, extras = {}) {
  if (file === 'sw.js' && extras.legacy) {
    return Buffer.from(legacySw.replace('__BUILD__', build));
  }
  let body = file === 'version.txt' ? Buffer.from(build) : await fs.readFile(path.join(root, file));
  if (file === 'index.html' || file === 'sw.js') body = Buffer.from(body.toString().replace('__BUILD__', build));
  if (file === 'index.html' && extras.legacy) {
    body = Buffer.from(body.toString().replace(neutralMarker, '').replace(forestMarker, '').replace(/\s*<script src="assets\/vupsen\.js"><\/script>/, ''));
  }
  if (file === 'assets/glossy/manifest.json' && extras.legacy) {
    const pets=JSON.parse(body);
    for(const pet of Object.values(pets)) delete pet.frames.neutral;
    body=Buffer.from(JSON.stringify(pets,null,2)+'\n');
  }
  if (extras.changeTgbk && file === 'tgbk.js') body = Buffer.from(`${body}\n// changed asset ${build}`);
  if (extras.changeAppUpdate && file === 'app-update.js') body = Buffer.from(`${body}\n// changed update ${build}`);
  if (extras.deleteFile && file === extras.deleteFile) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
  if (extras.corruptNetwork && file === extras.corruptNetwork) body = Buffer.from(`${body}\n// corrupt-network`);
  return Buffer.from(body);
}

async function publishedManifest(build, extras = {}) {
  const files = {};
  for (const file of shellFiles) {
    if(extras.legacy && (forestFiles.includes(file)||neutralFiles.includes(file)||file==='assets/vupsen.js')) continue;
    files[file] = crypto.createHash('sha256').update(await intendedFile(file, build, extras)).digest('hex');
  }
  return { build, files };
}

function startFixture(state) {
  const types = {
    '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json',
    '.txt': 'text/plain', '.webmanifest': 'application/manifest+json',
  };
  let manifestCache;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith('/schitalochka/')) return res.writeHead(404).end();
    const file = url.pathname.slice('/schitalochka/'.length) || 'index.html';
    const extras = { ...(state.extras || {}), legacy: !!state.legacy };
    try {
      if (state.offline) {
        state.log.push({ file, build: url.searchParams.get('sch-build'), status: 503 });
        return res.writeHead(503).end('offline');
      }
      if (extras.failFile && file === extras.failFile) {
        state.log.push({ file, build: url.searchParams.get('sch-build'), status: 500 });
        return res.writeHead(500).end('fail');
      }
      let body;
      if (file === 'shell-manifest.json') {
        const key = JSON.stringify({ build: state.build, extras: { ...extras, legacy: false } });
        if (!manifestCache || manifestCache.key !== key) {
          manifestCache = { key, body: Buffer.from(JSON.stringify(await publishedManifest(state.build, extras))) };
        }
        body = manifestCache.body;
      } else {
        body = await publishedFile(file, state.build, extras);
      }
      if (extras.delayMs && url.searchParams.get('sch-build')) {
        await new Promise(resolve => setTimeout(resolve, extras.delayMs));
      }
      state.log.push({
        file, bytes: body.length, build: url.searchParams.get('sch-build'),
        status: 200,
      });
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(body);
    } catch (_) {
      res.writeHead(404).end();
    }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function seed(page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('podkopka-v1')) return;
    localStorage.setItem('podkopka-v1', JSON.stringify({
      v: 1, onb: 1, setup: 1, demo: false, start: 8500, manual: 500,
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 8500 }],
      entries: [{ id: 'e1', type: 'e', date: '2025-11-18', note: 'Книга', amt: 480, cat: 'other', acc: 'a1' }],
    }));
  });
}

async function waitReady(page) {
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

async function updateToWaiting(page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
  });
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
}

async function activateWaiting(page, version) {
  return page.evaluate(async next => {
    const reg = await navigator.serviceWorker.getRegistration();
    const worker = reg.waiting;
    if (!worker) throw new Error('No waiting worker');
    const channel = new MessageChannel();
    const result = new Promise(resolve => { channel.port1.onmessage = event => resolve(event.data); });
    worker.postMessage({ type: 'sch-activate', version: next }, [channel.port2]);
    return result;
  }, version);
}

function swDownloads(log, build) {
  return log.filter(row => row.build === build && row.file !== 'shell-manifest.json');
}

async function offlineShell(page) {
  return page.evaluate(async files => {
    const build = document.querySelector('meta[name=app-build]').content;
    const cache = await caches.open(`schitalochka-shell:/schitalochka/:${build}`);
    const rows = [];
    for (const file of files) {
      const response = await fetch(file);
      const body = await response.arrayBuffer();
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))]
        .map(byte => byte.toString(16).padStart(2, '0')).join('');
      const cached = await cache.match(new URL(file, location.href));
      rows.push({ file, ok: response.ok, status: response.status, hash, cached: !!cached });
    }
    return rows;
  }, shellFiles);
}

test.describe('выборочное обновление оболочки', () => {
  test.use({ serviceWorkers: 'allow' });
  test.setTimeout(120000);

  test('генератор манифеста после подстановки BUILD хеширует опубликованные файлы', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sch-manifest-'));
    try {
      for (const file of ['sw.js', ...shellFiles]) {
        await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
        await fs.copyFile(path.join(root, file), path.join(dir, file));
      }
      for (const file of ['index.html', 'sw.js']) {
        const full = path.join(dir, file);
        await fs.writeFile(full, (await fs.readFile(full, 'utf8')).replaceAll('__BUILD__', NEXT));
      }
      execFileSync('python3', [path.join(root, '.github/write-shell-manifest.py'), dir], { encoding: 'utf8' });
      const manifest = JSON.parse(await fs.readFile(path.join(dir, 'shell-manifest.json'), 'utf8'));
      expect(manifest.build).toBe(NEXT);
      expect(Object.keys(manifest.files)).toHaveLength(296);
      for (const file of shellFiles) {
        const hash = crypto.createHash('sha256').update(await fs.readFile(path.join(dir, file))).digest('hex');
        expect(manifest.files[file], file).toBe(hash);
      }
      expect((await fs.readFile(path.join(dir, 'index.html'), 'utf8')).includes(`content="${NEXT}"`)).toBe(true);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  test('маленькое обновление качает только изменившиеся файлы и сохраняет данные', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      const cold = swDownloads(state.log, CURRENT);
      expect(cold).toHaveLength(296);

      state.log = [];
      state.build = NEXT;
      await updateToWaiting(page);
      const update = swDownloads(state.log, NEXT);
      expect(update.map(row => row.file).sort()).toEqual(['index.html']);
      expect(update.reduce((n, row) => n + row.bytes, 0)).toBeLessThan(2_000_000);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries.length)).toBe(1);

      expect(await activateWaiting(page, NEXT)).toEqual({ ok: true });
      await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')).toContain('sw.js');
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      const manifest = await publishedManifest(NEXT);
      const rows = await offlineShell(page);
      expect(rows).toHaveLength(296);
      expect(rows.every(row => row.ok && row.cached && row.hash === manifest.files[row.file])).toBe(true);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
    } finally {
      await context.setOffline(false);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('старый SW обновляется новым, а не повторной установкой той же схемы', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [], legacy: true };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      expect(await page.evaluate(async () => {
        const keys = await caches.keys();
        return keys.some(key => key.startsWith('schitalochka-shell:'));
      })).toBe(true);
      expect(swDownloads(state.log, CURRENT)).toHaveLength(272);

      state.legacy = false;
      state.build = NEXT;
      state.log = [];
      await updateToWaiting(page);
      const update = swDownloads(state.log, NEXT);
      const expectedDownloads = [...forestFiles, ...neutralFiles, 'assets/glossy/manifest.json', 'assets/vupsen.js', 'index.html'].sort();
      expect(neutralFiles).toHaveLength(20);
      expect(update.map(row => row.file).sort()).toEqual(expectedDownloads);
      const expectedSizes = await Promise.all(expectedDownloads.map(async f => (await publishedFile(f, NEXT)).length));
      expect(update.reduce((n, row) => n + row.bytes, 0)).toBe(expectedSizes.reduce((a,b)=>a+b,0));

      const waitingState = await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        await cache.delete(new URL('index.html', location.href));
        return {
          cleanup: !!(await cache.match(new URL('.shell-cleanup', location.href))),
          index: !!(await cache.match(new URL('index.html', location.href))),
        };
      }, NEXT);
      expect(waitingState).toEqual({ cleanup: true, index: false });

      await context.setOffline(true);
      state.offline = true;
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: false });
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await page.evaluate(async current => (await caches.keys()).includes(`schitalochka-shell:/schitalochka/:${current}`), CURRENT)).toBe(true);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();

      await context.setOffline(false);
      state.offline = false;
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: true });
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries.length)).toBe(1);
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('изменение и пропуск файла в кеше скачивает только нужное', async ({ page }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);

      await page.evaluate(async () => {
        const name = (await caches.keys()).find(key => key.startsWith('schitalochka-shell:'));
        const cache = await caches.open(name);
        await cache.delete(new URL('tgbk.js', location.href));
        await cache.put(new URL('app-update.js', location.href), new Response('broken-cache'));
      });

      state.log = [];
      state.build = NEXT;
      state.extras = { changeTgbk: true };
      await updateToWaiting(page);
      const files = [...new Set(swDownloads(state.log, NEXT).map(row => row.file))].sort();
      expect(files).toEqual(['app-update.js', 'index.html', 'tgbk.js']);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('сетевой файл с чужим хешем отвергается при неизменном манифесте', async ({ page }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);

      state.build = NEXT;
      state.extras = { changeTgbk: true, corruptNetwork: 'tgbk.js' };
      const honest = await publishedManifest(NEXT, { changeTgbk: true });
      const served = crypto.createHash('sha256')
        .update(await publishedFile('tgbk.js', NEXT, state.extras)).digest('hex');
      expect(served).not.toBe(honest.files['tgbk.js']);

      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg.update();
      });
      await expect.poll(() => page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return !!(reg.installing || reg.waiting);
      })).toBe(false);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(false);
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('повреждённый waiting-файл после install не активирует новую сборку офлайн', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      state.build = NEXT;
      await updateToWaiting(page);

      await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        await cache.delete(new URL('index.html', location.href));
        await cache.put(new URL('tgbk.js', location.href), new Response('broken-waiting'));
      }, NEXT);

      await context.setOffline(true);
      state.offline = true;
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: false });
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      expect(await page.evaluate(async current => (await caches.keys()).includes(`schitalochka-shell:/schitalochka/:${current}`), CURRENT)).toBe(true);

      await context.setOffline(false);
      state.offline = false;
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: true });
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('ошибка загрузки, повтор, медленная сеть и две вкладки не смешивают версии', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);

      const other = await context.newPage();
      await other.goto(url);
      await waitReady(other);

      state.build = NEXT;
      state.extras = { failFile: 'tgbk.js', changeTgbk: true };
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg.update();
      });
      await expect.poll(() => page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return !!(reg.installing || reg.waiting);
      })).toBe(false);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await other.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);

      state.extras = { changeTgbk: true, delayMs: 30 };
      await updateToWaiting(page);
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).text())).not.toContain(`changed asset ${NEXT}`);
      expect(await other.evaluate(async () => (await fetch('tgbk.js')).text())).not.toContain(`changed asset ${NEXT}`);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);

      await page.locator('.tabs .plus').click();
      await page.locator('#f_amt').fill('1200');
      await page.locator('#f_note').fill('Такси');
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: true });
      await expect(page.locator('#f_amt')).toHaveValue('1200');
      await expect(page.locator('#f_note')).toHaveValue('Такси');
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(other.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);

      await page.reload();
      await other.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await expect(other.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).text())).toContain(`changed asset ${NEXT}`);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries.length)).toBe(1);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('активный кеш без файла не отдаёт чужую сборку с сети', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      await page.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        await cache.delete(new URL('tgbk.js', location.href));
      }, CURRENT);
      state.build = NEXT;
      state.extras = { changeTgbk: true };
      const missing = await page.evaluate(async () => {
        const response = await fetch('tgbk.js');
        return { ok: response.ok, status: response.status, text: await response.text() };
      });
      expect(missing.ok).toBe(false);
      expect(missing.text).not.toContain(`changed asset ${NEXT}`);
      await context.setOffline(true);
      const offline = await page.evaluate(async () => (await fetch('tgbk.js')).status);
      expect(offline).toBe(503);
    } finally {
      await context.setOffline(false);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('auto-activation с дырявым waiting-кэшем оставляет полный предыдущий shell', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [], legacy: true };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);

      state.legacy = false;
      state.build = NEXT;
      state.extras = { changeAppUpdate: true };
      await updateToWaiting(page);
      await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        await cache.delete(new URL('index.html', location.href));
        if (!await cache.match(new URL('.shell-cleanup', location.href))) throw new Error('cleanup marker missing');
      }, NEXT);

      await context.setOffline(true);
      state.offline = true;
      await page.close();
      await new Promise(resolve => setTimeout(resolve, 3500));

      const reopened = await context.newPage();
      await reopened.goto(url);
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(reopened.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await reopened.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      expect(await reopened.evaluate(async () => (await fetch('app-update.js')).ok)).toBe(true);
      expect(await reopened.evaluate(async () => (await fetch('icon-192.png')).ok)).toBe(true);
      expect(await reopened.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      expect(await reopened.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return (await cache.keys()).length;
      }, CURRENT)).toBeGreaterThanOrEqual(272);

      await context.setOffline(false);
      state.offline = false;
      const currentUpdateHash = crypto.createHash('sha256')
        .update(await publishedFile('app-update.js', CURRENT)).digest('hex');
      const liveHash = await reopened.evaluate(async () => {
        const body = await (await fetch('app-update.js')).arrayBuffer();
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))]
          .map(byte => byte.toString(16).padStart(2, '0')).join('');
      });
      expect(liveHash).toBe(currentUpdateHash);
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);

      // Recover in a second tab while the old fallback document stays open.
      // Service worker termination must not forget either document's shell.
      const recovered = await context.newPage();
      await recovered.goto(url);
      await expect(recovered.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      const recoveredHash = crypto.createHash('sha256')
        .update(await publishedFile('app-update.js', NEXT, { changeAppUpdate: true })).digest('hex');
      const readUpdateHash = tab => tab.evaluate(async () => {
        const response = await fetch('app-update.js');
        if (!response.ok) throw new Error('Shell asset unavailable');
        const body = await response.arrayBuffer();
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))]
          .map(byte => byte.toString(16).padStart(2, '0')).join('');
      });
      expect(await readUpdateHash(reopened)).toBe(currentUpdateHash);
      expect(await readUpdateHash(recovered)).toBe(recoveredHash);
      const cdp = await context.newCDPSession(recovered);
      await cdp.send('ServiceWorker.enable');
      await cdp.send('ServiceWorker.stopAllWorkers');
      await cdp.detach();
      expect(await readUpdateHash(recovered)).toBe(recoveredHash);
      expect(await readUpdateHash(reopened)).toBe(currentUpdateHash);
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(recovered.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await recovered.close();
      await reopened.locator('.tabs .plus').click();
      await reopened.locator('#f_amt').fill('1200');
      await reopened.locator('#f_note').fill('Такси');
      await expect(reopened.locator('#f_amt')).toHaveValue('1200');
      await expect(reopened.locator('#f_note')).toHaveValue('Такси');
      expect(await reopened.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      await reopened.reload();
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      const nextUpdateHash = crypto.createHash('sha256')
        .update(await publishedFile('app-update.js', NEXT, { changeAppUpdate: true })).digest('hex');
      const nextLiveHash = await reopened.evaluate(async () => {
        const body = await (await fetch('app-update.js')).arrayBuffer();
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))]
          .map(byte => byte.toString(16).padStart(2, '0')).join('');
      });
      expect(nextLiveHash).toBe(nextUpdateHash);
      expect(await reopened.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      await context.setOffline(true);
      state.offline = true;
      await reopened.reload();
      await expect(reopened.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      await reopened.close();
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('битый сохранённый манифест при сети восстанавливается из манифеста той же сборки', async ({ page }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      await page.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        await cache.put(new URL('shell-manifest.json', location.href), new Response('{not-json', {
          headers: { 'Content-Type': 'application/json' },
        }));
      }, CURRENT);
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      const stored = await page.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return (await cache.match(new URL('shell-manifest.json', location.href))).json();
      }, CURRENT);
      expect(stored.build).toBe(CURRENT);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('переход 272→296 не смешивает offline fallback и сохраняет старый shell до активации', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [], legacy: true };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      expect(swDownloads(state.log, CURRENT)).toHaveLength(272);
      state.legacy = false;
      state.build = NEXT;
      await updateToWaiting(page);
      expect(await page.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return {
          keys: (await cache.keys()).length,
          vupsen: !!(await cache.match(new URL('assets/vupsen.js', location.href))),
          index: !!(await cache.match(new URL('index.html', location.href))),
        };
      }, CURRENT)).toEqual(expect.objectContaining({ vupsen: false, index: true }));
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      expect(await page.evaluate(async current => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return !(await cache.match(new URL('assets/vupsen.js', location.href)));
      }, CURRENT)).toBe(true);
    } finally {
      await context.setOffline(false);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('пустой и усечённый манифест предыдущего кэша не считаются полной оболочкой', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    const fakeBuild = 'c'.repeat(40);
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      await page.evaluate(async ({ current, fakeBuild }) => {
        const real = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        const empty = await caches.open(`schitalochka-shell:/schitalochka/:${fakeBuild}`);
        await empty.put(new URL('tgbk.js', location.href), await real.match(new URL('tgbk.js', location.href)));
        await empty.put(new URL('shell-manifest.json', location.href), new Response(JSON.stringify({
          build: fakeBuild, files: {},
        }), { headers: { 'Content-Type': 'application/json' } }));
        const cutBuild = 'd'.repeat(40);
        const cut = await caches.open(`schitalochka-shell:/schitalochka/:${cutBuild}`);
        for (const req of await real.keys()) {
          const url = new URL(req.url);
          if (url.pathname.endsWith('shell-manifest.json') || url.pathname.endsWith('index.html')) continue;
          await cut.put(req, await real.match(req));
        }
        const manifest = await (await real.match(new URL('shell-manifest.json', location.href))).json();
        await cut.put(new URL('shell-manifest.json', location.href), new Response(JSON.stringify({
          build: cutBuild, files: { 'tgbk.js': manifest.files['tgbk.js'] },
        }), { headers: { 'Content-Type': 'application/json' } }));
      }, { current: CURRENT, fakeBuild });
      state.build = NEXT;
      await updateToWaiting(page);
      await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        await cache.delete(new URL('index.html', location.href));
      }, NEXT);
      await context.setOffline(true);
      state.offline = true;
      await page.close();
      await new Promise(resolve => setTimeout(resolve, 3500));
      const reopened = await context.newPage();
      await reopened.goto(url);
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(reopened.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await reopened.evaluate(async current => {
        const keys = await caches.keys();
        const real = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return {
          current: keys.includes(`schitalochka-shell:/schitalochka/:${current}`),
          index: !!(await real.match(new URL('index.html', location.href))),
          tgbk: !!(await real.match(new URL('tgbk.js', location.href))),
        };
      }, CURRENT)).toEqual({ current: true, index: true, tgbk: true });
      expect(await reopened.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      await reopened.close();
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('новый кэш без vupsen.js не считается legacy, если index.html его подключает', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    const fakeBuild = 'e'.repeat(40);
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      expect(await page.evaluate(async () => (await (await caches.match(new URL('index.html', location.href))).text()).includes('assets/vupsen.js'))).toBe(true);
      await page.evaluate(async ({ current, fakeBuild }) => {
        const real = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        const fake = await caches.open(`schitalochka-shell:/schitalochka/:${fakeBuild}`);
        for (const req of await real.keys()) {
          const path = new URL(req.url).pathname;
          if (path.endsWith('assets/vupsen.js') || path.endsWith('shell-manifest.json')) continue;
          await fake.put(req, await real.match(req));
        }
        const html = (await (await real.match(new URL('index.html', location.href))).text()).replace(current, fakeBuild);
        await fake.put(new URL('index.html', location.href), new Response(html, { headers: { 'Content-Type': 'text/html' } }));
        const manifest = await (await real.match(new URL('shell-manifest.json', location.href))).json();
        const files = { ...manifest.files };
        delete files['assets/vupsen.js'];
        await fake.put(new URL('shell-manifest.json', location.href), new Response(JSON.stringify({
          build: fakeBuild, files,
        }), { headers: { 'Content-Type': 'application/json' } }));
      }, { current: CURRENT, fakeBuild });
      state.build = NEXT;
      await updateToWaiting(page);
      await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        await cache.delete(new URL('index.html', location.href));
      }, NEXT);
      await context.setOffline(true);
      state.offline = true;
      await page.close();
      await new Promise(resolve => setTimeout(resolve, 3500));
      const reopened = await context.newPage();
      await reopened.goto(url);
      await expect(reopened.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await expect(reopened.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await reopened.evaluate(async ({ current, fakeBuild }) => {
        const keys = await caches.keys();
        const real = await caches.open(`schitalochka-shell:/schitalochka/:${current}`);
        return {
          current: keys.includes(`schitalochka-shell:/schitalochka/:${current}`),
          fake: keys.includes(`schitalochka-shell:/schitalochka/:${fakeBuild}`),
          vupsen: !!(await real.match(new URL('assets/vupsen.js', location.href))),
          build: document.querySelector('meta[name=app-build]')?.content || '',
        };
      }, { current: CURRENT, fakeBuild })).toEqual({ current: true, fake: true, vupsen: true, build: CURRENT });
      expect(await reopened.evaluate(async () => (await fetch('assets/vupsen.js')).ok)).toBe(true);
      await reopened.close();
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('настоящий legacy→new offline fallback после активации открывает новую оболочку', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [], legacy: true };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      expect(swDownloads(state.log, CURRENT)).toHaveLength(272);
      state.legacy = false;
      state.build = NEXT;
      await updateToWaiting(page);
      expect(await activateWaiting(page, NEXT)).toEqual({ ok: true });
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await context.setOffline(true);
      state.offline = true;
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await page.evaluate(async () => (await fetch('assets/vupsen.js')).ok)).toBe(true);
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
      expect(await page.evaluate(async next => {
        const cache = await caches.open(`schitalochka-shell:/schitalochka/:${next}`);
        return {
          vupsen: !!(await cache.match(new URL('assets/vupsen.js', location.href))),
          index: await (await cache.match(new URL('index.html', location.href))).text(),
        };
      }, NEXT)).toEqual(expect.objectContaining({ vupsen: true }));
    } finally {
      await context.setOffline(false);
      state.offline = false;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
});

test('fallback recognizes a complete 273-file shell but rejects missing neutral art in its successor',async()=>{
  const vm=require('node:vm');
  const scope='https://example.test/schitalochka/', key='schitalochka-shell:/schitalochka/:'+CURRENT;
  const responses=new Map();
  const file='assets/glossy/frames/fluff/neutral.png';
  const sw=fsSync.readFileSync(path.join(root,'sw.js'),'utf8');
  const runtime=vm.createContext({URL,Response,self:{registration:{scope},addEventListener(){}},
    caches:{open:async()=>({match:async url=>responses.get(String(url))})}});
  vm.runInContext(sw,runtime);
  const oldFiles=shellFiles.filter(f=>!neutralFiles.includes(f)&&!forestFiles.includes(f));
  expect(oldFiles).toHaveLength(273);
  const manifest={build:CURRENT,files:Object.fromEntries(oldFiles.map(f=>[f,'0'.repeat(64)]))};
  const put=(f,r)=>responses.set(new URL(f,scope).href,r);
  const check=()=>vm.runInContext('cacheHasAllFiles('+JSON.stringify(key)+')',runtime);
  for(const name of oldFiles)put(name,new Response('cached'));
  const scripts='<script src="assets/vupsen.js"></script>';
  put('index.html',new Response(scripts)); put('shell-manifest.json',Response.json(manifest));
  expect(await check()).toBe(true);
  put('index.html',new Response(neutralMarker+scripts));
  expect(await check()).toBe(false);
  for(const name of neutralFiles){manifest.files[name]='0'.repeat(64);put(name,new Response('cached'));}
  put('shell-manifest.json',Response.json(manifest));
  expect(await check()).toBe(true);
  expect(Object.keys(manifest.files)).toHaveLength(293);
  put('index.html',new Response(forestMarker+neutralMarker+scripts));
  expect(await check()).toBe(false);
  for(const name of forestFiles){manifest.files[name]='0'.repeat(64);put(name,new Response('cached'));}
  expect(forestFiles).toHaveLength(3);
  put('shell-manifest.json',Response.json(manifest));
  expect(await check()).toBe(true);
  responses.delete(new URL(forestFiles[0],scope).href);
  expect(await check()).toBe(false);
  put(forestFiles[0],new Response('cached'));
  responses.delete(new URL(file,scope).href);
  expect(await check()).toBe(false);
  responses.delete(new URL('shell-manifest.json',scope).href);
  expect(await check()).toBe(false);
});
