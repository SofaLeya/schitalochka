/**
 * Лёгкие UI/layout-проверки для обычной регрессии.
 * Полный визуальный аудит: tests/ui-audit/ + workflow ui-audit.yml
 */
const { test, expect } = require('@playwright/test');
const { startIncome, continueIncome } = require('./helpers/income-editor');
const {
  seed, go, box, pageOverflowX, sheetOverflowX, MIN_AMOUNT_W, waitSheetReady,
} = require('./helpers/ui-audit');

async function openBill(page) {
  await seed(page);
  await go(page, 'plan', 'p');
  await page.locator('[data-a=newPlan][data-k=r]').click();
  await expect(page.locator('#p_amt')).toBeVisible();
  await waitSheetReady(page);
}

async function openIncome(page) {
  await seed(page, () => { S.incomes = []; });
  await go(page, 'plan', 'inc');
  await page.locator('[data-a=newPlan][data-k=i]').click();
  await startIncome(page);
  await expect(page.locator('#is_amount')).toBeVisible();
  await waitSheetReady(page);
}

async function flowGap(page) {
  return page.evaluate(() => {
    const amt = document.querySelector('#p_amt, #is_amount, #f_amt');
    const below = document.querySelector('#p_cat, #is_basis, #f_note');
    if (!amt || !below) return null;
    return below.getBoundingClientRect().top - amt.getBoundingClientRect().bottom;
  });
}

async function assertCurOverlay(page, amtSel, btnSel, listSel) {
  const closedAmt = await box(page, amtSel);
  const closedBtn = await box(page, btnSel);
  const minW = amtSel === '#is_amount' ? 80 : MIN_AMOUNT_W;
  expect(closedAmt.w).toBeGreaterThanOrEqual(minW);
  expect(Math.abs(closedBtn.h - closedAmt.h)).toBeLessThan(2);
  expect(closedBtn.x).toBeGreaterThan(closedAmt.x + closedAmt.w - 4);
  const gapBefore = await flowGap(page);

  await page.locator(btnSel).click();
  await expect(page.locator(listSel)).toBeVisible();
  await waitSheetReady(page);
  const openAmt = await box(page, amtSel);
  const openBtn = await box(page, btnSel);
  const list = await box(page, listSel);
  expect(openAmt.w).toBeGreaterThanOrEqual(minW);
  expect(Math.abs(openAmt.w - closedAmt.w)).toBeLessThan(8);
  expect(openAmt.h).toBeLessThan(100);
  expect(Math.abs(openBtn.h - openAmt.h)).toBeLessThan(2);
  expect(list.y).toBeGreaterThanOrEqual(openBtn.y + openBtn.h - 2);

  const gapAfter = await flowGap(page);
  if (gapBefore != null && gapAfter != null) {
    // абсолютный список не должен раздвигать поток формы
    expect(Math.abs(gapAfter - gapBefore)).toBeLessThan(8);
  }

  const layout = await page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    const opaque = !m ? (bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') : (m[4] == null || Number(m[4]) >= 0.95);
    const r = el.getBoundingClientRect();
    const mid = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    const onTop = !!(mid && el.contains(mid));
    return { pos: cs.position, opaque, onTop };
  }, listSel);
  expect(layout.pos).toBe('absolute');
  expect(layout.opaque).toBe(true);
  expect(layout.onTop).toBe(true);
  expect(await sheetOverflowX(page)).toBe(false);
}

test.describe('UI layout critical', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('обязательный платёж: сумма и кнопка валюты, список-оверлей', async ({ page }) => {
    await openBill(page);
    await page.fill('#p_name', 'Ипотека длинное название');
    await page.fill('#p_amt', '5000.50');
    await page.selectOption('#p_cat', 'rent');
    await page.selectOption('#p_every', '3');
    await page.fill('#p_day', '12');
    await page.fill('#p_from', '2027-02');
    await assertCurOverlay(page, '#p_amt', '[data-a=planCurShow]', '#p_curlist');
    await expect(page.locator('#p_name')).toHaveValue('Ипотека длинное название');
    await expect(page.locator('#p_amt')).toHaveValue('5000.50');
    await expect(page.locator('#p_cat')).toHaveValue('rent');
    await expect(page.locator('#p_every')).toHaveValue('3');
    await expect(page.locator('#p_day')).toHaveValue('12');
    await expect(page.locator('#p_from')).toHaveValue('2027-02');
    await page.locator('[data-a=planCur][data-v=RUB]').click();
    await expect(page.locator('[data-a=planCurShow]')).toHaveText('₽');
    await expect(page.locator('#p_amt')).toHaveValue('5000.50');
    const afterPick = await box(page, '#p_amt');
    expect(afterPick.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
  });

  test('доход: сумма и кнопка валюты, список-оверлей', async ({ page }) => {
    await openIncome(page);
    await page.fill('#is_name', 'Фриланс длинное название');
    await page.fill('#is_amount', '1234.56');
    await continueIncome(page);
    await page.selectOption('#is_freq', 'monthly');
    await page.fill('#is_first', '15');
    await page.locator('[data-a=incomeBack]').click();
    await assertCurOverlay(page, '#is_amount', '[data-a=isCurShow]', '#is_curlist');
    await expect(page.locator('#is_name')).toHaveValue('Фриланс длинное название');
    await expect(page.locator('#is_amount')).toHaveValue('1234.56');
    await expect(page.locator('#is_freq')).toHaveValue('monthly');
    await expect(page.locator('#is_first')).toHaveValue('15');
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

  test('трата: единый пикер валюты рядом с суммой', async ({ page }) => {
    await seed(page);
    await page.click('.tabs .plus');
    await expect(page.locator('#f_amt')).toBeVisible();
    await waitSheetReady(page);
    await page.fill('#f_amt', '9999999.99');
    await page.fill('#f_note', 'Очень длинная заметка о покупке в магазине с подробностями');
    await assertCurOverlay(page, '#f_amt', '[data-a=curShow]', '#f_curlist');
    await page.locator('[data-a=curPick][data-v=EUR]').click();
    await expect(page.locator('#f_cur')).toHaveValue('EUR');
    await expect(page.locator('#f_amt')).toHaveValue('9999999.99');
    const after = await box(page, '#f_amt');
    expect(after.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
  });

  for (const width of [320, 390]) {
    test(`полоса типов записи сохраняет значки и положение на ${width} px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 740 });
      await seed(page);
      await page.locator('.tabs .plus').click();
      const amount = page.locator('#f_amt');
      const amountLabel = page.locator('label[for="f_amt"]');
      const strip = page.locator('#ov .seg.st4');
      const icons = strip.locator('.sti');
      await amount.fill('1200');
      await amount.focus();
      const mounted = await page.evaluateHandle(() =>
        [...document.querySelectorAll('#ov .sheet, #ov .expense-headbar, #ov .entry-body, #ov .expense-footer, #f_amt')]
      );
      await amount.evaluate(field => field.setSelectionRange(2, 2));

      for (const height of [740, 330, 740]) {
        await amount.focus();
        // Клавиатура Chromium на Android может сжимать только видимую область.
        await page.evaluate(height => {
          Object.defineProperty(visualViewport, 'height', { configurable: true, value: height });
          visualViewport.dispatchEvent(new Event('resize'));
        }, height);
        let reference;
        for (const label of ['Трата', 'Доход', 'Возврат', 'Перевод', 'Трата']) {
          const tab = strip.getByRole('button', { name: label, exact: true });
          if (!(await tab.evaluate(button => button.classList.contains('on')))) await tab.click();
          await expect(tab).toHaveClass('on');
          await expect(tab).toHaveAttribute('aria-pressed', 'true');
          await expect(amount).toHaveValue('1200');
          await expect(amount).toBeFocused();
          expect(await amount.evaluate(field => field.selectionStart)).toBe(2);
          expect(await mounted.evaluate(nodes => nodes.length === 5 && nodes.every(node => node.isConnected))).toBe(true);
          expect(await page.locator('#ov .entry-content').evaluate(panel => panel.getAnimations().length)).toBe(0);
          await expect(amount).toBeInViewport();
          const field = await amount.boundingBox();
          await expect(amountLabel).toBeVisible();
          await expect(amountLabel).toHaveText('Сумма');
          await expect(amountLabel).toBeInViewport();
          expect(field.y + field.height).toBeLessThanOrEqual(height);
          await expect(icons).toHaveText(['−', '+', '↩︎', '⇄']);

          const layout = await strip.evaluate(element => {
            const rect = node => {
              const { x, y, width, height } = node.getBoundingClientRect();
              return [x, y, width, height].map(value => Math.round(value * 10) / 10);
            };
            return {
              sheet: rect(element.closest('.sheet')),
              strip: rect(element),
              footer: rect(document.querySelector('#ov .expense-footer')),
              amountLabel: rect(document.querySelector('label[for="f_amt"]')).slice(0, 2),
              amountRow: rect(document.querySelector('#f_amt').parentElement),
              icons: [...element.querySelectorAll('.sti')].map(rect),
            };
          });
          expect(layout.strip[1]).toBeGreaterThanOrEqual(0);
          expect(layout.strip[1] + layout.strip[3]).toBeLessThan(height);
          for (const [, , iconWidth, iconHeight] of layout.icons) {
            expect(iconWidth).toBeGreaterThan(0);
            expect(iconHeight).toBe(iconWidth);
          }
          const colors = await icons.evaluateAll(elements =>
            elements.map(element => getComputedStyle(element).backgroundColor)
          );
          expect(new Set(colors).size).toBe(4);
          if (reference) expect(layout, label).toEqual(reference);
          reference ??= layout;
          expect(await sheetOverflowX(page)).toBe(false);
        }
      }
    });
  }

  test('узкий экран 320: платёж и доход без схлопывания', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openBill(page);
    await page.fill('#p_amt', '100.01');
    await assertCurOverlay(page, '#p_amt', '[data-a=planCurShow]', '#p_curlist');
    await page.locator('[data-a=close]').click();

    await openIncome(page);
    await page.fill('#is_amount', '50.5');
    await assertCurOverlay(page, '#is_amount', '[data-a=isCurShow]', '#is_curlist');
  });
});

test.describe('Переключение записи касанием', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 740 } });

  test('сумма не теряет фокус, а поля обновляются', async ({ page }) => {
    await seed(page);
    await page.locator('.tabs .plus').tap();
    const sheet = page.locator('#ov .entry-tabs-sheet');
    const amount = sheet.locator('#f_amt');
    await amount.fill('1200');
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 330 });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    let focusLost = false;
    await page.exposeFunction('recordAmountBlur', () => { focusLost = true; });
    await amount.evaluate(el => el.addEventListener('blur', () => window.recordAmountBlur()));
    const tabs = sheet.locator('.seg.st4');
    const expected = [
      ['Доход', '#f_catq'], ['Возврат', '#f_for'],
      ['Перевод', '#f_from'], ['Трата', '#f_split'],
    ];
    for (const [label, field] of expected) {
      await tabs.getByRole('button', { name: label, exact: true }).tap();
      await expect(sheet.locator(field)).toBeAttached();
      await expect(amount).toBeFocused();
      await expect(amount).toHaveValue('1200');
    }
    await expect(sheet.getByRole('button', { name: 'Сохранить', exact: true })).toBeInViewport();
    expect(focusLost).toBe(false);
  });
});
