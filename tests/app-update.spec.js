const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

const CURRENT = 'a'.repeat(40);
const NEXT = 'b'.repeat(40);
const RELEASE = 'https://api.github.com/repos/sofaleya/schitalochka/releases/tags/apk';
const APK = 'https://github.com/SofaLeya/schitalochka/releases/download/apk/schitalochka.apk';
const STORE = 'https://www.rustore.ru/catalog/app/io.github.sofaleya.schitalochka';
const root = path.join(__dirname, '..');
const shellFiles = (() => {
  const sw = fsSync.readFileSync(path.join(root, 'sw.js'), 'utf8');
  return [...sw.split('const files = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map(match => match[1]);
})();

async function publishedShellFile(file, build, { shell = build, sw = build, tagTgbk = false, mutate } = {}) {
  let body = file === 'version.txt' ? Buffer.from(build) : await fs.readFile(path.join(root, file));
  if (file === 'index.html') body = Buffer.from(body.toString().replace('__BUILD__', shell));
  if (file === 'sw.js') body = Buffer.from(body.toString().replace('__BUILD__', sw));
  if (tagTgbk && file === 'tgbk.js') body = Buffer.from(`${body}\n// fixture asset ${build}`);
  if (mutate) {
    const next = await mutate(file, Buffer.from(body), build);
    if (next) body = Buffer.from(next);
  }
  return Buffer.from(body);
}

async function publishedManifest(build, options = {}) {
  const files = {};
  for (const file of shellFiles) {
    files[file] = crypto.createHash('sha256').update(await publishedShellFile(file, build, options)).digest('hex');
  }
  return { build, files };
}

const checkButton = page => page.getByRole('button', { name: 'Проверить обновления' });
const notice = page => page.locator('#app-update-notice');
const status = page => page.getByRole('status').and(page.locator('#app-update-status'));

async function openAbout(page) {
  await page.locator('.top [data-a=settings]').click();
  await expect(page.locator('[data-a=checkAppUpdate]')).toBeHidden();
  await page.getByRole('button', { name: 'О приложении', exact: true }).click();
  const about = page.locator('.ux-settings-page');
  await expect(about.getByRole('heading', { name: 'О приложении' })).toBeVisible();
  return about;
}

async function prepare(page) {
  await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname), route => route.abort());
  await page.addInitScript(() => {
    if (localStorage.getItem('podkopka-v1')) return;
    localStorage.setItem('podkopka-v1', JSON.stringify({
      v: 1, onb: 1, setup: 1, demo: false, start: 8500, manual: 500, g2L: 4, g2Stars: 100,
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 8500 },
        { id: 'k1', name: 'Поездка', type: 'save', start: 2400, goal: 6000 }],
      entries: [{ id: 'e1', type: 'e', date: '2025-11-18', note: 'Книга', amt: 480, cat: 'other', acc: 'a1' }],
      pet: { kind: 'frog', theme: 'slime', name: 'Мята', bg: 0 },
    }));
    localStorage.setItem('sch-big', '1');
  });
}

async function mockWeb(page) {
  await page.route('**/index.html', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('__BUILD__', CURRENT) });
  });
}

function cloudUpdateProbe(file,body){
  if(file!=='index.html')return body;
  const marker='})();\n/* Новая версия на сайте:';
  const code=`window.__cloudUpdateTest={
    enter(dirty){ydSet({tok:'test-token',chg:dirty?2:1,sent:1});YD.busy=true;YD.st='wait';YD.again=false},
    leave(error,change){YD.busy=false;YD.st=error?'err':'ok';if(!error)ydSet({sent:ydGet().chg});if(change){S.dayLimit=777;saveLocal()}},
    guard(){return !window.dispatchEvent(new Event('beforeunload',{cancelable:true}))}
  };\n`;
  return Buffer.from(body.toString().replace(marker,code+marker));
}

async function waitForSavedProgress(page) {
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).planHistRestored)).toBe(1);
}

test('ручная проверка показывает текущую версию, обновление и отсутствие сети без навигации', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  let requests = 0;
  let reply;
  await page.route('**/version.txt?*', async route => {
    requests++;
    if (requests === 2) await new Promise(resolve => { reply = resolve; });
    if (requests === 4) await route.abort();
    else await route.fulfill({ body: requests <= 2 ? CURRENT : NEXT });
  });
  await page.goto('/index.html');
  await expect(page.getByText('О приложении', { exact: true })).toHaveCount(0);
  const about = await openAbout(page);
  await expect(status(page)).toHaveText('Установлена последняя версия.');
  expect(requests).toBe(1);
  await expect(notice(page)).toBeHidden();
  await expect(about.getByText('Веб-сборка aaaaaaa')).toBeHidden();
  await about.getByText('Технические сведения').click();
  await expect(about.getByText('Веб-сборка aaaaaaa')).toBeVisible();
  await waitForSavedProgress(page);
  const before = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
  const navigations = [];
  page.on('framenavigated', frame => navigations.push(frame.url()));
  await checkButton(page).click();
  await expect(status(page)).toHaveText('Проверяю обновления…');
  await expect(checkButton(page)).toBeDisabled();
  await expect.poll(() => !!reply).toBe(true);
  reply();
  await expect(status(page)).toHaveText('Установлена последняя версия.');
  await checkButton(page).click();
  await expect(status(page)).toHaveText('Доступно обновление.');
  await expect(about.getByRole('button', { name: 'Обновить' })).toBeVisible();
  await expect(notice(page).getByRole('link')).toHaveCount(0);
  await checkButton(page).click();
  await expect(status(page)).toContainText('Проверь подключение');
  await expect(about.getByRole('button', { name: 'Обновить' })).toHaveCount(0);
  expect(navigations).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('podkopka-v1'))).toBe(before);
});

test('проверяет установленный APK по номеру сборки и предлагает подписанный файл из релиза', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.addInitScript(() => {
    window.AndroidApp = { versionCode: () => 51, versionName: () => '1.0.51', updateSource: () => 'apk' };
  });
  await page.route('**/version.txt?*', route => route.fulfill({ body: CURRENT }));
  let latest = 50;
  let fail = false;
  await page.route(RELEASE, route => route.fulfill(fail ? { status: 503 } : { json: {
    body: `Сборка №${latest}`, draft: false, prerelease: false,
    assets: [{ name: 'schitalochka.apk', state: 'uploaded' }],
  } }));
  await page.goto('/index.html');
  const about = await openAbout(page);
  await expect(about.getByText('Android · 1.0.51 (сборка 51)')).toBeHidden();
  await about.getByText('Технические сведения').click();
  await expect(about.getByText('Веб-сборка aaaaaaa')).toBeVisible();
  await expect(about.getByText('Android · 1.0.51 (сборка 51)')).toBeVisible();
  await checkButton(page).click();
  await expect(status(page)).toContainText('Установлена последняя версия.');
  latest = 52;
  await checkButton(page).click();
  await expect(status(page)).toContainText('Доступно обновление Android.');
  await expect(about.getByRole('link', { name: 'Скачать обновление' })).toHaveAttribute('href', APK);
  await expect(notice(page).getByRole('link', { name: 'Скачать обновление' })).toHaveAttribute('href', APK);
  await expect(about.getByRole('link', { name: 'Открыть RuStore' })).toHaveCount(0);
  fail = true;
  await checkButton(page).click();
  await expect(status(page)).toContainText('Не удалось проверить обновление.');
  await expect(status(page)).not.toContainText('Установлена последняя версия.');
  await expect(notice(page)).toBeHidden();
});

test('для установки RuStore использует только канал магазина и открывает его карточку', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.addInitScript(() => {
    window.storeVersion = 0;
    window.AndroidApp = {
      versionCode: () => 9, versionName: () => '1.0.9', updateSource: () => 'rustore',
      checkRuStoreUpdate: id => window.dispatchEvent(new CustomEvent('sch-rustore-update', {
        detail: { id, code: window.storeVersion },
      })),
    };
  });
  let githubCalls = 0;
  await page.route(RELEASE, route => { githubCalls++; return route.abort(); });
  await page.route('**/version.txt?*', route => route.fulfill({ body: CURRENT }));
  await page.goto('/index.html');
  const about = await openAbout(page);
  await about.getByText('Технические сведения').click();
  await expect(about.getByText('Android · 1.0.9 (сборка 9)')).toBeVisible();
  await checkButton(page).click();
  await expect(status(page)).toContainText('Установлена последняя версия.');
  await page.evaluate(() => { window.storeVersion = 10; });
  await checkButton(page).click();
  await expect(status(page)).toContainText('Доступно обновление в RuStore.');
  await expect(about.getByRole('link', { name: 'Скачать обновление' })).toHaveAttribute('href', STORE);
  await expect(notice(page).getByRole('link', { name: 'Скачать обновление' })).toHaveAttribute('href', STORE);
  await page.evaluate(() => { window.storeVersion = -1; });
  await checkButton(page).click();
  await expect(status(page)).toContainText('Не удалось проверить обновление.');
  await expect(about.getByRole('link', { name: 'Открыть RuStore' })).toBeVisible();
  expect(githubCalls).toBe(0);
});

test('старая Android-оболочка сохраняет версию из моста, а TWA не подменяет APK-версию веб-сборкой', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('sch-twa')) window.AndroidApp = { versionCode: () => 42 };
  });
  await page.goto('/index.html');
  const about = await openAbout(page);
  await about.getByText('Технические сведения').click();
  await expect(about.getByText('Android · сборка 42')).toBeVisible();
  await expect(about.getByRole('link', { name: 'Открыть RuStore' })).toBeVisible();

  await page.evaluate(() => sessionStorage.setItem('sch-twa', '1'));
  await page.route('**/version.txt?*', route => route.fulfill({ body: NEXT }));
  await page.goto('/index.html');
  await openAbout(page);
  await about.getByText('Технические сведения').click();
  await expect(about.getByText(/версия недоступна|локальная сборка/i)).toHaveCount(0);
  await expect(status(page)).toHaveText('Доступно обновление.');
  await expect(about.getByRole('button', { name: 'Обновить' })).toBeVisible();
  await expect(about.getByRole('link', { name: 'Скачать обновление' })).toHaveCount(0);
});

test('раздел и кнопки обновления используют цвета всех тем и помещаются на узком экране', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.route('**/version.txt?*', route => route.fulfill({ body: NEXT }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/index.html');
  const about = await openAbout(page);
  await checkButton(page).click();
  await expect(about.getByRole('button', { name: 'Обновить' })).toBeVisible();
  const css = await page.locator('#petcss').textContent();
  const themes = new Set(Array.from(css.matchAll(/data-pet="([^"]+)"/g), match => match[1]));
  expect(themes.size).toBeGreaterThan(0);
  for (const theme of themes) {
    const fits = await about.evaluate((section, themeId) => {
      document.documentElement.dataset.pet = themeId;
      const button = section.querySelector('[data-a=installWebUpdate]');
      const sample = document.createElement('span');
      sample.style.backgroundColor = 'var(--accent)';
      section.appendChild(sample);
      const themed = getComputedStyle(button).backgroundColor === getComputedStyle(sample).backgroundColor ||
        getComputedStyle(button).backgroundImage.startsWith('linear-gradient');
      sample.remove();
      return themed && section.scrollWidth <= section.clientWidth;
    }, theme);
    expect(fits, theme).toBe(true);
  }
});

test('после офлайн-старта проверяет обновление сразу при возврате сети через 10 секунд', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.clock.install();
  await page.addInitScript(() => {
    window.testOnline = false;
    Object.defineProperty(navigator, 'onLine', { get: () => window.testOnline });
  });
  let requests = 0;
  await page.route('**/version.txt?*', route => {
    requests++;
    return route.fulfill({ body: NEXT });
  });
  await page.goto('/index.html');
  await expect(notice(page)).toBeHidden();
  expect(requests).toBe(0);

  await page.clock.fastForward(10_000);
  await page.evaluate(() => {
    window.testOnline = true;
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(notice(page).getByRole('button', { name: 'Обновить' })).toBeVisible();
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(requests).toBe(1);
});

test('при возвращении проверяет версию один раз и оставляет черновик открытым', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.clock.install();
  let requests = 0;
  let latest = CURRENT;
  await page.route('**/version.txt?*', route => {
    requests++;
    return route.fulfill({ body: latest });
  });
  await page.goto('/index.html');
  await expect.poll(() => requests).toBe(1);
  await page.locator('.tabs .plus').click();
  await page.locator('#f_amt').fill('1200');
  await page.locator('#f_note').fill('Такси');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  expect(requests).toBe(1);
  await expect(notice(page)).toBeHidden();

  latest = NEXT;
  await page.clock.fastForward(61_000);
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('pageshow'));
  });
  const install = notice(page).getByRole('button', { name: 'Обновить' });
  await expect(install).toBeVisible();
  expect(requests).toBe(2);
  await install.click();
  await expect(page.locator('#toast')).toContainText('Сначала сохрани или закрой открытую форму.');
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
  await expect(page.locator('#f_amt')).toHaveValue('1200');
  await expect(page.locator('#f_note')).toHaveValue('Такси');
  await expect(install).toBeVisible();
});

test('Android-мост предлагает загрузку сайта при той же нативной версии и скачивание при новой', async ({ page }) => {
  await prepare(page);
  let latest = NEXT, shell = CURRENT, native = 51;
  await page.route('**/index.html*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('__BUILD__', shell) });
  });
  await page.addInitScript(() => {
    window.AndroidApp = { versionCode: () => 51, versionName: () => '1.0.51', updateSource: () => 'apk' };
  });
  await page.route('**/version.txt?*', route => route.fulfill({ body: latest }));
  await page.route(RELEASE, route => route.fulfill({ json: {
    body: `Сборка №${native}`, draft: false, prerelease: false,
    assets: [{ name: 'schitalochka.apk', state: 'uploaded' }],
  } }));
  await page.goto('/index.html');
  const update = notice(page).getByRole('button', { name: 'Обновить' });
  await expect(update).toBeVisible();
  await expect(notice(page).getByRole('link')).toHaveCount(0);
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
  shell = NEXT;
  await update.click();
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
  const about = await openAbout(page);
  await expect(status(page)).toHaveText('Установлена последняя версия.');
  await expect(notice(page)).toBeHidden();

  native++;
  latest = 'c'.repeat(40);
  await checkButton(page).click();
  await expect(notice(page).getByRole('link', { name: 'Скачать обновление' })).toHaveAttribute('href', APK);
  await expect(update).toHaveCount(0);
  await expect(about.getByRole('button', { name: 'Обновить', exact: true })).toBeVisible();
});

// Настоящий service worker на отдельном origin. Сервер изображает две выкладки Pages.
test.describe('установка PWA', () => {
  test.use({ serviceWorkers: 'allow' });

  test('активирует готовый worker, переживает плохую выкладку и сохраняет данные офлайн', async ({ page, context }) => {
    let publish = CURRENT, shell = CURRENT;
    const contentTypes = { '.html': 'text/html', '.js': 'application/javascript', '.txt': 'text/plain', '.json': 'application/json' };
    let manifestCache;
    const server = createServer(async (req, res) => {
      const location = new URL(req.url, 'http://localhost');
      if (!location.pathname.startsWith('/schitalochka/')) return res.writeHead(404).end();
      const file = location.pathname.slice('/schitalochka/'.length) || 'index.html';
      const build = publish;
      try {
        const options = { shell, sw: build, tagTgbk: true, mutate: cloudUpdateProbe };
        let body;
        if (file === 'shell-manifest.json') {
          const key = `${build}:${shell}`;
          if (!manifestCache || manifestCache.key !== key) {
            manifestCache = { key, body: Buffer.from(JSON.stringify(await publishedManifest(build, options))) };
          }
          body = manifestCache.body;
        } else {
          body = await publishedShellFile(file, build, options);
        }
        res.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
      } catch (_) {
        res.writeHead(404).end();
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    try {
      await prepare(page);
      await page.goto(url);
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      await waitForSavedProgress(page);
      await page.evaluate(async () => {
        await caches.open('sch-v1');
        const unrelated = await caches.open('other-app');
        await unrelated.put('version.txt', new Response('bbbbbbb'));
      });
      const before = await page.evaluate(() => ({
        state: JSON.parse(localStorage.getItem('podkopka-v1')), big: localStorage.getItem('sch-big'),
      }));
      const about = await openAbout(page);
      publish = NEXT;
      await checkButton(page).click();
      await expect(status(page)).toContainText('Доступно обновление.');
      await about.getByText('Технические сведения').click();
      await expect(about.getByText('Веб-сборка aaaaaaa')).toBeVisible();
      await expect(notice(page).getByRole('button', { name: 'Обновить' })).toBeVisible();
      // Метаданные и worker уже опубликованы, но сервер ещё отдаёт старый HTML.
      await about.getByRole('button', { name: 'Обновить' }).click();
      await expect(status(page)).toContainText('Ой, магия споткнулась!', { timeout: 25000 });
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      shell = NEXT;
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => {}));
      await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
      const nextCache = `schitalochka-shell:/schitalochka/:${NEXT}`;
      // Старый экран обновления мог удалить уже подготовленный кеш.
      expect(await page.evaluate(name => caches.delete(name), nextCache)).toBe(true);
      await checkButton(page).click();
      await expect(about.getByRole('button', { name: 'Обновить' })).toBeVisible();
      await page.evaluate(()=>{
        const original=ServiceWorker.prototype.postMessage;
        ServiceWorker.prototype.postMessage=function(message,...args){
          if(message?.type==='sch-activate')window.__cloudUpdateTest.enter(true);
          return original.call(this,message,...args);
        };
      });
      const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.type());await d.dismiss()});
      await notice(page).getByRole('button', { name: 'Обновить' }).click();
      await expect(notice(page).getByRole('status')).toContainText('Жду синхронизацию с Диском');
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
      await page.evaluate(()=>window.__cloudUpdateTest.leave(false,true));
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      await expect(notice(page)).toBeHidden();
      expect(dialogs).toEqual([]);
      const checkpoint=await page.evaluate(()=>new Promise((resolve,reject)=>{
        const r=indexedDB.open('schitalochka-snaps');r.onsuccess=()=>{const req=r.result.transaction('kv').objectStore('kv').get('before-update');req.onsuccess=()=>resolve(req.result);req.onerror=reject};r.onerror=reject;
      }));
      expect(JSON.parse(checkpoint[0].raw).dayLimit).toBe(777);
      const keys = await page.evaluate(() => caches.keys());
      expect(keys.sort()).toEqual(['other-app', nextCache]);

      await openAbout(page);
      await expect(status(page)).toHaveText('Установлена последняя версия.');
      await context.setOffline(true);
      await expect(status(page)).toContainText('Проверь подключение');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
      const asset = await page.evaluate(async () => (await fetch('tgbk.js')).text());
      expect(asset).toContain(`// fixture asset ${NEXT}`);
      const after = await page.evaluate(() => ({
        state: JSON.parse(localStorage.getItem('podkopka-v1')), big: localStorage.getItem('sch-big'),
      }));
      for (const key of ['entries', 'accounts', 'manual', 'pet', 'g2Stars', 'g2L']) {
        expect(after.state[key], key).toEqual(before.state[key]);
      }
      expect(after.big).toBe(before.big);
      await openAbout(page);
      await checkButton(page).click();
      await expect(status(page)).toContainText('Проверь подключение');
    } finally {
      await context.setOffline(false);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
  for (const alreadyWaiting of [false, true]) {
  test(alreadyWaiting
    ? 'готовый ожидающий worker устарел после проверки версии: один клик устанавливает последнюю'
    : 'медленная подготовка файлов более 20 секунд завершается с одного нажатия даже при новой выкладке', async ({ page, context }) => {
    test.setTimeout(80000);
    const newest = 'c'.repeat(40);
    let publish = CURRENT, requested = false, releaseFile;
    const held = new Promise(resolve => { releaseFile = resolve; });
    const types = { '.html': 'text/html', '.js': 'application/javascript', '.txt': 'text/plain', '.json': 'application/json' };
    let manifestCache;
    const server = createServer(async (req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/schitalochka/')) return res.writeHead(404).end();
      const file = url.pathname.slice('/schitalochka/'.length) || 'index.html';
      const build = publish;
      try {
        const options = { tagTgbk: true };
        let body;
        if (file === 'shell-manifest.json') {
          if (!manifestCache || manifestCache.key !== build) {
            manifestCache = { key: build, body: Buffer.from(JSON.stringify(await publishedManifest(build, options))) };
          }
          body = manifestCache.body;
        } else {
          body = await publishedShellFile(file, build, options);
        }
        // Actual worker network request, not a mock window timer. Hold index.html
        // because unchanged shell files are reused after hash verification.
        if (!alreadyWaiting && file === 'index.html' && url.searchParams.get('sch-build') === NEXT) {
          requested = true;
          await held;
        }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream',
          'Cache-Control': 'no-store' }).end(body);
      } catch (_) {
        res.writeHead(404).end();
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const app = `http://127.0.0.1:${server.address().port}/schitalochka/`;
    const shellCache = b => `schitalochka-shell:/schitalochka/:${b}`;
    try {
      await prepare(page);
      await page.goto(app);
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15000 }).toBe(true);
      await waitForSavedProgress(page);
      const initial = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')));
      const about = await openAbout(page);
      publish = NEXT;
      await checkButton(page).click();
      await expect(status(page)).toContainText('Доступно обновление.');
      // Start the exact version in the banner in the background before the click.
      await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); void r.update(); });
      if (alreadyWaiting) {
        await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), { timeout: 15000 }).toBe(true);
        // A newer deployment appears after the waiting worker has finished.
        publish = newest;
      } else {
        await expect.poll(() => requested, { timeout: 15000 }).toBe(true);
      }
      await about.getByRole('button', { name: 'Обновить' }).click();
      if (!alreadyWaiting) {
        await expect(status(page)).toHaveText('Загружаю обновление…');
        await expect(status(page)).toHaveText('Загрузка файлов может занять несколько минут…', { timeout: 25000 });
        await expect(notice(page).getByRole('status')).toHaveCSS('clip-path', 'none');
        await expect(notice(page).locator('.update-copy .update-magic-phrase')).toBeVisible();
        // Old code already failed at 20s, despite the worker still installing.
        await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', CURRENT);
        await expect(checkButton(page)).toBeDisabled();
        await expect(notice(page).locator('.update-loader')).toBeVisible();
        expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).installing?.state)).toBe('installing');
        expect(await page.evaluate(name => caches.has(name), shellCache(CURRENT))).toBe(true);
        // After the other requests have finished, switch the server before the
        // held asset is released. The worker matching the banner is now stale.
        publish = newest;
      }
      releaseFile();
      await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', newest, { timeout: 25000 });
      await expect(notice(page)).toBeHidden();
      expect((await page.evaluate(() => caches.keys())).sort()).toEqual([shellCache(newest)]);
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
      const asset = await page.evaluate(async () => (await fetch('tgbk.js')).text());
      expect(asset).toContain(`// fixture asset ${newest}`);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')));
      for (const key of ['entries', 'accounts', 'manual', 'pet', 'g2Stars', 'g2L']) expect(saved[key], key).toEqual(initial[key]);
    } finally {
      releaseFile();
      await context.setOffline(false);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
  }

});

for (const width of [320, 390]) {
  test(`при загрузке вместо кнопки крутится монстрик из Android-плитки на ${width} px`, async ({ page }) => {
    await prepare(page);
    await mockWeb(page);
    await page.setViewportSize({ width, height: width === 320 ? 600 : 740 });
    await page.clock.install();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      delete Navigator.prototype.serviceWorker;
    });
    let failDownload;
    await page.route('**/index.html?sch-refresh=*', async route => {
      await new Promise(resolve => { failDownload = resolve; });
      await route.fulfill({ status: 503 });
    });
    await page.route('**/version.txt?*', route => route.fulfill({ body: NEXT }));
    await page.goto('/index.html');
    const banner = notice(page);
    const button = banner.getByRole('button', { name: 'Обновить', exact: true });
    const loader = banner.locator('.update-loader');
    await expect(button).toBeVisible();
    await expect(loader).toBeHidden();
    const slot = banner.locator('.btns');
    const before = await slot.boundingBox();
    await button.click();

    await expect(banner.getByRole('status')).toHaveText('Загружаю обновление…');
    await expect(button).toHaveCount(0);
    await expect(loader).toBeVisible();
    await expect(loader).toHaveCSS('animation-name', 'update-monster-spin');
    await expect(loader).toHaveAttribute('aria-hidden', 'true');
    const magic = banner.locator('.update-magic');
    const whisper = banner.locator('.update-copy .update-magic-phrase');
    const orbit = banner.locator('.update-orbit');
    const sweep = magic.locator('.update-magic-sweep');
    await expect(magic).toBeVisible();
    await expect(magic).toHaveAttribute('aria-hidden', 'true');
    await expect(sweep).toHaveCSS('animation-name', 'update-magic-sweep');
    await expect(whisper).toBeVisible();
    await expect(whisper).toHaveAttribute('aria-hidden', 'true');
    await expect(whisper).toHaveText('Колдую над обновлением…');
    await expect(magic.locator('.update-magic-phrase')).toHaveCount(0);
    await expect(banner.getByRole('status')).toHaveCSS('clip-path','inset(50%)');
    await expect(orbit).toBeVisible();
    await expect(orbit).toHaveAttribute('aria-hidden','true');
    await expect(orbit).toHaveCSS('animation-name','update-spark-orbit');
    await page.clock.fastForward(4100);
    await expect(whisper).toHaveText('Собираю искорки…');
    await expect(banner.getByRole('status')).toHaveText('Загружаю обновление…');
    await page.clock.fastForward(4100);
    await expect(whisper).toHaveText('Взбалтываю магию…');
    await expect(banner.getByRole('status')).toHaveText('Загружаю обновление…');
    const tile = await fs.readFile(path.join(root, 'android/app/src/main/res/drawable/ic_qs_fluff.xml'), 'utf8');
    const paths = [...tile.matchAll(/android:pathData="([^"]+)"/g)].map(match => match[1]);
    expect(await loader.locator('path').evaluateAll(nodes => nodes.map(node => node.getAttribute('d')))).toEqual(paths);
    const after = await slot.boundingBox();
    expect(after.x).toBeCloseTo(before.x, 1);
    expect(after.width).toBeCloseTo(before.width, 1);
    expect(await banner.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(loader).toHaveCSS('animation-name', 'none');
    await expect(sweep).toHaveCSS('animation-name', 'none');
    await expect(orbit).toHaveCSS('animation-name', 'none');
    await expect(magic).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('html').evaluate(node => node.classList.add('ux-motion-off'));
    await expect(loader).toHaveCSS('animation-name', 'none');
    await expect(sweep).toHaveCSS('animation-name', 'none');
    await expect(orbit).toHaveCSS('animation-name', 'none');

    await expect.poll(() => !!failDownload).toBe(true);
    failDownload();
    await expect(banner.getByRole('status')).toContainText('Ой, магия споткнулась!');
    await expect(loader).toBeHidden();
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await expect(magic).toBeHidden();
    await expect(whisper).toBeHidden();
    await expect(orbit).toBeHidden();
    await expect(banner.getByRole('status')).toHaveCSS('clip-path','none');
    const stopped = await whisper.textContent();
    await page.clock.fastForward(5000);
    expect(await whisper.textContent()).toBe(stopped);
    // Retry really restarts the single animation and phase from the beginning.
    failDownload = null;
    await button.click();
    await expect(whisper).toHaveText('Колдую над обновлением…');
    await expect(magic).toBeVisible();
    await expect.poll(() => !!failDownload).toBe(true);
    failDownload();
    await expect(magic).toBeHidden();
    await expect(button).toBeEnabled();
  });
}

test('лоадер остаётся до открытия новой страницы и не даёт повторить обновление', async ({ page }) => {
  await prepare(page);
  await mockWeb(page);
  await page.addInitScript(() => { delete Navigator.prototype.serviceWorker; });
  await page.route('**/version.txt?*', route => route.fulfill({ body: NEXT }));
  const nextHtml = (await fs.readFile(path.join(root, 'index.html'), 'utf8')).replace('__BUILD__', NEXT);
  let requests = 0;
  await page.addInitScript(() => {
    window.addEventListener('beforeunload', () => {
      const loader = document.querySelector('#app-update-notice .update-loader');
      const action = document.querySelector('#app-update-notice .update-notice-action');
      const button = action?.querySelector('button');
      if (!button || !loader) return;
      localStorage.setItem('test-update-handoff', JSON.stringify({
        build: document.querySelector('meta[name=app-build]').content,
        loader: !loader.hidden && loader.getBoundingClientRect().width > 0,
        actionVisible: getComputedStyle(action).visibility !== 'hidden',
        disabled: button.disabled,
      }));
      if (button.disabled) {
        button.click();
        void AppUpdate.installWeb();
      }
    });
  });
  await page.route('**/index.html?sch-refresh=*', route => {
    requests++;
    return route.fulfill({ contentType: 'text/html', body: nextHtml });
  });
  await page.goto('/index.html');
  const banner = notice(page);
  await banner.getByRole('button', { name: 'Обновить', exact: true }).click();
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content', NEXT);
  await expect(banner).toBeHidden();
  const handoff = await page.evaluate(() => JSON.parse(localStorage.getItem('test-update-handoff')));
  expect(handoff).toEqual({ build: CURRENT, loader: true, actionVisible: false, disabled: true });
  expect(requests).toBe(2);
});

test('перед переходом на новую сборку сохраняет подтверждённую копию; ошибка оставляет текущую страницу', async ({page}) => {
  await prepare(page);
  await mockWeb(page);
  await page.addInitScript(()=>{delete Navigator.prototype.serviceWorker});
  await page.route('**/version.txt?*',r=>r.fulfill({body:NEXT}));
  await page.route('**/index.html?sch-refresh=*',r=>r.fulfill({contentType:'text/html',body:'<meta name="app-build" content="'+NEXT+'">'}));
  await page.goto('/index.html');
  await waitForSavedProgress(page);
  await page.evaluate(()=>{
    window.realPut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      const req=window.realPut.call(this,value,key);
      if(this.transaction.db.name==='schitalochka-snaps'&&key==='before-update'){
        const tx=this.transaction;
        req.addEventListener('success',()=>tx.abort());
      }
      return req;
    };
  });
  const button=notice(page).getByRole('button',{name:'Обновить'});
  await button.click();
  await expect(notice(page).getByRole('status')).toContainText('Не удалось сохранить копию');
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',CURRENT);
  const raw=await page.evaluate(()=>{IDBObjectStore.prototype.put=window.realPut;return localStorage.getItem('podkopka-v1')});
  await button.click();
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',NEXT);
  const snapshots=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('schitalochka-snaps',1);req.onerror=reject;req.onsuccess=()=>{
      const get=req.result.transaction('kv').objectStore('kv').get('before-update');get.onsuccess=()=>resolve(get.result);get.onerror=reject;
    }
  }));
  expect(snapshots).toHaveLength(1);
  expect(snapshots[0]).toMatchObject({raw,source:CURRENT,target:NEXT,why:'update'});
});

test('три независимых слота: пустая история, дубликат, другая вкладка и повреждённый профиль',async({page,context})=>{
  await prepare(page);await page.goto('/index.html');await waitForSavedProgress(page);
  const other=await context.newPage();await other.goto('/index.html');
  await other.evaluate(()=>{const o=JSON.parse(localStorage.getItem('podkopka-v1'));o.entries=[];localStorage.setItem('podkopka-v1',JSON.stringify(o))});
  const get=()=>page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('schitalochka-snaps');r.onsuccess=()=>{const req=r.result.transaction('kv').objectStore('kv').get('before-update');req.onsuccess=()=>resolve(req.result)}}));
  await Promise.all([
    page.evaluate(()=>window.schBeforeUpdate('0','1')),
    other.evaluate(()=>window.schBeforeUpdate('0','2')),
    page.evaluate(()=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('schitalochka-snaps');r.onsuccess=()=>{
        const tx=r.result.transaction('kv','readwrite');tx.oncomplete=resolve;tx.onerror=reject;
        tx.objectStore('kv').put([{why:'day',d:'2026-01-01',t:1,n:1,raw:'{}'}],'snaps');
      };r.onerror=reject;
    }))
  ]);
  expect((await get()).map(x=>x.target).sort()).toEqual(['1','2']);
  for (const t of ['3','3','4'])await other.evaluate(t=>window.schBeforeUpdate('0',t),t);
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await page.getByRole('button',{name:/Синхронизация и копии/}).click();
  await page.getByRole('button',{name:'Автокопии и копии в Telegram'}).click();
  await page.getByText('Автокопии в браузере',{exact:true}).click();
  await expect(page.locator('#browser-snap-list [data-a="updateSnapBack"]')).toHaveCount(3);
  const beforeCancel=await page.evaluate(()=>localStorage.getItem('podkopka-v1'));
  await page.locator('#browser-snap-list [data-a="updateSnapBack"]').first().click();
  await expect(page.getByText('Восстановить копию?',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Отмена',exact:true}).click();
  expect(await page.evaluate(()=>localStorage.getItem('podkopka-v1'))).toBe(beforeCancel);
  const daily=await page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('schitalochka-snaps');r.onsuccess=()=>{const req=r.result.transaction('kv').objectStore('kv').get('snaps');req.onsuccess=()=>resolve(req.result)}}));
  expect(daily).toEqual([{why:'day',d:'2026-01-01',t:1,n:1,raw:'{}'}]);
  const rows=await get();expect(rows.map(x=>x.target).slice(0,2)).toEqual(['4','3']);expect(['1','2']).toContain(rows[2].target);expect(JSON.parse(rows[0].raw).entries).toEqual([]);
  expect(await page.evaluate(async()=>{localStorage.setItem('podkopka-v1','{');try{await window.schBeforeUpdate('0','5');return false}catch{return true}})).toBe(true);
  expect(await get()).toEqual(rows);
});

for(const failed of [false,true])test('обновление без SW дожидается Диска; '+(failed?'ошибка отправки не губит локальную копию':'синхронизация завершена'),async({page})=>{
  await prepare(page);
  await page.addInitScript(()=>{delete Navigator.prototype.serviceWorker});
  await page.route('**/index.html',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:cloudUpdateProbe('index.html',Buffer.from((await response.text()).replace('__BUILD__',CURRENT)))});
  });
  await page.route('**/version.txt?*',r=>r.fulfill({body:NEXT}));
  await page.route('**/index.html?sch-refresh=*',r=>r.fulfill({contentType:'text/html',body:'<meta name="app-build" content="'+NEXT+'">'}));
  await page.goto('/index.html');await waitForSavedProgress(page);
  await page.evaluate(()=>window.__cloudUpdateTest.enter(true));
  expect(await page.evaluate(()=>window.__cloudUpdateTest.guard())).toBe(true);
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.type());await d.dismiss()});
  const button=notice(page).getByRole('button',{name:'Обновить'});
  await button.click();
  await expect(notice(page).getByRole('status')).toContainText('Жду синхронизацию с Диском');
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',CURRENT);
  const raw=await page.evaluate(failed=>{window.__cloudUpdateTest.leave(failed,true);return localStorage.getItem('podkopka-v1')},failed);
  expect(await page.evaluate(()=>window.__cloudUpdateTest.guard())).toBe(false); // ordinary clean/error guard unchanged
  await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',NEXT);
  expect(dialogs).toEqual([]);
  expect(await page.evaluate(()=>localStorage.getItem('podkopka-v1'))).toBe(raw);
});
test('зависший Диск откладывает обновление и оставляет повтор доступным',async({page})=>{
  await prepare(page);await page.clock.install();
  await page.addInitScript(()=>{delete Navigator.prototype.serviceWorker});
  await page.route('**/index.html',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:cloudUpdateProbe('index.html',Buffer.from((await response.text()).replace('__BUILD__',CURRENT)))});
  });
  await page.route('**/version.txt?*',r=>r.fulfill({body:NEXT}));
  await page.route('**/index.html?sch-refresh=*',r=>r.fulfill({contentType:'text/html',body:'<meta name="app-build" content="'+NEXT+'">'}));
  await page.goto('/index.html');await waitForSavedProgress(page);
  await page.evaluate(()=>window.__cloudUpdateTest.enter(false));
  const button=notice(page).getByRole('button',{name:'Обновить'});
  await button.click();
  await expect(notice(page).getByRole('status')).toContainText('Жду синхронизацию с Диском');
  await page.clock.fastForward(31000);
  await expect(notice(page).getByRole('status')).toContainText('Диск ещё синхронизируется');
  await expect(button).toBeEnabled();await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',CURRENT);
  await page.evaluate(()=>window.__cloudUpdateTest.leave(false,false));
  await button.click();await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',NEXT);
});

test('если навигация была отменена системным диалогом, кнопка появляется снова',async({page})=>{
  await prepare(page);await mockWeb(page);await page.addInitScript(()=>{delete Navigator.prototype.serviceWorker});
  await page.route('**/version.txt?*',r=>r.fulfill({body:NEXT}));
  await page.route('**/index.html?sch-refresh=*',r=>r.fulfill({contentType:'text/html',body:'<meta name="app-build" content="'+NEXT+'">'}));
  await page.goto('/index.html');await waitForSavedProgress(page);
  await page.evaluate(()=>window.addEventListener('beforeunload',event=>{event.preventDefault();event.returnValue=''}, {once:true}));
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.type());await d.dismiss()});
  const button=notice(page).getByRole('button',{name:'Обновить'});
  await button.click();
  await expect(notice(page).getByRole('status')).toContainText('Обновление отложено');
  await expect(button).toBeEnabled();await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',CURRENT);
  expect(dialogs).toEqual(['beforeunload']);
  await button.click();await expect(page.locator('meta[name=app-build]')).toHaveAttribute('content',NEXT);
});
