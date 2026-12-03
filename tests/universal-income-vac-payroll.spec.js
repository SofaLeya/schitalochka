const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('vac-payroll probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__vp = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__vp());
}

/* Независимые эталоны (календарь РФ без авг-праздников 2026):
 * Авг 2026: 21 раб.день (пн–пт).
 * Отпуск 3–16.08: пропуск 10 раб.дней, все в 1–15.
 * Отпуск 17–28.08: пропуск 10 раб.дней, все в 16–31.
 * Пн/ср в авг: 9 дней; в отпуске 3–16: 4 дня (3,5,10,12).
 * Июл 2026: 23 раб.дня; стык 28.07–08.08: июл 28–31 (4), авг 3–7 (5).
 */

test('VP-1: monthly salary — one loss; first-half vacation hits only first twice slot', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    const monthly = {
      kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
      amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25],
      shift: false, calendar: 'ru', restPolicy: 'paidLeave'
    };
    const twice = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      method: 'fixed', share: 40, shift: false, calendar: 'ru', restPolicy: 'paidLeave'
    };
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['m', 't'], policies: { m: 'paidLeave', t: 'paidLeave' }
    }];
    S.incomes = [
      { id: 'm', name: 'M', day: 25, source: monthly },
      { id: 't', name: 'T', day: 25, source: twice }
    ];
    const mRow = incomeRows('2026-08').find(x => sourceRootId(x) === 'm' && !x.vacPay);
    const t0 = incomeRows('2026-08').find(x => sourceRootId(x) === 't' && x.slot === 0);
    const t1 = incomeRows('2026-08').find(x => sourceRootId(x) === 't' && x.slot === 1);
    const parts = perIncLossParts('t', '2026-08');
    return {
      mAdj: perIncAdj(mRow, '2026-08'),
      mNat: incomeNativeExpected(mRow, '2026-08'),
      t0: perIncAdj(t0, '2026-08'),
      t1: perIncAdj(t1, '2026-08'),
      tot: parts.tot, first: parts.first, second: parts.second,
      n0: incomeNativeExpected(t0, '2026-08'),
      n1: incomeNativeExpected(t1, '2026-08')
    };
  });
  /* 100000 * 10/21 → 47619.05 → r100 = 47600 */
  expect(r.mAdj).toBe(47600);
  expect(r.mNat).toBe(100000 - 47600);
  expect(r.tot).toBe(47600);
  expect(r.first).toBe(47600);
  expect(r.second).toBe(0);
  expect(r.t0).toBe(47600);
  expect(r.t1).toBe(0);
  expect(r.n0).toBe(40000 - 47600 < 0 ? 0 : 40000 - 47600); /* max(0,40000-47600)=0 */
  expect(r.n0).toBe(0);
  expect(r.n1).toBe(60000); /* вторая половина отработана полностью */
});

test('VP-2: second-half vacation reduces only second slot; worked first half kept', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
        method: 'fixed', share: 50, shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }
    }];
    S.periods = [{
      id: 'v2', kind: 'vac', from: '2026-08-17', to: '2026-08-28', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const a = incomeRows('2026-08').find(x => x.slot === 0);
    const b = incomeRows('2026-08').find(x => x.slot === 1);
    const parts = perIncLossParts('job', '2026-08');
    return {
      tot: parts.tot, first: parts.first, second: parts.second,
      adj0: perIncAdj(a, '2026-08'), adj1: perIncAdj(b, '2026-08'),
      n0: incomeNativeExpected(a, '2026-08'), n1: incomeNativeExpected(b, '2026-08')
    };
  });
  /* 10 раб.дней во 2-й половине: 100000*10/21 → 47600 */
  expect(r.first).toBe(0);
  expect(r.second).toBe(47600);
  expect(r.tot).toBe(47600);
  expect(r.adj0).toBe(0);
  expect(r.adj1).toBe(47600);
  expect(r.n0).toBe(50000);
  expect(r.n1).toBe(Math.max(0, 50000 - 47600));
});

test('VP-3: part-time 50k Mon/Wed 2h — only schedule days; payroll leave once', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    const src = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      days: [1, 3], hours: 2, method: 'hours', shift: false, share: 50,
      rateShare: 1, fullRateSalary: 50000, calendar: 'ru', restPolicy: 'paidLeave'
    };
    S.incomes = [{ id: 'side', name: 'Side', day: 25, source: src }];
    S.periods = [{
      id: 'v3', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['side'], policies: { side: 'paidLeave' }
    }];
    const parts = perIncLossParts('side', '2026-08');
    /* payroll path: adj=0; сумма слотов = payroll без дней отпуска */
    const rows = incomeRows('2026-08').filter(x => sourceRootId(x) === 'side' && !x.vacPay);
    const sumNat = rows.reduce((a, x) => a + incomeNativeExpected(x, x.sourceYM || '2026-08'), 0);
    const adjSum = rows.reduce((a, x) => a + perIncAdj(x, x.sourceYM || '2026-08'), 0);
    /* эталон без отпуска: 50000 * (2*9)/(8*normRu) — сравним «с отпуском» < «без» */
    S.periods = [];
    const sumFull = incomeRows('2026-08').filter(x => sourceRootId(x) === 'side' && !x.vacPay)
      .reduce((a, x) => a + incomeNativeExpected(x, x.sourceYM || '2026-08'), 0);
    return { parts, adjSum, sumNat, sumFull, miss: parts.tot };
  });
  /* 4 из 9 пн/ср: 50000*4/9 → 22222.… → 22200 */
  expect(r.parts.tot).toBe(22200);
  expect(r.adjSum).toBe(0); /* payroll уже исключил дни — без повторного perIncAdj */
  expect(r.sumNat).toBeLessThan(r.sumFull);
  expect(r.sumNat).toBeGreaterThan(0);
});

test('VP-4: month-boundary vacation splits loss by earning month', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-01'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25],
        shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }
    }];
    S.periods = [{
      id: 'vb', kind: 'vac', from: '2026-07-28', to: '2026-08-08', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const jul = perIncAdjTotal('job', '2026-07');
    const aug = perIncAdjTotal('job', '2026-08');
    return { jul, aug };
  });
  /* июл: 4/23*100000 → 17391 → 17400; авг: 5/21*100000 → 23810 → 23800 */
  expect(r.jul).toBe(17400);
  expect(r.aug).toBe(23800);
});

test('VP-5: day/shift/hour basis and irregular — no double cut; keep/pause', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    S.periods = [{
      id: 'v', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['day', 'irr', 'keep'], policies: { day: 'prorate', irr: 'pause', keep: 'keep' }
    }];
    S.incomes = [
      { id: 'day', name: 'Day', day: 28, source: { kind: 'npd', planMode: 'auto', freq: 'monthly', basis: 'day', amount: 3000, quantity: 10, net: true, tax: 0, start: '2026-01-01', dates: [28], calendar: 'none', restPolicy: 'prorate', days: [1, 2, 3, 4, 5] } },
      { id: 'irr', name: 'Irr', day: 1, source: { kind: 'freelance', planMode: 'auto', freq: 'irregular', basis: 'payment', amount: 20000, net: true, tax: 0, start: '2026-01-01', calendar: 'none', restPolicy: 'pause' } },
      { id: 'keep', name: 'Keep', day: 5, source: { kind: 'passive', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 4000, net: true, tax: 0, start: '2026-01-01', dates: [5], calendar: 'none', restPolicy: 'keep' } }
    ];
    const dayRow = incomeRows('2026-08').find(x => sourceRootId(x) === 'day');
    const keepRow = incomeRows('2026-08').find(x => sourceRootId(x) === 'keep');
    const irrRows = incomeRows('2026-08').filter(x => sourceRootId(x) === 'irr');
    const dayAdj = dayRow ? perIncAdj(dayRow, dayRow.sourceYM || '2026-08') : 0;
    const dayNat = dayRow ? incomeNativeExpected(dayRow, dayRow.sourceYM || '2026-08') : 0;
    const keepAdj = keepRow ? perIncAdj(keepRow, '2026-08') : -1;
    const keepNat = keepRow ? incomeNativeExpected(keepRow, '2026-08') : 0;
    const partsDay = perIncLossParts('day', '2026-08');
    return { dayAdj, dayNat, keepAdj, keepNat, irrN: irrRows.length, partsDay: partsDay.tot, dayAmt: dayRow && dayRow.amt };
  });
  expect(r.keepAdj).toBe(0);
  expect(r.keepNat).toBe(4000);
  expect(r.dayAdj).toBe(r.partsDay);
  expect(r.dayNat).toBe(Math.max(0, (r.dayAmt || 0) - r.dayAdj));
  expect(r.dayAdj).toBeGreaterThan(0);
  /* irregular: нет авто-ряда в месяце — допустимо 0 строк */
  expect(r.irrN).toBe(0);
});
