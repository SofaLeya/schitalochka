const { test, expect } = require('@playwright/test');

for (const width of [320, 390]) {
  test(`короткая кнопка Диска показывает время и запускает синхронизацию на ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.clock.setFixedTime(new Date(2026, 11, 8, 9, 56));
    await page.addInitScript(() => {
      localStorage.setItem('podkopka-v1', JSON.stringify({
        v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
        cur: 'RUB', accounts: [{ id: 'm', name: 'Основная карта', type: 'main', start: 8000 }],
        entries: [], recur: [], incomes: [], rules: [], rare: [],
      }));
      localStorage.setItem('yd-sync', JSON.stringify({ tok: 'fixture', mod: 'unchanged', sent: 1, chg: 1 }));
    });
    await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
    let calls = 0, releaseFailure;
    await page.route('https://cloud-api.yandex.net/v1/disk/resources?**', async route => {
      calls++;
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
    await expect(button).toContainText(/↻ Диск\s*✓ · 09:56/);
    await expect(button).not.toContainText('Обновить');
    const box = await button.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(calls).toBe(1);

    await button.click();
    try {
      await expect.poll(() => !!releaseFailure).toBe(true);
      await expect(sync).toContainText('Синхронизирую');
    } finally { releaseFailure?.(); }
    const retry = page.getByRole('button', { name: 'Повторить синхронизацию с Яндекс Диском' });
    await expect(retry).toContainText('Повторить');
    await retry.click();
    await expect(button).toContainText(/↻ Диск\s*✓ · 09:56/);
    expect(calls).toBe(3);
  });
}
