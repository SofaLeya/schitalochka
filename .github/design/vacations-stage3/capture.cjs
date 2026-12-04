const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { seed } = require('./fixture.cjs');

const html = path.join(__dirname, '../../..', 'index.html');
const screenshotDir = path.join(__dirname, 'screens');
async function boot() {
  const marker = '})();\n/* Новая версия на сайте:';
  const file = await fs.readFile(html, 'utf8');
  assert.ok(file.includes(marker));
  const app = file.replace(marker, "window.__vacFixture=function(){closeSheet(true);NAV.sheet=false;\n" + seed + '\n};\n' + marker);
  const server = http.createServer(async (req, res) => {
    if (req.url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(app);
    } else if (['/app-update.js', '/tgbk.js'].includes(req.url)) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(await fs.readFile(path.join(path.dirname(html), req.url.slice(1))));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}

async function check(browser, width, server, offline = false) {
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 640 : 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale: 'ru-RU', offline,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const local = 'http://127.0.0.1:' + server.address().port + '/index.html';
    const preview = 'https://preview.invalid/';
    await page.route('**/*', route => {
      if (route.request().url() === preview) {
        return route.fulfill({ path: path.join(__dirname, 'preview.html'), contentType: 'text/html' });
      }
      return route.request().url().startsWith(new URL(local).origin + '/') ? route.continue() : route.abort();
    });
    await page.goto(offline ? preview : local);
    if (!offline) await page.evaluate(() => window.__vacFixture());
    const ui = offline ? page.frameLocator('iframe') : page;
    const select = selector => ui.locator(selector);
    const shot = name => offline ? null : page.screenshot({path: path.join(screenshotDir, name + '-' + width + '.png')});
    const fit = async container => expect(await container.evaluate(el => {
      const root = el.ownerDocument.documentElement;
      return el.scrollWidth <= el.clientWidth + 1 && root.scrollWidth <= root.clientWidth + 1;
    })).toBe(true);
    await expect(select('.vac-balance .vac-stat')).toHaveText(['39', '39']);
    await fit(select('.vac-page'));
    if (width === 390) await shot('01-overview');
    await select('[data-a=vacAdd]').tap();
    await select('#vac_f').fill('2027-06-14');
    await select('#vac_t').fill('2027-06-20');
    const edit = select('.vac-edit');
    const previewBox = select('#vac_prev');
    await expect(previewBox.locator('.vac-leave-row').filter({ hasText: '39 → 32 дн.' })).toHaveCount(2);
    await fit(edit);
    if (width === 320) await shot('02-two-employers');
    await select('input[name=vac_src][value=vector]').uncheck();
    await expect(previewBox.locator('.vac-leave-row')).toHaveCount(1);
    await select('input[name=vac_src][value=vector]').check();
    await select('[data-a=close][aria-label="Закрыть форму отпуска"]').tap();

    await select('[data-a=leaveBalEdit][data-id=vector]').tap();
    await select('#lb_val').fill('4');
    await select('[data-a=leaveBalSave]').tap();
    await select('.vac-period [data-a=vacMore]').tap();
    await select('[data-a=vacEdit]').tap();
    await expect(previewBox).toContainText('4 → не хватает 3 дн.');
    await expect(previewBox.locator('.vac-leave-row').filter({ hasText: '39 → 32 дн.' })).toHaveCount(1);
    const more = previewBox.getByText('Как посчитано');
    await more.tap();
    await previewBox.getByText('Зарплата без отпуска').scrollIntoViewIfNeeded();
    const sticky = select('.vac-edit .stickb');
    expect(await sticky.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.bottom <= innerHeight && r.top >= 0;
    })).toBe(true);
    await more.tap();
    if (width === 360) await shot('03-insufficient');
    await select('[data-a=close][aria-label="Закрыть форму отпуска"]').tap();

    await select('[data-a=vacPick]').tap();
    await select('#vac_pick_days').fill('7');
    if (width === 320) await shot('04-months');
    await select('[data-a=vacPickWholeYear]').tap();
    await expect(select('#vac_pick_months [aria-pressed=true]')).toHaveCount(12);
    await select('[data-a=vacPickCrit][data-v=loss]').tap();
    await select('[data-a=vacPickRun]').tap();
    const results = select('#vac_pick_res');
    await expect(results.locator('[data-diff=gain]').first()).toBeVisible({timeout:15000});
    await fit(select('.vac-sheet'));
    if (width === 430) await shot('05-gain');
    const first = results.locator('.vac-result').first();
    await first.getByText('По работодателям').tap();
    await expect(first.getByText('Студия «Маяк»')).toBeVisible();
    await expect(first.getByText('Бюро «Вектор»')).toBeVisible();
    if (width === 430) await shot('06-by-employer');
    await first.getByText('По работодателям').tap();

    // February has fewer workdays, so seven charged days can reduce income.
    for (const month of await select('#vac_pick_months button').all()) {
      if (!((await month.getAttribute('data-v')).endsWith('-02'))) await month.tap();
    }
    await select('[data-a=vacPickRun]').tap();
    await expect(results.locator('[data-diff=loss]').first()).toBeVisible({timeout:15000});
    if (width === 390) await shot('07-loss');
    await first.getByRole('button', { name: 'В черновик' }).tap();
    await expect(select('.vac-period-main').filter({ hasText: 'черновик' })).toHaveCount(2);
    if (offline) assert.deepEqual(errors, []);
    console.log(`${offline ? 'Офлайн' : 'Приложение'} ${width} px: остатки, форма, нехватка, подбор, черновик`);
  } finally { await context.close(); }
}

(async () => {
  await fs.mkdir(screenshotDir, { recursive: true });
  const server = await boot();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'],
  });
  try {
    for (const width of [320, 360, 390, 430]) await check(browser, width, server);
    await check(browser, 320, server, true);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
