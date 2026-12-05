const { test, expect } = require('@playwright/test');
const path = require('node:path');

const key = 'podkopka-v1';
const shotDir = path.join(__dirname, '../docs/compact-accounts-nav/screenshots');

const accounts = [
  { id: 'main', name: 'Основная карта', type: 'main', start: 84320 },
  { id: 'usd', name: 'Тинькофф USD', type: 'other', start: 420, cur: 'USD', live: false, planSpend: false },
  { id: 'fix', name: 'Запас на ремонт', type: 'other', start: 45000, live: false, planSpend: false },
  { id: 'trip', name: 'Отпуск', type: 'save', start: 62400, goal: 120000 },
  { id: 'cush', name: 'Подушка', type: 'save', start: 180000, goal: 250000 },
  { id: 'gift', name: 'Подарки', type: 'save', start: 8500 },
  { id: 'alfa', name: 'Кредитка Альфы', type: 'debt', start: -40000, dk: 'card' },
  { id: 'mom', name: 'Маме', type: 'debt', start: -8000, dk: 'person' },
];

async function openApp(page, { simple = false } = {}) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, accounts, simple }) => {
    localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple,
      cur: 'RUB', mrate: { USD: 95 }, accounts, entries: [
        { id: 'e1', type: 'i', amt: 15700, date: '2026-01-10', acc: 'alfa', note: 'Погашение' },
      ], dayLimit: 2140, recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    }));
  }, { key, accounts, simple });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
}

test('компактная навигация: главная, экраны, back, оба режима, план', async ({ page }) => {
  await openApp(page);
  const nav = page.locator('.ux-wallet-nav');
  await expect(nav.getByRole('button', { name: /Другие карты/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Копилки/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Долги/ })).toBeVisible();
  await expect(page.locator('#acclist')).toHaveCount(0);
  await page.screenshot({ path: path.join(shotDir, '01-home-compact.png'), fullPage: true });

  await nav.getByRole('button', { name: /Другие карты/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Другие карты');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Тинькофф USD' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Карта или счёт' })).toBeVisible();
  await page.screenshot({ path: path.join(shotDir, '02-cards.png'), fullPage: true });
  await page.click('[data-a=walletBack]');
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);

  await nav.getByRole('button', { name: /Копилки/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Отпуск' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Отложить' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Достать' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Копилка' })).toBeVisible();
  await page.screenshot({ path: path.join(shotDir, '03-saves.png'), fullPage: true });
  await page.goBack();
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);

  await nav.getByRole('button', { name: /Долги/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Долги');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Кредитка Альфы' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Долг' })).toBeVisible();
  await page.screenshot({ path: path.join(shotDir, '04-debts.png'), fullPage: true });
  await page.click('[data-a=walletBack]');

  await page.click('[data-a=setMode][data-v=simple]');
  await expect(page.locator('.ux-wallet-nav')).toBeVisible();
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Копилки/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await page.click('[data-a=walletBack]');

  await page.click('[data-a=setMode][data-v=full]');
  await page.locator('#tabs >> text=План').click();
  await page.click('[data-a=itab][data-v=save]');
  await expect(page.locator('#acclist')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Мои копилки/ })).toBeVisible();
  await page.screenshot({ path: path.join(shotDir, '05-plan-saves-link.png'), fullPage: true });
  await page.getByRole('button', { name: /Мои копилки/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await page.click('[data-a=walletBack]');
});

test('пустые разделы оставляют создание', async ({ page }) => {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
      cur: 'RUB', accounts: [{ id: 'main', name: 'Основная карта', type: 'main', start: 10000 }],
      entries: [], dayLimit: 1000, recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    }));
  }, key);
  await page.goto('/index.html');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Другие карты/ }).click();
  await expect(page.getByRole('button', { name: '＋ Карта или счёт' })).toBeVisible();
  await page.click('[data-a=walletBack]');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Копилки/ }).click();
  await expect(page.getByRole('button', { name: '＋ Копилка' })).toBeVisible();
  await page.click('[data-a=walletBack]');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Долги/ }).click();
  await expect(page.getByRole('button', { name: '＋ Долг' })).toBeVisible();
});
