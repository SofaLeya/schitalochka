/**
 * Лёгкие UI/layout-проверки для обычной регрессии.
 * Полный визуальный аудит: tests/ui-audit/ + workflow ui-audit.yml
 */
const { test, expect } = require('@playwright/test');
const {
  seed, go, box, pageOverflowX, sheetOverflowX, MIN_AMOUNT_W,
} = require('./helpers/ui-audit');

async function openBill(page) {
  await seed(page);
  await go(page, 'plan', 'p');
  await page.locator('[data-a=newPlan][data-k=r]').click();
  await expect(page.locator('#p_amt')).toBeVisible();
}

async function openIncome(page) {
  await seed(page, () => { S.incomes = []; });
  await go(page, 'plan', 'p');
  await page.locator('[data-a=newPlan][data-k=i]').click();
  await expect(page.locator('#is_amount')).toBeVisible();
}

test.describe('UI layout critical', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('обязательный платёж: сумма не схлопывается при открытии валют', async ({ page }) => {
    await openBill(page);
    await page.fill('#p_name', 'Ипотека длинное название');
    await page.fill('#p_amt', '5000.50');
    await page.selectOption('#p_cat', 'rent');
    await page.selectOption('#p_every', '3');
    await page.fill('#p_day', '12');
    await page.fill('#p_from', '2027-02');
    const closed = await box(page, '#p_amt');
    expect(closed.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    await page.locator('[data-a=planCurShow]').click();
    await expect(page.locator('#p_curlist')).toBeVisible();
    const open = await box(page, '#p_amt');
    expect(open.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(open.w).toBeGreaterThanOrEqual(closed.w - 8);
    expect(open.h).toBeLessThan(100);
    // поля формы сохранились
    await expect(page.locator('#p_name')).toHaveValue('Ипотека длинное название');
    await expect(page.locator('#p_amt')).toHaveValue('5000.50');
    await expect(page.locator('#p_cat')).toHaveValue('rent');
    await expect(page.locator('#p_every')).toHaveValue('3');
    await expect(page.locator('#p_day')).toHaveValue('12');
    await expect(page.locator('#p_from')).toHaveValue('2027-02');
    expect(await sheetOverflowX(page)).toBe(false);
    // выбор валюты и повторное открытие не ломает сумму
    await page.locator('[data-a=planCur][data-v=RUB]').click();
    await expect(page.locator('[data-a=planCurShow]')).toHaveText('₽');
    await expect(page.locator('#p_amt')).toHaveValue('5000.50');
    const afterPick = await box(page, '#p_amt');
    expect(afterPick.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
  });

  test('доход: сумма не схлопывается при открытии валют', async ({ page }) => {
    await openIncome(page);
    await page.fill('#is_name', 'Фриланс длинное название');
    await page.fill('#is_amount', '1234.56');
    await page.selectOption('#is_freq', 'monthly');
    await page.fill('#is_first', '15');
    const closed = await box(page, '#is_amount');
    expect(closed.w).toBeGreaterThanOrEqual(100);
    await page.locator('[data-a=isCurShow]').click();
    await expect(page.locator('#is_curlist')).toBeVisible();
    const open = await box(page, '#is_amount');
    expect(open.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(open.h).toBeLessThan(80);
    await expect(page.locator('#is_name')).toHaveValue('Фриланс длинное название');
    await expect(page.locator('#is_amount')).toHaveValue('1234.56');
    await expect(page.locator('#is_freq')).toHaveValue('monthly');
    await expect(page.locator('#is_first')).toHaveValue('15');
    expect(await sheetOverflowX(page)).toBe(false);
  });

  test('главные вкладки без горизонтального переполнения', async ({ page }) => {
    await seed(page);
    for (const t of ['home', 'hist', 'an', 'plan']) {
      await go(page, t, t === 'plan' ? 'm' : null);
      expect(await pageOverflowX(page), 'overflow on ' + t).toBe(false);
    }
    await go(page, 'home', null, () => { S.simple = true; save(); });
    expect(await pageOverflowX(page)).toBe(false);
  });

  test('трата: форма суммы и валютный select не ломают ряд', async ({ page }) => {
    await seed(page);
    await page.click('.tabs .plus');
    await expect(page.locator('#f_amt')).toBeVisible();
    await page.fill('#f_amt', '9999999.99');
    await page.fill('#f_note', 'Очень длинная заметка о покупке в магазине с подробностями');
    const amt = await box(page, '#f_amt');
    expect(amt.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(await sheetOverflowX(page)).toBe(false);
    // если есть выбор валюты — открыть select не должен схлопнуть сумму
    const cur = page.locator('#f_cur');
    if (await cur.count()) {
      await cur.selectOption('EUR');
      const after = await box(page, '#f_amt');
      expect(after.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
      await expect(page.locator('#f_amt')).toHaveValue('9999999.99');
    }
  });

  test('узкий экран 320: платёж и доход без схлопывания', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openBill(page);
    await page.fill('#p_amt', '100.01');
    await page.locator('[data-a=planCurShow]').click();
    const bill = await box(page, '#p_amt');
    expect(bill.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(await sheetOverflowX(page)).toBe(false);
    await page.locator('[data-a=close]').click();

    await openIncome(page);
    await page.fill('#is_amount', '50.5');
    await page.locator('[data-a=isCurShow]').click();
    const inc = await box(page, '#is_amount');
    expect(inc.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(await sheetOverflowX(page)).toBe(false);
  });
});
