const { test, expect } = require('@playwright/test');
const { continueIncome, startIncome } = require('./helpers/income-editor');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('Income currency probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__incFxProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__incFxProbe());
}

test('USD base + 1000 EUR income at 1.1 plans 1100 USD after tax-free net', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, RUB: 0.01 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.incomes = [{
      id: 'job', name: 'Фриланс', amt: 1000, day: 15, cur: 'EUR',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1, share: 50, days: [1, 2, 3, 4, 5], hours: 8, method: 'days', shift: false, secondId: '', cur: 'EUR' }
    }];
    S.recur = [];
    S.entries = [];
    const row = incomeRows('2026-12').find(r => r.parent === 'job' || r.id === 'job');
    return {
      cur: incomeCur(S.incomes[0]),
      native: incomeNativeExpected(row, '2026-12'),
      base: incomeBaseExpected(row, '2026-12'),
      planInc: fullPlan().inc
    };
  });
  expect(x).toEqual({ cur: 'EUR', native: 1000, base: 1100, planInc: 1100 });
});

test('taxes are computed in source currency then converted to base', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    RT = null;
    S.incomes = [{
      id: 'sal', name: 'Зарплата', amt: 8700, day: 10, cur: 'RUB',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 10000, net: false, tax: 13, start: '2026-11-01', dates: [10], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'RUB' }
    }];
    const row = incomeRows('2026-12')[0];
    return { native: incomeNativeExpected(row, '2026-12'), base: incomeBaseExpected(row, '2026-12'), net: sourceNet(S.incomes[0].source) };
  });
  expect(x.net).toBe(8700);
  expect(x.native).toBe(8700);
  expect(x.base).toBe(87);
});

test('two incomes in EUR/GEL and bill in RUB convert independently', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, GEL: 0.35, RUB: 0.01 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.incomes = [
      { id: 'a', name: 'EUR job', amt: 1000, day: 5, cur: 'EUR', source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [5], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' } },
      { id: 'b', name: 'GEL job', amt: 2000, day: 20, cur: 'GEL', source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 2000, net: true, tax: 0, start: '2026-11-01', dates: [20], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'GEL' } }
    ];
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    S.entries = [];
    const fp = fullPlan();
    return { inc: fp.inc, fixed: fp.fixed, day: planCalcVal(fp) };
  });
  expect(x.inc).toBe(1000 * 1.1 + 2000 * 0.35); // 1100 + 700 = 1800
  expect(x.fixed).toBe(50);
  expect(x.day).toBeGreaterThan(0);
});

test('UI: income currency button keeps form fields; receipt locks historical rate', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-15';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 100 }];
    S.incomes = [];
    S.recur = [];
    S.entries = [];
    S.rules = [];
    window.__incLock = function () {
      const e = S.entries.find(x => x.iid);
      const before = e && e.amt;
      S.mrate = { EUR: 2 };
      const future = incomeBaseExpected(S.incomes[0], '2027-01');
      return { before: before, still: e && e.amt, future: future, oa: e && e.oa, oc: e && e.oc };
    };
    closeSheet(); save(); tab = 'plan'; ptab = 'p'; render();
  });
  await page.locator('[data-a=newPlan][data-k=i]').click();
  await startIncome(page, 'own');
  await page.selectOption('#is_kind', 'freelance');
  await page.fill('#is_name', 'Фриланс');
  await page.fill('#is_amount', '1000');
  await continueIncome(page);
  await page.selectOption('#is_freq', 'monthly');
  await page.fill('#is_first', '15');
  await page.locator('[data-a=incomeBack]').click();
  await page.selectOption('#is_basis', 'payment');
  await page.locator('[data-a=isCurShow]').click();
  await page.locator('[data-a=isCur][data-v=EUR]').click();
  await expect(page.locator('[data-a=isCurShow]')).toHaveText('€');
  await expect(page.locator('#is_name')).toHaveValue('Фриланс');
  await expect(page.locator('#is_amount')).toHaveValue('1000');
  await expect(page.locator('#is_freq')).toHaveValue('monthly');
  await expect(page.locator('#is_first')).toHaveValue('15');
  await expect(page.locator('#is_fx')).toContainText(/≈\s*1[\s\u00a0]?100|≈\s*1100/);
  await continueIncome(page);
  await continueIncome(page);
  await expect(page.locator('#ov .sheet')).toBeHidden();

  const saved = await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('podkopka-v1')).incomes[0];
    return { amt: r.amt, cur: r.cur || (r.source && r.source.cur), amount: r.source.amount, shift: r.source.shift };
  });
  expect(saved).toEqual({ amt: 1000, cur: 'EUR', amount: 1000, shift: false });

  // Mark received via UI: open Месяц and click Пришло → entry sheet for FX
  await page.locator('[data-a=ptab][data-v=m]').click();
  await page.locator('[data-a=toggle][data-k=i]').first().click();
  await expect(page.locator('#f_amt')).toBeVisible();
  await expect(page.locator('#f_cur')).toHaveValue('EUR');
  await expect(page.locator('#f_fx')).toContainText(/≈|курс/i);
  await page.fill('#f_amt', '1000');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();

  const locked = await page.evaluate(() => window.__incLock());
  expect(locked.oc).toBe('EUR');
  expect(locked.oa).toBe(1000);
  expect(locked.before).toBe(1100);
  expect(locked.still).toBe(1100);
  expect(locked.future).toBe(2000);
});

test('simple and full modes keep income currencies; expected income does not change balance', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    S.demo = false; S.setup = 1; S.onb = 1;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 500 }];
    S.incomes = [{
      id: 'job', name: 'EUR', amt: 1000, day: 15, cur: 'EUR',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
    }];
    S.recur = [];
    S.entries = [];
    S.simple = true;
    const balSimple = balance();
    const curSimple = incomeCur(S.incomes[0]);
    S.simple = false;
    const balFull = balance();
    const curFull = incomeCur(S.incomes[0]);
    const planned = fullPlan().inc;
    return { balSimple, balFull, curSimple, curFull, planned, start: 500 };
  });
  expect(x.balSimple).toBe(500);
  expect(x.balFull).toBe(500);
  expect(x.curSimple).toBe('EUR');
  expect(x.curFull).toBe('EUR');
  expect(x.planned).toBe(1100);
});

test('changing base currency stamps income without cur', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 100 }];
    S.incomes = [{ id: 'old', name: 'Зарплата', amt: 2000, day: 10 }];
    S.recur = [];
    S.entries = [];
    window.__incCur = function () {
      const r = S.incomes[0];
      return { cur: r.cur, sourceCur: r.source && r.source.cur, amt: r.amt, base: baseCur(), payCur: incomeCur(r) };
    };
    closeSheet(); save(); tab = 'home'; render();
  });
  await page.click('[data-a=settings]');
  await page.locator('.ux-settings[data-k=money] > summary').click();
  await page.click('[data-a=curOpen]');
  await page.selectOption('#s_cur', 'EUR');
  await page.click('#ov [data-a=close]');
  const after = await page.evaluate(() => window.__incCur());
  expect(after.base).toBe('EUR');
  expect(after.cur).toBe('USD');
  expect(after.payCur).toBe('USD');
  expect(after.amt).toBe(2000);
});
