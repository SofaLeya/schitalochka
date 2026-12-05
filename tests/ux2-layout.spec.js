const { test, expect } = require('@playwright/test');
const { seed, pageOverflowX, sheetOverflowX } = require('./helpers/ui-audit');

async function standardWallet(page) {
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.g2L = 9;
    S.cur = 'RUB';
    S.accounts = [
      { id: 'a1', type: 'main', name: 'Основная карта', start: 28450 },
      { id: 'a2', type: 'other', name: 'Вторая карта', start: 3400, live: true, planSpend: true },
      { id: 'pig', type: 'save', name: 'Отпуск', start: 8500, goal: 60000 },
    ];
    S.incomes = [{ id: 'salary', name: 'Зарплата', amt: 92000, day: 25 }];
    S.recur = [{ id: 'rent', name: 'Квартплата', amt: 22000, day: 10, cat: 'rent' }];
    S.entries = [{ id: 'coffee', type: 'e', amt: 260, cat: 'cafe', acc: 'a1', date: T, note: 'Кофе' }];
  });
}

for (const height of [480, 568]) {
  test(`стандартный монстрик целиком над навигацией на 320 × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await standardWallet(page);
    const art = page.locator('.monster .mbox > svg');
    await expect(art).toBeVisible();
    const [bounds, nav] = await Promise.all([art.boundingBox(), page.locator('#tabs').boundingBox()]);
    await expect(art).toHaveAttribute('height', '104');
    expect(Math.abs(bounds.height - 104)).toBeLessThan(0.1);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(nav.y);
    expect(await pageOverflowX(page)).toBe(false);
    await expect(page.locator('.hero .stat .tile-stars')).toHaveCount(3);
  });
}

test('обзор копилки открывает перевод на выбранный счёт', async ({ page }) => {
  await standardWallet(page);
  await page.getByRole('button', { name: 'Обзор: Отпуск' }).click();
  await expect(page.locator('#ov .ux-value')).toContainText('8 500');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Пополнить' }).click();
  await expect(dialog.locator('#f_from')).toHaveValue('a1');
  await expect(dialog.locator('#f_to')).toHaveValue('pig');
  await expect(await sheetOverflowX(page)).toBe(false);
});

test('фильтры открываются отдельно и применяют выбранный счёт', async ({ page }) => {
  await standardWallet(page);
  await page.locator('#tabs [data-v=hist]').click();
  await expect(page.locator('#hlist')).toContainText('Кофе');
  await page.getByRole('button', { name: 'Фильтры' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('summary').filter({ hasText: 'Счёт' }).click();
  await dialog.locator('#h_acc').selectOption('a2');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#hlist')).not.toContainText('Кофе');
});

test('новая навигация открывает план, анализ и настройки на 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await standardWallet(page);
  await page.locator('#tabs [data-v=plan]').click();
  const plan = page.getByRole('group', { name: 'Разделы плана' });
  await expect(plan.getByRole('button')).toHaveText(['Календарь', 'Доходы', 'Платежи', 'Копилки', 'Отпуска', 'Бюджет']);
  for (const name of ['Доходы', 'Платежи', 'Копилки', 'Отпуска', 'Бюджет', 'Календарь']) {
    await plan.getByRole('button', { name, exact: true }).click();
    expect(await pageOverflowX(page), name).toBe(false);
  }
  await page.locator('#tabs [data-v=an]').click();
  await page.getByRole('button', { name: 'Категории', exact: true }).click();
  await expect(page.locator('[data-a=catHist]')).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Динамика', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Расходы по дням месяца' })).toBeVisible();
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.locator('.ux-settings[data-k=look] > summary').click();
  await page.locator('[data-a=optMotion]').click();
  await expect(page.locator('html')).toHaveClass(/ux-motion-off/);
  expect(await sheetOverflowX(page)).toBe(false);
});
