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

test('missing explicit rate blocks planning conversion with NaN', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.cur = 'USD';
    S.mrate = { RUB: 0 };
    RT = null;
    S.recur = [{ id: 'mort', name: 'Ипотека', amt: 5000, day: 12, cat: 'home', cur: 'RUB' }];
    return { missing: recurRateMissing('RUB'), base: recurBase(S.recur[0]), month: perMonth(S.recur[0]) };
  });
  expect(x.missing).toBe(true);
  expect(Number.isNaN(x.base)).toBe(true);
  expect(x.month).toBe(0);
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
