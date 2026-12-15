const { test, expect } = require('@playwright/test');

for (const [width, wideFont] of [[320, false], [320, true], [360, false], [390, false]]) {
  test(`кнопка Диска в шапке не смещает соседей и запускает синхронизацию на ${width} px${wideFont ? ' с широким шрифтом' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.clock.setFixedTime(new Date(2026, 11, 8, 9, 56));
    await page.addInitScript(nopet => {
      const state = {
        v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false, nopet,
        cur: 'RUB', accounts: [{ id: 'm', name: 'Основная карта', type: 'main', start: 8000 }],
        entries: [], recur: [], incomes: [], rules: [], rare: [], tomb: {}, gone: {},
      };
      localStorage.setItem('podkopka-v1', JSON.stringify(state));
      localStorage.setItem('yd-base', JSON.stringify(state));
      localStorage.setItem('yd-sync', JSON.stringify({ tok: 'fixture', mod: 'unchanged', sent: 1, chg: 1, at: Date.now() }));
    }, width === 320);
    await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
    await page.route('https://cloud-api.yandex.net/v1/disk/resources/download?**', async route => {
      return route.fulfill({ json: { href: 'https://localhost/mock-yd-download' } });
    });
    await page.route('https://localhost/mock-yd-download', async route => {
      const base = JSON.parse(localStorage.getItem('yd-base') || '{}');
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ v:1, data: base }) });
    });
    let calls = 0, releaseFailure;
    await page.route('https://cloud-api.yandex.net/v1/disk/resources?**', async route => {
      const u = route.request().url();
      const method = route.request().method();
      const path = decodeURIComponent(u);
      if (method === 'PUT') return route.fulfill({ status: 409, json: {} });
      if (method === 'GET' && path.includes('Копии') && !path.includes('/download')) {
        return route.fulfill({ json: { _embedded: { items: [] } } });
      }
      calls++;
      // первый клик синхронизации: вторая «мета»-попытка падает 503 (после list/dir)
      if (calls === 2) {
        await new Promise(resolve => { releaseFailure = resolve; });
        await route.fulfill({ status: 503, json: {} });
      } else {
        await route.fulfill({ json: { modified: 'unchanged' } });
      }
    });
    await page.goto('/index.html');
    const sync = page.locator('#syncbtn');
    const button = page.getByRole('button', { name: 'Синхронизировать с Яндекс Диском' });
    await expect(button).toContainText(/↻ Диск\s*✓09:56/);
    const header = page.locator('.top', { has: page.getByRole('heading', { name: 'Кошелёк' }) });
    await expect(header.locator('#syncbtn')).toBeVisible();
    if (wideFont) {
      // Stress the compact header with a wider fallback font, independent of OS.
      await page.addStyleTag({ content: '.top:has(.petb) h1 { font-family: monospace; letter-spacing: .45px; } .sync-caption :is(b,em) { font-family: monospace; }' });
    }
    await expect(page.locator('.syncrow #syncbtn')).toHaveCount(0);
    await expect(button).toHaveAttribute('aria-description', 'Последняя синхронизация: 09:56');
    await expect(button).not.toContainText('Обновить');
    if (width === 320) {
      await expect(header.getByRole('button', { name: 'Вернуть монстрика' })).toBeVisible();
      await expect(button.locator('.sync-arrow')).toBeHidden();
    }
    const time = button.locator('.sync-time');
    await expect(time).toBeVisible();
    await expect(time).toHaveText('09:56');
    const settings = header.getByRole('button', { name: 'Настройки' });
    const settingsBox = await settings.boundingBox();
    const box = await button.boundingBox();
    const heading = await header.locator('h1').boundingBox();
    const timeBox = await time.boundingBox();
    const captionBox = await button.locator('.sync-caption').boundingBox();
    expect(timeBox.y).toBeGreaterThanOrEqual(captionBox.y + captionBox.height);
    for (const part of [timeBox, captionBox]) {
      expect(part.x).toBeGreaterThanOrEqual(box.x + 1);
      expect(part.x + part.width).toBeLessThanOrEqual(box.x + box.width - 1);
      expect(part.y + part.height).toBeLessThanOrEqual(box.y + box.height);
    }
    expect(box.x).toBeGreaterThanOrEqual(heading.x + heading.width);
    expect(box.x + box.width).toBeLessThanOrEqual(settingsBox.x);
    expect(settingsBox.x + settingsBox.width).toBeLessThanOrEqual(width - 6);
    expect(settingsBox.width).toBeGreaterThanOrEqual(44);
    const headingLines = await header.locator('h1').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    });
    expect(headingLines).toBe(1);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(await header.locator('h1').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(Math.ceil(heading.width));
    expect(calls).toBeGreaterThanOrEqual(1);

    await button.click();
    try {
      await expect.poll(() => !!releaseFailure).toBe(true);
      await expect(sync).toHaveAttribute('aria-description', 'Синхронизирую…');
      expect(await sync.boundingBox()).toEqual(box);
      expect(await settings.boundingBox()).toEqual(settingsBox);
    } finally { releaseFailure?.(); }
    const retry = page.getByRole('button', { name: 'Повторить синхронизацию с Яндекс Диском' });
    await expect(retry).toContainText('!');
    expect(await retry.boundingBox()).toEqual(box);
    await retry.click();
    await expect(button).toContainText(/↻ Диск\s*✓09:56/);
    expect(calls).toBe(3);
    const tabs = page.locator('#tabs');
    for (const name of ['История', 'Анализ', 'План']) {
      await tabs.getByText(name, { exact: true }).click();
      const otherHeader = page.locator('.top', { has: page.getByRole('heading', { name, exact: true }) });
      await expect(otherHeader).toBeVisible();
      await expect(sync).toHaveCount(0);
      await expect(otherHeader.getByRole('button', { name: 'Настройки' })).toBeVisible();
    }
    if (width === 390) {
      // Returning to the app on another tab still runs the existing automatic sync.
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect.poll(() => calls).toBe(4);
      await expect(sync).toHaveCount(0);
    }
    await tabs.getByText('Кошелёк', { exact: true }).click();
    await expect(header.locator('#syncbtn')).toBeVisible();
    await expect(header.locator('.sync-time')).toHaveText('09:56');
  });
}
