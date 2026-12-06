/**
 * Полный UI/layout-аудит со скриншотами.
 * Запуск: npx playwright test -c playwright.ui-audit.config.js
 * Артефакты: ui-audit-out/
 */
const { test, expect } = require('@playwright/test');
const { startIncome } = require('../helpers/income-editor');
const fs = require('fs');
const path = require('path');
const {
  WIDTHS, TABLET, DESKTOP, seed, go, box, pageOverflowX, sheetOverflowX,
  tapIssues, overlappingPairs, shot, outDir, MIN_AMOUNT_W, MIN_TAP, waitSheetReady,
} = require('../helpers/ui-audit');

const ROOT = outDir(process.env.UI_AUDIT_NAME || 'full');
const defects = [];

function note(priority, title, detail, shotPath) {
  defects.push({ priority, title, detail, shot: shotPath || null });
}

function writeReport() {
  const md = [
    '# UI/UX аудит считалОчки',
    '',
    'Дата прогона: ' + new Date().toISOString(),
    '',
    '## Найденные дефекты',
    '',
  ];
  if (!defects.length) md.push('_Автоматические проверки критичных пересечений/переполнений не нашли новых дефектов в этом прогоне._', '');
  else {
    for (const d of defects) {
      md.push(`### [${d.priority}] ${d.title}`, '', d.detail, '');
      if (d.shot) md.push(`![screenshot](${path.relative(ROOT, d.shot)})`, '');
    }
  }
  md.push('## Покрытие', '',
    '- Ширины: ' + WIDTHS.join(', ') + ', tablet 768, desktop 1280',
    '- Экраны: Кошелёк, История, подразделы анализа и плана, простой/полный режим',
    '- Формы: трата, обязательный платёж, источник дохода, настройки, монстрик',
    '- Состояния: пустые/заполненные, длинные названия, большие/дробные суммы, FX',
    '- Проверки: overflow-x, размеры поля суммы при валюте, tap targets, пересечения ключевых узлов, screenshot comparison',
    '');
  fs.writeFileSync(path.join(ROOT, 'REPORT.md'), md.join('\n'));
  fs.writeFileSync(path.join(ROOT, 'defects.json'), JSON.stringify(defects, null, 2));
}

test.afterAll(() => { writeReport(); });

test.describe('UI audit full', () => {
  test.describe.configure({ mode: 'serial' });

  for (const w of WIDTHS) {
    test(`адаптив и overflow @${w}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 740 });
      await seed(page);
      const tabs = [
        ['home', 'home', null, null],
        ['hist', 'hist', null, null],
        ['an', 'an', null, () => { analysisSection = 'overview'; }],
        ['an-categories', 'an', null, () => { analysisSection = 'categories'; }],
        ['an-trend', 'an', null, () => { analysisSection = 'trend'; }],
        ['plan-m', 'plan', 'm', () => { itab = 'pay'; }],
        ['plan-p', 'plan', 'p', () => { itab = 'pay'; }],
        ['plan-income', 'plan', null, () => { itab = 'inc'; }],
        ['plan-savings', 'plan', null, () => { itab = 'save'; }],
        ['plan-vacations', 'plan', null, () => { itab = 'vac'; }],
        ['plan-budget', 'plan', null, () => { itab = 'budget'; }],
        ['simple-home', 'home', null, () => { S.simple = true; save(); }],
      ];
      for (const [name, tabName, ptabName, patch] of tabs) {
        await go(page, tabName, ptabName, patch);
        const ox = await pageOverflowX(page);
        const file = path.join(ROOT, 'screens', `tab-${name}-${w}.png`);
        await shot(page, file);
        if (ox) note('P0', `Горизонтальный overflow на ${name} @${w}`, 'document.scrollWidth > clientWidth', file);
        expect(ox, `${name}@${w}`).toBe(false);
      }
    });
  }

  test('валюта платежа: геометрия и скриншоты до/после выбора', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page);
    await go(page, 'plan', 'p');
    await page.locator('[data-a=newPlan][data-k=r]').click();
    await waitSheetReady(page);
    await page.fill('#p_name', 'Очень длинное название обязательного платежа ипотека');
    await page.fill('#p_amt', '5000.50');
    const closedFile = path.join(ROOT, 'screens', 'bill-currency-closed-360.png');
    await shot(page, closedFile);
    const closed = await box(page, '#p_amt');
    const btn = await box(page, '[data-a=planCurShow]');
    expect(btn.x).toBeGreaterThan(closed.x + closed.w - 4);
    expect(Math.abs(btn.h - closed.h)).toBeLessThan(6);
    const gapBefore = await page.evaluate(() => {
      const a = document.querySelector('#p_amt'), c = document.querySelector('#p_cat');
      return c.getBoundingClientRect().top - a.getBoundingClientRect().bottom;
    });
    await page.locator('[data-a=planCurShow]').click();
    await expect(page.locator('#p_curlist')).toBeVisible();
    await waitSheetReady(page);
    const openFile = path.join(ROOT, 'screens', 'bill-currency-open-360.png');
    await shot(page, openFile);
    const open = await box(page, '#p_amt');
    if (open.w < MIN_AMOUNT_W) note('P0', 'Схлопывание #p_amt при списке валют', JSON.stringify({ closed, open }), openFile);
    expect(open.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
    expect(open.h).toBeLessThan(100);
    expect(await sheetOverflowX(page)).toBe(false);
    const gapAfter = await page.evaluate(() => {
      const a = document.querySelector('#p_amt'), c = document.querySelector('#p_cat');
      return c.getBoundingClientRect().top - a.getBoundingClientRect().bottom;
    });
    expect(Math.abs(gapAfter - gapBefore)).toBeLessThan(8);
    const overlaps = await overlappingPairs(page, ['#p_amt', '#p_name']);
    if (overlaps.length) note('P0', 'Пересечение #p_amt с названием', JSON.stringify(overlaps), openFile);
    expect(overlaps).toEqual([]);
  });

  test('валюта дохода: геометрия и скриншоты', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, () => { S.incomes = []; });
    await go(page, 'plan', 'p');
    await page.locator('[data-a=newPlan][data-k=i]').click();
    await waitSheetReady(page);
    await startIncome(page, 'own');
    await page.fill('#is_name', 'Очень длинное название источника дохода фриланс');
    await page.fill('#is_amount', '1234.56');
    await shot(page, path.join(ROOT, 'screens', 'income-currency-closed-360.png'));
    await page.locator('[data-a=isCurShow]').click();
    await expect(page.locator('#is_curlist')).toBeVisible();
    const openFile = path.join(ROOT, 'screens', 'income-currency-open-360.png');
    await shot(page, openFile);
    const open = await box(page, '#is_amount');
    if (open.w < 80) note('P0', 'Схлопывание #is_amount при списке валют', JSON.stringify(open), openFile);
    expect(open.w).toBeGreaterThanOrEqual(80);
    expect(await sheetOverflowX(page)).toBe(false);
  });

  test('пикер валюты 320–480 во всех темах data-theme/pet', async ({ page }) => {
    const themes = [
      { name: 'dark', run: () => { document.documentElement.setAttribute('data-theme', 'dark'); document.documentElement.classList.add('cheer'); } },
      { name: 'light', run: () => { document.documentElement.setAttribute('data-theme', 'light'); document.documentElement.classList.add('cheer'); } },
      { name: 'pet-slime', run: () => { document.documentElement.classList.add('cheer'); document.documentElement.setAttribute('data-pet', 'slime'); } },
    ];
    for (const w of WIDTHS) {
      for (const th of themes) {
        await page.setViewportSize({ width: w, height: 740 });
        await seed(page);
        await page.evaluate(th.run);
        await go(page, 'plan', 'p');
        await page.locator('[data-a=newPlan][data-k=r]').click();
        await waitSheetReady(page);
        await page.fill('#p_amt', '5000.50');
        await page.locator('[data-a=planCurShow]').click();
        await expect(page.locator('#p_curlist')).toBeVisible();
        await shot(page, path.join(ROOT, 'screens', `bill-cur-${th.name}-${w}.png`));
        const amt = await box(page, '#p_amt');
        expect(amt.w, `${th.name}@${w}`).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
        expect(await sheetOverflowX(page)).toBe(false);
        await page.locator('[data-a=close]').click();
      }
    }
  });

  test('пустые и заполненные состояния + экстремальные суммы', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await seed(page, () => {
      S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
      S.incomes = []; S.recur = []; S.entries = [];
    });
    await shot(page, path.join(ROOT, 'screens', 'empty-home-393.png'));
    expect(await pageOverflowX(page)).toBe(false);

    await seed(page, () => {
      S.accounts[0].start = 99999999.99;
      S.entries.push({ id: 'big', type: 'e', amt: 1234567.89, cat: 'rent', date: '2026-12-01', note: 'Крупная сумма с дробью', acc: 'a1', cls: 'need', oc: 'EUR', oa: 10000.55 });
      S.recur.push({ id: 'x', name: 'Супердлинноеназваниеобязательногоплатежабезпробелов', amt: 0.01, day: 1, cat: 'other', cur: 'GEL' });
    });
    await go(page, 'home');
    await shot(page, path.join(ROOT, 'screens', 'filled-extreme-home-393.png'));
    expect(await pageOverflowX(page)).toBe(false);
    await go(page, 'plan', 'p');
    await shot(page, path.join(ROOT, 'screens', 'filled-extreme-plan-393.png'));
    expect(await pageOverflowX(page)).toBe(false);
  });

  test('настройки, помощь, монстрик, темы питомцев', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await seed(page);
    await page.click('[data-a=settings]');
    await expect(page.locator('#ov .sheet')).toBeVisible();
    await shot(page, path.join(ROOT, 'screens', 'settings-412.png'));
    expect(await sheetOverflowX(page)).toBe(false);
    const taps = await tapIssues(page, '#ov .sheet');
    const tiny = taps.filter(t => t.h < 32 && t.w < 32);
    if (tiny.length) note('P2', 'Мелкие контролы в настройках', JSON.stringify(tiny.slice(0, 12)), path.join(ROOT, 'screens', 'settings-412.png'));
    await page.locator('[data-a=close]').click();

    await page.click('[data-a=help]');
    await shot(page, path.join(ROOT, 'screens', 'help-412.png'));
    await page.locator('[data-a=close]').click();

    await page.click('[data-a=petPick]');
    await expect(page.locator('#ov .sheet')).toBeVisible();
    await shot(page, path.join(ROOT, 'screens', 'pet-412.png'));
    expect(await sheetOverflowX(page)).toBe(false);
    // несколько тем оформления монстрика
    const kinds = await page.locator('[data-a=petKind]').all();
    for (let i = 0; i < Math.min(kinds.length, 4); i++) {
      await kinds[i].click();
      await shot(page, path.join(ROOT, 'screens', `pet-kind-${i}-412.png`));
    }
  });

  test('планшет и десктоп', async ({ page }) => {
    for (const vp of [TABLET, DESKTOP]) {
      await page.setViewportSize(vp);
      await seed(page);
      await shot(page, path.join(ROOT, 'screens', `home-${vp.width}.png`));
      expect(await pageOverflowX(page)).toBe(false);
      await go(page, 'plan', 'p');
      await page.locator('[data-a=newPlan][data-k=r]').click();
      await page.fill('#p_amt', '777.77');
      await page.locator('[data-a=planCurShow]').click();
      const open = await box(page, '#p_amt');
      expect(open.w).toBeGreaterThanOrEqual(MIN_AMOUNT_W);
      await shot(page, path.join(ROOT, 'screens', `bill-currency-${vp.width}.png`));
      await page.locator('[data-a=close]').click();
    }
  });

  test('крупный текст и светлая/тёмная тема data-theme', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page, () => {
      try { localStorage.setItem('sch-big', '1'); } catch (e) {}
    });
    await go(page, 'home', null, () => { bigApply(); });
    await shot(page, path.join(ROOT, 'screens', 'bigtext-360.png'));
    expect(await pageOverflowX(page)).toBe(false);

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.add('cheer');
    });
    await go(page, 'home');
    await shot(page, path.join(ROOT, 'screens', 'theme-light-360.png'));
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await go(page, 'home');
    await shot(page, path.join(ROOT, 'screens', 'theme-dark-360.png'));
  });

  test('визуальная регрессия ключевых экранов', async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page);
    await expect(page).toHaveScreenshot('audit-home-360.png', {
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    });
    await go(page, 'plan', 'p');
    await page.locator('[data-a=newPlan][data-k=r]').click();
    await page.fill('#p_amt', '5000.50');
    await page.locator('[data-a=planCurShow]').click();
    await expect(page.locator('#ov .sheet')).toHaveScreenshot('audit-bill-currency-open-360.png', {
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    });
  });

  test('доступность интерактива на главной (информативно)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seed(page);
    const taps = await tapIssues(page, null);
    fs.writeFileSync(path.join(ROOT, 'tap-targets-home.json'), JSON.stringify({ min: MIN_TAP, taps }, null, 2));
    // не валим CI из‑за известных мелких иконок в шапке — фиксируем как P2
    const severe = taps.filter(t => t.w < 24 || t.h < 24);
    if (severe.length) note('P2', 'Контролы меньше 24px на главной', JSON.stringify(severe.slice(0, 20)));
  });
});
