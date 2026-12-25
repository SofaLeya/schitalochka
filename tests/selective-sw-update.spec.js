const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

const CURRENT = 'a'.repeat(40);
const NEXT = 'b'.repeat(40);
const root = path.join(__dirname, '..');
const shellFiles = (() => {
  const sw = fsSync.readFileSync(path.join(root, 'sw.js'), 'utf8');
  return [...sw.split('const files = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map(match => match[1]);
})();

async function publishedFile(file, build, extras = {}) {
  let body = file === 'version.txt' ? Buffer.from(build) : await fs.readFile(path.join(root, file));
  if (file === 'index.html' || file === 'sw.js') body = Buffer.from(body.toString().replace('__BUILD__', build));
  if (extras.changeTgbk && file === 'tgbk.js') body = Buffer.from(`${body}\n// changed asset ${build}`);
  if (extras.deleteFile && file === extras.deleteFile) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
  if (extras.corruptDownload && file === extras.corruptDownload) body = Buffer.from(`${body}\n// corrupt`);
  return Buffer.from(body);
}

async function publishedManifest(build, extras = {}) {
  const files = {};
  for (const file of shellFiles) {
    files[file] = crypto.createHash('sha256').update(await publishedFile(file, build, extras)).digest('hex');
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
    const extras = state.extras || {};
    try {
      if (extras.failFile && file === extras.failFile) {
        state.log.push({ file, build: url.searchParams.get('sch-build'), status: 500 });
        return res.writeHead(500).end('fail');
      }
      let body;
      if (file === 'shell-manifest.json') {
        const key = JSON.stringify({ build: state.build, extras });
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

function swDownloads(log, build) {
  return log.filter(row => row.build === build && row.file !== 'shell-manifest.json');
}

test.describe('выборочное обновление оболочки', () => {
  test.use({ serviceWorkers: 'allow' });
  test.setTimeout(90000);

  test('маленькое обновление качает только изменившиеся файлы и сохраняет данные', async ({ page, context }) => {
    const state = { build: CURRENT, extras: {}, log: [] };
    const server = await startFixture(state);
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await seed(page);
      await page.goto(url);
      await waitReady(page);
      const cold = swDownloads(state.log, CURRENT);
      expect(cold).toHaveLength(272);

      state.log = [];
      state.build = NEXT;
      await updateToWaiting(page);
      const update = swDownloads(state.log, NEXT);
      expect(update.map(row => row.file).sort()).toEqual(['index.html']);
      expect(update.reduce((n, row) => n + row.bytes, 0)).toBeLessThan(2_000_000);
      expect(await page.evaluate(() => document.querySelector('meta[name=app-build]').content)).toBe(CURRENT);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries.length)).toBe(1);

      await page.evaluate(async next => {
        const reg = await navigator.serviceWorker.getRegistration();
        reg.waiting.postMessage({ type: 'sch-activate', version: next });
        await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      }, NEXT);
      await page.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      expect(await page.evaluate(async () => (await fetch('tgbk.js')).ok)).toBe(true);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries[0].note)).toBe('Книга');
    } finally {
      await context.setOffline(false);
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
      await page.evaluate(async next => {
        const reg = await navigator.serviceWorker.getRegistration();
        reg.waiting.postMessage({ type: 'sch-activate', version: next });
      }, NEXT);
      await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')).toContain('sw.js');
      await page.reload();
      await other.reload();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await expect(other.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).entries.length)).toBe(1);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
});
