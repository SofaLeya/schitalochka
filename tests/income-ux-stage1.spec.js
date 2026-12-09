const { test, expect } = require('@playwright/test');

async function openIncome(page, scenario = 'december') {
  await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('Income UX fixture marker missing');
    const script = 'window.__incomeFixture = ' + seedIncome.toString() + ';\n';
    await route.fulfill({ response, body: html.replace(marker, script + marker) });
  });
  await page.goto('/index.html');
  await page.evaluate(scenario => window.__incomeFixture(scenario), scenario);
  await page.locator('#tabs [data-v=plan]').click();
  await page.getByRole('button', { name: 'Доходы', exact: true }).click();
}

function seedIncome(scenario) {
  T = '2026-12-18';
  S = migrate({
    cur: 'RUB', onb: 1, setup: 1, seenVer: APP_VER, demo: false, simple: false,
    accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }],
    planFrom: '2026-12-01', rules: [], recur: [], periods: [], entries: [], incomes: [],
  });
  S.ui = { hideVacations: false };
  S.rucal = {};
  S.nopet = true;
  S.g2L = 1;
  const job = (id, name, amount, share, days) => ({
    id, name, amt: amount, day: 1,
    source: {
      kind: 'tk', freq: 'twice', basis: 'month', planMode: 'auto', method: 'fixed',
      amount, net: true, share, dates: days, shift: true, start: '2026-12-01', secondId: id + 'rest',
    },
  });
  const entry = (id, iid, amt, date, payYm) => ({ id, iid, amt, date, payYm, type: 'i', cat: 'salary', acc: 'a1' });
  if (scenario !== 'empty') {
    S.incomes = [job('mayak', 'Маяк', 70000, 34000 / 700, [1, 23]), job('line', 'Линия', 28000, 13000 / 280, [1, 25])];
    S.incomes[1].source.rateShare = 0.5;
    S.entries = [
      entry('mayak-dec', 'mayak', 34000, '2026-12-10', '2026-12'),
      entry('line-dec', 'line', 13000, '2026-12-10'),
    ];
  }
  if (scenario === 'edge') {
    S.incomes[1].source.dates[1] = 23;
    S.entries = [
      entry('mayak-dec', 'mayak', 33000.25, '2026-12-10', '2026-12'),
      { ...entry('skipped', 'line', 13000, '2026-12-01', '2026-12'), skip: true },
      { ...entry('expense', 'line', 13000, '2026-12-01', '2026-12'), type: 'e' },
    ];
  }
  if (scenario === 'legacy') {
    S.incomes = [
      { id: 'old', name: 'Старая зарплата', day: 20, amt: 10000 },
      { id: 'freelance', name: 'Подработка', source: { kind: 'side', planMode: 'ledger', freq: 'irregular', basis: 'payment' } },
      { id: 'archived', name: 'Прошлая работа', source: { kind: 'tk', archived: true } },
    ];
    S.entries = [
      entry('old-fact', 'old', 9900, '2026-12-17'),
      entry('side-fact', 'freelance', 1010.5, '2026-12-14'),
      entry('archived-fact', 'archived', 18000, '2026-12-14'),
      { ...entry('refund', 'old', 300, '2026-12-16'), cat: 'refund' },
    ];
  }
  closeSheet(true);
  tab = 'home';
  itab = 'near';
  incomeViewMonth = null;
  save();
  render();
  window.__lateIncome = () => {
    T = '2027-01-12';
    S.entries.push(entry('mayak-early', 'mayak', 32500.5, T, '2027-01'));
    render();
  };
  window.__incomeData = () => JSON.stringify([S.incomes, S.entries, S.rules, S.periods, S.ui]);
}

const numeric = value => Number(value.replace(/[^\d,]/g, '').replace(',', '.'));

async function assertTotals(page, received, expected) {
  const overview = page.locator('.income-overview');
  expect(numeric(await overview.locator('.income-month-total').innerText())).toBe(received + expected);
  const split = overview.locator('.income-split strong');
  expect((await split.allInnerTexts()).map(numeric)).toEqual([received, expected]);
  await expect(overview.getByRole('progressbar')).toHaveAttribute('value', String(received + expected ? Math.round(received / (received + expected) * 100) : 0));
}

async function checkListSum(page, received, expected) {
  const dialog = page.getByRole('dialog', { name: 'Все выплаты' });
  await expect(dialog).toBeVisible();
  expect(numeric(await dialog.locator('.income-detail-foot .amt').innerText())).toBe(received + expected);
  const sum = async selector => (await dialog.locator(selector).allInnerTexts()).reduce((a, value) => a + numeric(value), 0);
  expect(await sum('.income-payment[data-status=received] .amt')).toBe(received);
  expect(await sum('.income-payment:not([data-status=received]) .amt')).toBe(expected);
  for (const section of await dialog.locator('.income-detail-section').all()) {
    const dates = await section.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime));
    expect(dates).toEqual([...new Set(dates)].sort());
  }
  return dialog;
}

test('income UX: December breakdown, grouped dates, early January, settings and month navigation', async ({ page }) => {
  await openIncome(page);
  const before = await page.evaluate(() => window.__incomeData());
  await expect(page.getByRole('heading', { name: 'Доход за месяц на руки' })).toBeVisible();
  await assertTotals(page, 47000, 98000);
  await expect(page.locator('.income-hero')).toContainText(/Январские выплаты досрочно · 47\s000 ₽/);
  const all = page.getByRole('button', { name: 'Все выплаты · 6' });
  await all.click();
  const dialog = await checkListSum(page, 47000, 98000);
  await expect(dialog.locator('.income-payment')).toHaveCount(6);
  await expect(dialog.getByText('Январская выплата досрочно', { exact: true })).toHaveCount(2);
  await expect(dialog.locator('.income-day').first().getByRole('listitem')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Закрыть список выплат' }).click();
  const card = page.locator('.income-source-card').filter({ hasText: 'Маяк' });
  await expect(card).toContainText(/70\s000 ₽/);
  await card.locator('.income-source-value').click();
  await expect(page.getByRole('heading', { name: 'Маяк', exact: true })).toBeVisible();
  await page.locator('[data-a=incomeSection][data-v=pay]').click();
  await expect(page.locator('#is_name')).toHaveValue('Маяк');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Следующий месяц' }).click();
  await expect(page.locator('.income-month-nav')).toContainText('Январь 2027');
  await assertTotals(page, 0, 51000);
  await expect(page.getByRole('button', { name: 'Все выплаты · 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Предыдущий месяц' }).click();
  await expect(all).toBeVisible();
  expect(await page.evaluate(() => window.__incomeData())).toBe(before);
});

test('income UX: actual amounts, overdue and skipped entries, all closest payouts, late receipt counted once', async ({ page }) => {
  await openIncome(page, 'edge');
  await assertTotals(page, 33000.25, 111000);
  const next = page.locator('.income-next');
  await expect(next.getByRole('heading')).toHaveText('Ближайшие выплаты');
  await expect(next.locator('.income-next-date')).toHaveText('23 декабря');
  await expect(next.locator('div.row:not(.plan-section-head) > .grow')).toHaveText(['Маяк', 'Линия']);
  await expect(next.getByText('Просрочено · 1')).toBeVisible();
  await page.getByRole('button', { name: 'Все выплаты · 6' }).click();
  const dialog = await checkListSum(page, 33000.25, 111000);
  await expect(dialog.locator('.income-payment[data-status=overdue]')).toContainText('Линия');
  await expect(dialog.getByText('Январская выплата досрочно')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__lateIncome());
  await expect(page.locator('.income-month-nav')).toContainText('Январь 2027');
  await assertTotals(page, 32500.5, 51000);
  await page.getByRole('button', { name: 'Все выплаты · 3' }).click();
  await checkListSum(page, 32500.5, 51000);
  await expect(dialog.locator('.income-payment[data-status=received]')).toContainText('Маяк');
  await expect(dialog.locator('time').first()).toHaveAttribute('datetime', '2027-01-12');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Предыдущий месяц' }).click();
  await assertTotals(page, 33000.25, 77000);
  await expect(next.getByText('Просрочено · 4')).toBeVisible();
  await page.getByRole('button', { name: 'Все выплаты · 5' }).click();
  await checkListSum(page, 33000.25, 77000);
  await expect(dialog.getByText('Январская выплата досрочно')).toHaveCount(1);
});

test('income UX: confirming a payment in the existing flow moves it to received', async ({ page }) => {
  await openIncome(page);
  await page.getByRole('button', { name: 'Ближайшее', exact: true }).click();
  await page.getByRole('button', { name: 'Календарь', exact: true }).click();
  await page.locator('[data-a=toggle][data-id=linerest]').click();
  const confirm = page.locator('.dlg');
  await expect(confirm.getByText(/Сколько пришло:/)).toBeVisible();
  await confirm.getByRole('textbox').fill('14000,5');
  await confirm.getByRole('button', { name: 'Записать' }).click();
  await page.getByRole('button', { name: 'Доходы', exact: true }).click();
  await assertTotals(page, 61000.5, 83000);
  await expect(page.locator('.income-next-date')).toHaveText('23 декабря');
  await page.getByRole('button', { name: 'Все выплаты · 6' }).click();
  const dialog = await checkListSum(page, 61000.5, 83000);
  await expect(dialog.locator('.income-day').filter({ hasText: '18 декабря' })).toContainText(/14\s000,5 ₽/);
});

test('income UX: empty month and receipts from legacy, ledger and archived sources', async ({ page }) => {
  await openIncome(page, 'legacy');
  await assertTotals(page, 28910.5, 0);
  await page.getByRole('button', { name: 'Все выплаты · 3' }).click();
  const dialog = await checkListSum(page, 28910.5, 0);
  await expect(dialog.getByText('Прошлая работа')).toBeVisible();
  await expect(dialog.getByText('Ещё ожидается')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Предыдущий месяц' }).click();
  await expect(page.locator('.income-month-nav')).toContainText('Ноябрь 2026');

  await openIncome(page, 'empty');
  await assertTotals(page, 0, 0);
  await expect(page.locator('.income-next')).toContainText('В этом месяце выплат нет');
  await page.getByRole('button', { name: 'Все выплаты · 0' }).click();
  await checkListSum(page, 0, 0);
  await expect(dialog.getByText('В этом месяце выплат нет.')).toBeVisible();
});

test('income UX: both views fit mobile viewports and keep large touch targets', async ({ page }, testInfo) => {
  await openIncome(page);
  async function checkLayout(selectors) {
    const result = await page.evaluate(selectors => {
      const visible = selectors.flatMap(selector => Array.from(document.querySelectorAll(selector)));
      const width = document.documentElement.clientWidth;
      return {
        outside: visible.filter(el => {
          const box = el.getBoundingClientRect();
          return box.left < 0 || box.right > width + 1 || el.scrollWidth > el.clientWidth + 1;
        }).map(el => el.className),
        smallButtons: visible.filter(el => el.tagName === 'BUTTON' && (el.offsetHeight < 44 || el.offsetWidth < 44)).length,
        pageOverflow: document.documentElement.scrollWidth > width,
      };
    }, selectors);
    expect(result).toEqual({ outside: [], smallButtons: 0, pageOverflow: false });
  }
  for (const [width, height] of [[320, 568], [320, 740], [360, 740], [375, 750], [390, 844], [414, 896], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await checkLayout(['.income-overview', '.income-overview button', '.income-hero', '.income-source-value']);
    const screenshot = process.env.INCOME_STAGE1_SCREENSHOTS && (width === 320 && height === 740 || width === 430);
    if (screenshot) await page.screenshot({ path: testInfo.outputPath('income-' + width + '.png') });
    await page.getByRole('button', { name: 'Все выплаты · 6' }).click();
    await checkLayout(['.income-detail-sheet', '.income-payment', '.income-detail-foot', '.income-detail-head button']);
    if (screenshot) await page.screenshot({ path: testInfo.outputPath('payments-' + width + '.png') });
    await page.getByRole('button', { name: 'Закрыть список выплат' }).click();
  }
});
