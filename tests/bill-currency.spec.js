const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('Bill currency probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__billProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__billProbe());
}

test('USD base + 5000 RUB bill at 100 RUB/USD plans 50 USD', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 }; // 100 RUB = 1 USD
    RT = null;
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'home', cur: 'RUB' }];
    S.entries = [];
    S.rules = [];
    S.incomes = [];
    const base = recurBase(S.recur[0]);
    const month = perMonth(S.recur[0]);
    const plan = fullPlan();
    const items = plannedItems('2026-12-01', 40).filter(e => e.kind === 'out' && e.id === 'mort');
    return { base, month, fixed: plan.fixed, itemAmt: items[0] && items[0].amt, itemNative: items[0] && items[0].native, itemCur: items[0] && items[0].cur };
  });
  expect(x).toEqual({ base: 50, month: 50, fixed: 50, itemAmt: 50, itemNative: 5000, itemCur: 'RUB' });
});

test('old bills without cur keep base-currency meaning; rate changes do not rewrite history', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-05';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    S.recur = [
      { id: 'old', name: 'Связь', amt: 20, day: 3, cat: 'comms' },
      { id: 'fx', name: 'Ипотека', amt: 5000, day: 12, cat: 'home', cur: 'RUB' }
    ];
    S.entries = [{ id: 'paid', type: 'e', amt: 48, oa: 4800, oc: 'RUB', cat: 'home', date: '2026-11-12', note: 'Ипотека', rid: 'fx', cls: 'need', acc: defAcc() }];
    const oldBase = recurBase(S.recur[0]);
    const before = recurBase(S.recur[1]);
    const hist = S.entries[0].amt;
    S.mrate = { RUB: 0.02 };
    const after = recurBase(S.recur[1]);
    return { oldBase, before, after, hist };
  });
  expect(x.oldBase).toBe(20);
  expect(x.before).toBe(50);
  expect(x.after).toBe(100);
  expect(x.hist).toBe(48);
});

test('invalid own rate falls back to last available rate and keeps bill in plan', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.incomes = [{ id: 'sal', name: 'Зарплата', amt: 2000, day: 25 }];
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    S.entries = [];
    const info = rateInfo('RUB');
    const base = recurBase(S.recur[0]);
    const month = perMonth(S.recur[0]);
    const fixed = fullPlan().fixed;
    const notes = recurFxNotes();
    return {
      missing: recurRateMissing('RUB'),
      approx: recurRateApprox('RUB'),
      src: info.src,
      base: base,
      month: month,
      fixed: fixed,
      missN: notes.miss.length,
      approxN: notes.approx.length
    };
  });
  expect(x.missing).toBe(false);
  expect(x.approx).toBe(true);
  expect(x.src).toBe('rough');
  expect(x.base).toBeGreaterThan(0);
  expect(x.month).toBe(x.base);
  expect(x.fixed).toBe(x.base);
  expect(x.missN).toBe(0);
  expect(x.approxN).toBe(1);
});

test('UI: currency switch keeps category, account, every and from', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [
      { id: 'a1', name: 'Основная карта', type: 'main', start: 500 },
      { id: 'pig', name: 'Платежи', type: 'save', start: 100 }
    ];
    S.recur = [];
    S.entries = [];
    S.incomes = [{ id: 'sal', name: 'Зарплата', amt: 2000, day: 25 }];
    closeSheet(); save(); tab = 'plan'; itab = 'payments'; render();
  });
  await page.locator('[data-a=newPlan][data-k=r]').click();
  await page.fill('#p_name', 'Ипотека');
  await page.fill('#p_amt', '5000');
  await page.selectOption('#p_cat', 'rent');
  await page.selectOption('#p_every', '3');
  await page.fill('#p_day', '12');
  await page.fill('#p_from', '2027-02');
  await page.selectOption('#p_acc', 'pig');
  await page.locator('[data-a=planCurShow]').click();
  await expect(page.locator('#p_curlist')).toBeVisible();
  await page.locator('[data-a=planCur][data-v=RUB]').click();
  await expect(page.locator('[data-a=planCurShow]')).toHaveText('₽');
  await expect(page.locator('#p_name')).toHaveValue('Ипотека');
  await expect(page.locator('#p_amt')).toHaveValue('5000');
  await expect(page.locator('#p_cat')).toHaveValue('rent');
  await expect(page.locator('#p_every')).toHaveValue('3');
  await expect(page.locator('#p_day')).toHaveValue('12');
  await expect(page.locator('#p_from')).toHaveValue('2027-02');
  await expect(page.locator('#p_acc')).toHaveValue('pig');
  await expect(page.locator('#p_fx')).toContainText(/≈\s*50/);
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
  const saved = await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('podkopka-v1')).recur[0];
    return { name: r.name, amt: r.amt, cur: r.cur, cat: r.cat, every: r.every, day: r.day, from: r.from, acc: r.acc };
  });
  expect(saved).toEqual({ name: 'Ипотека', amt: 5000, cur: 'RUB', cat: 'rent', every: 3, day: 12, from: '2027-02', acc: 'pig' });
});

test('UI: approx FX bill stays in fixed plan and shows warning', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 500 }];
    S.incomes = [{ id: 'sal', name: 'Зарплата', amt: 3000, day: 25 }];
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    S.entries = [];
    window.__fxSnap = function () {
      return {
        fixed: fullPlan().fixed,
        base: recurBase(S.recur[0]),
        approx: recurRateApprox('RUB'),
        missing: recurRateMissing('RUB')
      };
    };
    closeSheet(); save(); tab = 'plan'; itab = 'payments'; render();
  });
  await expect(page.locator('[data-fx=approx]')).toBeVisible();
  await expect(page.locator('[data-fx=approx]')).toContainText(/примерн/i);
  const nums = await page.evaluate(() => window.__fxSnap());
  expect(nums.missing).toBe(false);
  expect(nums.approx).toBe(true);
  expect(nums.base).toBeGreaterThan(0);
  expect(nums.fixed).toBe(nums.base);
});

test('UI: changing base currency keeps old bill monetary meaning', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 500 }];
    S.incomes = [{ id: 'sal', name: 'Зарплата', amt: 2000, day: 25 }];
    // старый платёж без cur: 20 USD по смыслу
    S.recur = [{ id: 'old', name: 'Связь', amt: 20, day: 3, cat: 'conn' }];
    S.entries = [];
    window.__fxBill = function () {
      const r = S.recur[0];
      return { cur: r.cur, amt: r.amt, native: recurNative(r), payCur: recurCur(r), baseCur: baseCur() };
    };
    closeSheet(); save(); tab = 'home'; render();
  });
  await page.click('[data-a=settings]');
  await page.locator('.ux-settings[data-v=money]').click();
  await page.click('[data-a=curOpen]');
  await page.selectOption('#s_cur', 'EUR');
  await page.click('#ov [data-a=close]');
  const after = await page.evaluate(() => window.__fxBill());
  expect(after.baseCur).toBe('EUR');
  expect(after.cur).toBe('USD');
  expect(after.payCur).toBe('USD');
  expect(after.amt).toBe(20);
  expect(after.native).toBe(20);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).recur[0]);
  expect(stored).toMatchObject({ amt: 20, cur: 'USD' });
});

test('bill form currency button and equivalent hint', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    S.recur = [];
    S.entries = [];
    sh = { id: null, k: 'r', d: { name: '', amt: '', day: '', cat: 'home', cur: 'USD' } };
    planSheet();
  });
  await expect(page.locator('[data-a=planCurShow]')).toHaveText('$');
  await page.fill('#p_amt', '5000');
  await page.locator('[data-a=planCurShow]').click();
  await page.locator('[data-a=planCur][data-v=RUB]').click();
  await expect(page.locator('[data-a=planCurShow]')).toHaveText('₽');
  await expect(page.locator('#p_fx')).toContainText(/≈\s*50/);
  await page.fill('#p_name', 'Ипотека');
  await page.fill('#p_day', '12');
  await page.locator('#fm button[type=submit]').click();
  const saved = await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('podkopka-v1')).recur[0];
    return { amt: r.amt, cur: r.cur };
  });
  expect(saved).toEqual({ amt: 5000, cur: 'RUB' });
});

test('pay FX bill from free money locks historical amount; undo restores', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-12';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    S.accounts = [{ id: 'a1', name: 'Свободные деньги', type: 'main', start: 200 }];
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'home', cur: 'RUB' }];
    S.entries = [];
    const expected = recurBase(S.recur[0]);
    S.entries.push({ id: 'p1', type: 'e', amt: expected, oa: 5000, oc: 'RUB', cat: 'home', date: T, note: 'Ипотека', rid: 'mort', cls: 'need', acc: 'a1' });
    const balAfter = balance();
    const hist = S.entries[0].amt;
    const done = doneFor('rid', 'mort', '2026-12');
    S.mrate = { RUB: 0.02 };
    const stillHist = S.entries[0].amt;
    const future = recurBase(S.recur[0]);
    S.entries = S.entries.filter(e => e.rid !== 'mort');
    const balBack = balance();
    return { expected, balAfter, hist, stillHist, future, balBack, done };
  });
  expect(x.expected).toBe(50);
  expect(x.balAfter).toBe(150);
  expect(x.hist).toBe(50);
  expect(x.stillHist).toBe(50);
  expect(x.future).toBe(100);
  expect(x.balBack).toBe(200);
  expect(x.done).toBe(true);
});

test('pay FX bill from piggy in another currency without double conversion', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-12';
    S.cur = 'USD';
    S.mrate = { RUB: 0.01, EUR: 1.1 };
    S.accounts = [
      { id: 'a1', name: 'Свободные деньги', type: 'main', start: 100 },
      { id: 'pig', name: 'Платежи', type: 'save', start: 100, cur: 'EUR' }
    ];
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'home', cur: 'RUB', acc: 'pig' }];
    S.entries = [];
    const base = recurBase(S.recur[0]); // 50 USD
    // Payment from EUR piggy: charge ~50/1.1 EUR, store base 50 USD
    const eurNat = Math.round((base / rateOf('EUR')) * 100) / 100;
    S.entries.push({
      id: 'p1', type: 'e', amt: base, oa: 5000, oc: 'RUB', ca: eurNat,
      cat: 'home', date: T, note: 'Ипотека', rid: 'mort', cls: 'need', acc: 'pig'
    });
    const pigBal = accBalN(accById('pig'));
    const free = balance();
    return { base, eurNat, pigBal, free, fixed: fullPlan().fixed, fromAcc: fullPlan().fromAcc };
  });
  expect(x.base).toBe(50);
  expect(x.free).toBe(100);
  expect(x.fromAcc).toBe(50);
  expect(x.fixed).toBe(0);
  expect(Math.abs(x.pigBal - (100 - x.eurNat)) < 0.02).toBe(true);
});
