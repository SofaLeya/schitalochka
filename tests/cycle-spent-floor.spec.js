const { test, expect } = require('@playwright/test');

const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';
const LOAD = `function loadBase(entries, extra){
  extra = extra || {};
  T = '2026-12-25';
  S.demo = false; S.simple = false; S.irreg = false; S.planFrom = '2026-12-01';
  S.accounts = extra.accounts || [{id:'main',type:'main',start:20000},{id:'save',type:'save',start:0}];
  S.incomes = [{id:'sal',name:'Зарплата',amt:50000,day:10}];
  S.rules = []; S.recur = []; S.rare = extra.rare || [];
  S.entries = [{id:'pay',type:'i',amt:50000,date:'2026-12-10',acc:'main',iid:'sal',payYm:'2026-12',cat:'salary'}].concat(entries || []);
  PI_C = null;
}
`;

async function probe(page, scenario) {
  await page.clock.setFixedTime(new Date(today + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    await route.fulfill({ response, body: html.replace(MARKER, LOAD + 'window.__cycleFloor = ' + scenario.toString() + ';\n' + MARKER) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__cycleFloor());
}

test('трата 1000 и возврат 1500: цикл 70500 и лимит 3525', async ({ page }) => {
  for (const linked of [true, false]) {
    const r = await probe(page, new Function(`
      loadBase([
        {id:'e',type:'e',amt:1000,date:'2026-12-20',acc:'main',cat:'food'},
        {id:'rf',type:'i',amt:1500,date:'2026-12-21',acc:'main',cat:'refund',for:${linked ? "'e'" : "'none'"}}
      ]);
      var cp = cycleDayPlan();
      var pd = perDay();
      var spentToday = Math.max(0, dayNet(T).v);
      var fx = cashGapForecast();
      return {
        bal: balance(),
        cash: cashPlanSpent(cp.start, T),
        month: lifeNet(monthEntries('2026-12')),
        cp: cp, pd: pd,
        limit: dayLimitNow(),
        left: homeTodayLeft(pd, spentToday),
        ordinary: cashGapOrdinaryLimit(),
        fxStart: fx.walk.start,
        gap: fx.gap
      };
    `));
    // 20000+50000-1000+1500=70500. 10.12→30.12=20 дней. 70500/20=3525.
    // cashPlanSpent остаётся -500; цикл восстанавливает max(0, spent).
    expect(r.bal).toBe(70500);
    expect(r.cash).toBe(-500);
    expect(r.month).toBe(0);
    expect(r.cp.start).toBe('2026-12-10');
    expect(r.cp.next).toBe('2026-12-30');
    expect(r.cp.days).toBe(20);
    expect(r.cp.spent).toBe(0);
    expect(r.cp.free).toBe(70500);
    expect(r.cp.v).toBe(3525);
    expect(r.limit).toBe(3525);
    expect(r.left).toBe(3525);
    expect(r.ordinary).toBe(1600);
    expect(r.fxStart).toBe(70500);
    expect(r.gap).toBe(false);
  }
});

test('возврат меньше или равен трате не меняет бюджет цикла', async ({ page }) => {
  const less = await probe(page, () => {
    loadBase([
      { id: 'e', type: 'e', amt: 1000, date: '2026-12-20', acc: 'main', cat: 'food' },
      { id: 'rf', type: 'i', amt: 400, date: '2026-12-21', acc: 'main', cat: 'refund', for: 'e' }
    ]);
    const cp = cycleDayPlan();
    return { bal: balance(), cash: cashPlanSpent(cp.start, T), cp };
  });
  // 20000+50000-1000+400=69400; spent 600; free 70000; 70000/20=3500
  expect(less.bal).toBe(69400);
  expect(less.cash).toBe(600);
  expect(less.cp.spent).toBe(600);
  expect(less.cp.free).toBe(70000);
  expect(less.cp.v).toBe(3500);

  const equal = await probe(page, () => {
    loadBase([
      { id: 'e', type: 'e', amt: 1000, date: '2026-12-20', acc: 'main', cat: 'food' },
      { id: 'rf', type: 'i', amt: 1000, date: '2026-12-21', acc: 'main', cat: 'refund', for: 'none' }
    ]);
    const cp = cycleDayPlan();
    return { bal: balance(), cash: cashPlanSpent(cp.start, T), cp };
  });
  expect(equal.bal).toBe(70000);
  expect(equal.cash).toBe(0);
  expect(equal.cp.free).toBe(70000);
  expect(equal.cp.v).toBe(3500);
});

test('возврат прошлого цикла, в копилку и по редкому расходу', async ({ page }) => {
  const prev = await probe(page, () => {
    loadBase([
      { id: 'old', type: 'e', amt: 1000, date: '2026-12-05', acc: 'main', cat: 'food' },
      { id: 'rf', type: 'i', amt: 1000, date: '2026-12-21', acc: 'main', cat: 'refund', for: 'old' }
    ]);
    const cp = cycleDayPlan();
    return { bal: balance(), cash: cashPlanSpent(cp.start, T), cp };
  });
  // 20000-1000+50000+1000=70000; привязанный возврат расхода до цикла не входит в cash window.
  expect(prev.bal).toBe(70000);
  expect(prev.cash).toBe(0);
  expect(prev.cp.free).toBe(70000);
  expect(prev.cp.v).toBe(3500);

  const piggy = await probe(page, () => {
    loadBase([
      { id: 'e', type: 'e', amt: 1000, date: '2026-12-20', acc: 'main', cat: 'food' },
      { id: 'rf', type: 'i', amt: 1500, date: '2026-12-21', acc: 'save', cat: 'refund', for: 'e' }
    ]);
    const cp = cycleDayPlan();
    return { bal: balance(), save: accBalN(accById('save')), cash: cashPlanSpent(cp.start, T), cp };
  });
  // Свободные 69000; копилка 1500; кассовая трата 1000; бюджет цикла 70000.
  expect(piggy.bal).toBe(69000);
  expect(piggy.save).toBe(1500);
  expect(piggy.cash).toBe(1000);
  expect(piggy.cp.free).toBe(70000);
  expect(piggy.cp.v).toBe(3500);

  const rare = await probe(page, () => {
    loadBase([
      { id: 'e', type: 'e', amt: 1000, date: '2026-12-20', acc: 'main', cat: 'health', note: 'Annual' },
      { id: 'rf', type: 'i', amt: 1500, date: '2026-12-21', acc: 'main', cat: 'refund', for: 'e' }
    ], { rare: [{ id: 'rare', cat: 'health', name: 'Annual', amt: 12000 }] });
    const cp = cycleDayPlan();
    return { bal: balance(), cash: cashPlanSpent(cp.start, T), cp };
  });
  const rareReserve = 1000 * 20 / 30.4;
  expect(rare.bal).toBe(70500);
  expect(rare.cash).toBe(0);
  expect(rare.cp.spent).toBe(0);
  expect(rare.cp.days).toBe(20);
  expect(rare.cp.rare).toBeCloseTo(rareReserve, 6);
  expect(rare.cp.free).toBeCloseTo(70500 - rareReserve, 6);
  expect(rare.cp.v).toBeCloseTo((70500 - rareReserve) / 20, 6);
});

test('лимит цикла совпадает на главной, в прогнозе и у монстрика', async ({ page }) => {
  const state = {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false, nopet: false, g2L: 1,
    pet: { name: 'Вупсень' }, cur: 'RUB', planFrom: '2026-12-01', planHistRestored: 1,
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 20000 }],
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 50000, day: 10 }],
    recur: [], rules: [], rare: [],
    entries: [
      { id: 'pay', type: 'i', amt: 50000, date: '2026-12-10', acc: 'main', iid: 'sal', payYm: '2026-12', cat: 'salary' },
      { id: 'e', type: 'e', amt: 1000, date: '2026-12-20', acc: 'main', cat: 'food' },
      { id: 'rf', type: 'i', amt: 1500, date: '2026-12-21', acc: 'main', cat: 'refund', for: 'none' }
    ],
    carry: [], skips: [], ruleZero: {}
  };
  await page.clock.setFixedTime(new Date(today + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const hook = `window.__CF={limit(){return dayLimitNow()},left(){var pd=perDay(),spent=Math.max(0,dayNet(T).v);return homeTodayLeft(pd,spent)},cycle(){return cycleDayPlan()},ordinary(){return cashGapOrdinaryLimit()},fx(){var f=cashGapForecast();return {start:f.walk.start,ordinary:f.ordinary,gap:f.gap}},money(n){return money(n)}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, hook + MARKER) });
  });
  await page.addInitScript(s => localStorage.setItem('podkopka-v1', JSON.stringify(s)), state);
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__CF);
  const canon = await page.evaluate(() => ({
    limit: window.__CF.limit(), left: window.__CF.left(), cycle: window.__CF.cycle(),
    ordinary: window.__CF.ordinary(), fx: window.__CF.fx()
  }));
  expect(canon.cycle.free).toBe(70500);
  expect(canon.cycle.v).toBe(3525);
  expect(canon.limit).toBe(3525);
  expect(canon.left).toBe(3525);
  expect(canon.fx.start).toBe(70500);
  expect(canon.ordinary).toBe(1600);
  expect(canon.fx.ordinary).toBe(1600);
  expect(canon.fx.gap).toBe(false);
  await expect(page.locator('.hero')).toContainText('70 500');
  await expect(page.locator('.hero')).toContainText('3 525');
  await expect(page.locator('.card.monster')).toContainText('3 525');
  await page.getByText('План', { exact: true }).last().click();
  const forecastCard = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(forecastCard).toContainText('23 февраля');
  await expect(forecastCard).toContainText('свободных денег хватит');
});
