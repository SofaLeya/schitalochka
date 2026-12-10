const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { waitSheetReady } = require('./helpers/ui-audit');

const key = 'podkopka-v1';
const APP_VER = '2026-11-20a';
const shotDir = path.join(__dirname, '../docs/compact-accounts-nav/screenshots');
const walletBootMarker = '})();\n/* Новая версия на сайте:';
const walletBoot = 'toast=function(){};window.__walletNav=function(){return{depth:NAV.walletDepth||0,child:!!NAV.walletChild,page:NAV.walletPage||\'\'}};\n';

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

async function openApp(page, { simple = false, extraAccounts = [] } = {}) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(walletBootMarker)) throw new Error('wallet boot marker missing');
    await route.fulfill({ response, body: html.replace(walletBootMarker, walletBoot + walletBootMarker) });
  });
  await page.addInitScript(({ key, accounts, simple, extraAccounts, APP_VER }) => {
    localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple, seenVer: APP_VER,
      cur: 'RUB', mrate: { USD: 95 }, accounts: accounts.concat(extraAccounts), entries: [
        { id: 'e1', type: 'i', amt: 15700, date: '2026-01-10', acc: 'alfa', note: 'Погашение' },
      ], dayLimit: 2140, recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    }));
  }, { key, accounts, simple, extraAccounts, APP_VER });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
  await expect(page.getByText('Что нового')).toHaveCount(0);
  await hideToast(page);
}

async function walletDepth(page) {
  return page.evaluate(() => window.__walletNav().depth);
}

async function hideToast(page) {
  await page.evaluate(() => {
    const t = document.getElementById('toast');
    if (!t) return;
    clearTimeout(t._h);
    t.hidden = true;
    t.style.display = 'none';
    t.textContent = '';
  });
}

async function shot(page, name, { scrollNav = false } = {}) {
  if (scrollNav) await page.locator('.ux-wallet-nav').scrollIntoViewIfNeeded();
  await waitSheetReady(page);
  await hideToast(page);
  await page.screenshot({ path: path.join(shotDir, name), fullPage: false });
}

function actionsBeforeList(page) {
  return page.evaluate(() => {
    const sheet = document.querySelector('.ux-wallet-page');
    const actions = sheet && sheet.querySelector('.ux-wallet-actions');
    const list = sheet && (sheet.querySelector('#acclist') || sheet.querySelector('.list'));
    if (!actions || !list) return null;
    return actions.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING;
  });
}

test('компактная навигация: главная, экраны, back, оба режима, план', async ({ page }) => {
  await openApp(page);
  const nav = page.locator('.ux-wallet-nav');
  await expect(nav.getByRole('button', { name: /Другие карты/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Копилки/ })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Долги/ })).toBeVisible();
  await expect(page.locator('#acclist')).toHaveCount(0);
  await shot(page, '01-home-compact.png', { scrollNav: true });

  await nav.getByRole('button', { name: /Другие карты/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Другие карты');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Тинькофф USD' })).toBeVisible();
  await expect(page.locator('.ux-wallet-actions [data-a=newCard]')).toBeVisible();
  expect(await actionsBeforeList(page)).toBeTruthy();
  await shot(page, '02-cards.png');
  await page.click('[data-a=walletBack]');
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);

  await nav.getByRole('button', { name: /Копилки/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Отпуск' })).toBeVisible();
  await expect(page.locator('.ux-wallet-actions [data-a=newDeposit]')).toBeVisible();
  await expect(page.locator('.ux-wallet-actions [data-a=newWithdraw]')).toBeVisible();
  await expect(page.locator('.ux-wallet-actions [data-a=newAcc]')).toBeVisible();
  expect(await actionsBeforeList(page)).toBeTruthy();
  await shot(page, '03-saves.png');
  await page.goBack();
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);

  await nav.getByRole('button', { name: /Долги/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Долги');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Кредитка Альфы' })).toBeVisible();
  await expect(page.locator('.ux-wallet-actions [data-a=newDebt]')).toBeVisible();
  expect(await actionsBeforeList(page)).toBeTruthy();
  await shot(page, '04-debts.png');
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
  await expect(page.getByRole('button', { name: /Открыть копилки в Кошельке/ })).toBeVisible();
  await shot(page, '05-plan-saves-link.png');
  await page.getByRole('button', { name: /Открыть копилки в Кошельке/ }).click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await page.click('[data-a=walletBack]');
});

test('суммы и стрелки выровнены вправо на 320–480', async ({ page }) => {
  await openApp(page, {
    extraAccounts: [{ id: 'big', name: 'Длинный запасной счёт', type: 'other', start: 12345678, live: false, planSpend: false }],
  });
  for (const width of [320, 360, 480]) {
    await page.setViewportSize({ width, height: 740 });
    const ok = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.ux-wallet-nav .ux-wallet-link')];
      if (rows.length < 3) return false;
      return rows.every(row => {
        const end = row.querySelector('.ux-wallet-end');
        const chev = row.querySelector('.ux-wallet-chev');
        const amt = row.querySelector('.amt');
        if (!end || !chev || !amt) return false;
        const rr = row.getBoundingClientRect(), er = end.getBoundingClientRect(), cr = chev.getBoundingClientRect();
        return er.right <= rr.right + 1 && cr.right <= rr.right + 1 && amt.getBoundingClientRect().right <= cr.left + 1;
      });
    });
    expect(ok, width + 'px').toBe(true);
  }
  await page.setViewportSize({ width: 360, height: 740 });
  await shot(page, '06-home-align-360.png', { scrollNav: true });
});

test('перерисовка формы не добавляет уровни history', async ({ page }) => {
  await openApp(page);
  await page.locator('.ux-wallet-nav [data-v=cards]').click();
  await page.click('.ux-wallet-actions [data-a=newCard]');
  await expect(page.locator('#a_name')).toBeVisible();
  expect(await walletDepth(page)).toBe(1);
  await page.selectOption('#a_cur', 'USD');
  await expect(page.locator('#a_ratehint')).toBeVisible();
  expect(await walletDepth(page)).toBe(1);
  await page.selectOption('#a_preset', 'reserve');
  expect(await walletDepth(page)).toBe(1);
  await page.click('#ov [data-a=close]');
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Другие карты');

  await page.locator('.ux-wallet-page .ux-account-row[data-acc=fix] [data-a=editAcc]').click();
  expect(await walletDepth(page)).toBe(1);
  await page.click('[data-a=askDel]');
  await expect(page.locator('[data-a=delAcc]')).toBeVisible();
  expect(await walletDepth(page)).toBe(1);
  await page.click('[data-a=noDel]');
  await expect(page.locator('#a_name')).toHaveValue('Запас на ремонт');
  expect(await walletDepth(page)).toBe(1);
  await page.goBack();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Другие карты');
  await page.goBack();
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);
});

test('архив fold обновляет sheet, не только главную', async ({ page }) => {
  await openApp(page, {
    extraAccounts: [{ id: 'arc', name: 'Старая карта', type: 'other', start: 0, archived: true, archivedAt: '2026-01-01', live: false, planSpend: false }],
  });
  await page.locator('.ux-wallet-nav [data-v=cards]').click();
  await expect(page.locator('.ux-wallet-page')).toBeVisible();
  await expect(page.locator('.ux-wallet-page')).toContainText('Старая карта');
  await page.locator('.ux-wallet-page [data-a=fold][data-v=archive]').click();
  await expect(page.locator('.ux-wallet-page [data-a=unarchiveAcc]')).toHaveCount(0);
  await page.locator('.ux-wallet-page [data-a=fold][data-v=archive]').click();
  await expect(page.locator('.ux-wallet-page')).toBeVisible();
  await expect(page.locator('.ux-wallet-page [data-a=unarchiveAcc][data-id=arc]')).toBeVisible();
});

test('вложенный back: обзор → правка → обзор → раздел', async ({ page }) => {
  await openApp(page);
  await page.locator('.ux-wallet-nav [data-v=save]').click();
  await page.locator('.ux-wallet-page .ux-account-row[data-acc=trip] [data-a=accountDetails]').click();
  await expect(page.locator('#ov .ux-value')).toContainText('62 400');
  await page.locator('#ov [data-a=editAcc]').click();
  await expect(page.locator('#a_name')).toHaveValue('Отпуск');
  await page.goBack();
  await expect(page.locator('#ov .ux-value')).toContainText('62 400');
  await expect(page.locator('#a_name')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await page.goBack();
  await expect(page.locator('.ux-wallet-page')).toHaveCount(0);
});

test('сохранение и отмена возвращают в раздел с актуальными данными', async ({ page }) => {
  await openApp(page);
  await page.locator('.ux-wallet-nav [data-v=save]').click();
  await page.click('.ux-wallet-actions [data-a=newAcc]');
  await page.fill('#a_name', 'Новая цель');
  await page.fill('#a_start', '1500');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Новая цель' })).toBeVisible();
  await expect(page.locator('.ux-wallet-page')).toContainText('1 500');

  await page.locator('.ux-wallet-page .ux-account-row[data-acc=gift] [data-a=editAcc]').click();
  await page.click('#ov [data-a=close]');
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Подарки' })).toBeVisible();
});

test('те же сценарии в режиме Учёт трат', async ({ page }) => {
  await openApp(page, { simple: true });
  await page.locator('.ux-wallet-nav [data-v=debt]').click();
  expect(await actionsBeforeList(page)).toBeTruthy();
  await page.locator('.ux-wallet-page .ux-account-row[data-acc=mom] [data-a=accountDetails]').click();
  await page.locator('#ov [data-a=editAcc]').click();
  await page.fill('#a_name', 'Маме обновлено');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Долги');
  await expect(page.locator('.ux-wallet-page .t', { hasText: 'Маме обновлено' })).toBeVisible();
});

test('пустые разделы оставляют создание', async ({ page }) => {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, APP_VER }) => {
    localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, seenVer: APP_VER,
      cur: 'RUB', accounts: [{ id: 'main', name: 'Основная карта', type: 'main', start: 10000 }],
      entries: [], dayLimit: 1000, recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    }));
  }, { key, APP_VER });
  await page.goto('/index.html');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Другие карты/ }).click();
  await expect(page.locator('.ux-wallet-actions [data-a=newCard]')).toBeVisible();
  await page.click('[data-a=walletBack]');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Копилки/ }).click();
  await expect(page.locator('.ux-wallet-actions [data-a=newAcc]')).toBeVisible();
  await page.click('[data-a=walletBack]');
  await page.locator('.ux-wallet-nav').getByRole('button', { name: /Долги/ }).click();
  await expect(page.locator('.ux-wallet-actions [data-a=newDebt]')).toBeVisible();
});
