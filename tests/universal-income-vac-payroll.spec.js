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
    const t1 = incomeRows('2026-09').find(x => sourceRootId(x) === 't' && x.slot === 1);
    const parts = perIncLossParts('t', '2026-08');
    return {
      mAdj: perIncAdj(mRow, '2026-08'),
      mNat: incomeNativeExpected(mRow, '2026-08'),
      t0: perIncAdj(t0, '2026-08'),
      t1: perIncAdj(t1, '2026-09'),
      previousRemainder: incomeNativeExpected(incomeRows('2026-08').find(x => sourceRootId(x) === 't' && x.slot === 1), '2026-08'),
      tot: parts.tot, first: parts.first, second: parts.second,
      n0: incomeNativeExpected(t0, '2026-08'),
      n1: incomeNativeExpected(t1, '2026-09')
    };
  });
  /* 100000 * 10/21 → 47619.05 → r100 = 47600; spill 7600 на 2-й слот */
  expect(r.mAdj).toBe(47600);
  expect(r.mNat).toBe(100000 - 47600);
  expect(r.tot).toBe(47600);
  expect(r.first).toBe(47600);
  expect(r.second).toBe(0);
  expect(r.t0).toBe(40000); /* cap по базе аванса */
  expect(r.previousRemainder).toBe(60000);
  expect(r.t1).toBe(7600); /* непокрытый остаток → окончательный расчёт */
  expect(r.n0).toBe(0);
  expect(r.n1).toBe(52400);
  expect(r.n0 + r.n1).toBe(100000 - 47600);
  expect(r.t0 + r.t1).toBe(47600);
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
    const b = incomeRows('2026-09').find(x => x.slot === 1);
    const parts = perIncLossParts('job', '2026-08');
    return {
      tot: parts.tot, first: parts.first, second: parts.second,
      adj0: perIncAdj(a, '2026-08'), adj1: perIncAdj(b, '2026-09'),
      n0: incomeNativeExpected(a, '2026-08'), n1: incomeNativeExpected(b, '2026-09')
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
  /* hours-норма как payrollExpected: 4×2ч из 21×8ч → 50000*8/168 → 2381 → 2400 */
  expect(r.parts.tot).toBe(2400);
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

test('VP-6: weekly/biweekly/daily/custom — monthly loss split across occurrences, not full each', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    S.periods = [{
      id: 'vw', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['w', 'b', 'd', 'c'], policies: { w: 'paidLeave', b: 'paidLeave', d: 'paidLeave', c: 'paidLeave' }
    }];
    S.incomes = [
      { id: 'w', name: 'W', day: 1, source: {
        kind: 'tk', planMode: 'auto', freq: 'weekly', basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-08-03',
        shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }},
      { id: 'b', name: 'B', day: 1, source: {
        kind: 'tk', planMode: 'auto', freq: 'biweekly', basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-08-03',
        shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }},
      { id: 'd', name: 'D', day: 1, source: {
        kind: 'tk', planMode: 'auto', freq: 'daily', basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-08-01',
        shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }},
      { id: 'c', name: 'C', day: 1, source: {
        kind: 'tk', planMode: 'auto', freq: 'custom', unit: 'days', interval: 10, basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-08-01',
        shift: false, calendar: 'ru', restPolicy: 'paidLeave'
      }}
    ];
    function pack(id) {
      const rows = incomeRows('2026-08').filter(x => sourceRootId(x) === id && !x.vacPay);
      const tot = perIncLossParts(id, '2026-08').tot;
      const adjs = rows.map(x => perIncAdj(x, x.sourceYM || '2026-08'));
      const nats = rows.map(x => incomeNativeExpected(x, x.sourceYM || '2026-08'));
      const adjSum = Math.round(adjs.reduce((a, v) => a + v, 0) * 100) / 100;
      const natSum = Math.round(nats.reduce((a, v) => a + v, 0) * 100) / 100;
      const amtSum = Math.round(rows.reduce((a, x) => a + (+x.amt || 0), 0) * 100) / 100;
      return { n: rows.length, tot, adjSum, natSum, amtSum, maxAdj: Math.max.apply(null, adjs.concat([0])) };
    }
    return { w: pack('w'), b: pack('b'), d: pack('d'), c: pack('c') };
  });
  /* Авг 2026 с start 03: weekly 5; biweekly 3; daily 31; custom 10д: 1,11,21,31 → 4 */
  function assertSplit(x, n) {
    expect(x.n).toBe(n);
    expect(x.tot).toBe(47600);
    expect(x.adjSum).toBe(47600);
    expect(x.natSum).toBe(Math.round((x.amtSum - x.tot) * 100) / 100);
    expect(x.maxAdj).toBeLessThan(47600);
  }
  assertSplit(r.w, 5);
  expect(r.w.amtSum).toBe(100000);
  assertSplit(r.b, 3);
  assertSplit(r.d, 31);
  assertSplit(r.c, 4);
});

test('VP-7: payroll hours + pct/fixed advance — leave via perIncAdj with spill', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    const base = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      method: 'hours', days: [1, 2, 3, 4, 5], hours: 8, share: 40,
      shift: false, calendar: 'ru', restPolicy: 'paidLeave'
    };
    S.periods = [{
      id: 'va', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['pAdv', 'fAdv'], policies: { pAdv: 'paidLeave', fAdv: 'paidLeave' }
    }];
    S.incomes = [
      { id: 'pAdv', name: 'Pct', day: 25, source: Object.assign({}, base, { advance: { mode: 'pct', value: 40 } }) },
      { id: 'fAdv', name: 'Fixed', day: 25, source: Object.assign({}, base, { advance: { mode: 'fixed', value: 40000 } }) }
    ];
    function pack(id) {
      const rows = incomeRows('2026-08').filter(x => sourceRootId(x) === id && !x.vacPay);
      const a0 = rows.find(x => x.slot === 0), a1 = incomeRows('2026-09').find(x => sourceRootId(x) === id && x.slot === 1);
      const parts = perIncLossParts(id, '2026-08');
      const adj0 = perIncAdj(a0, '2026-08'), adj1 = perIncAdj(a1, '2026-09');
      const n0 = incomeNativeExpected(a0, '2026-08'), n1 = incomeNativeExpected(a1, '2026-09');
      return {
        usesPay: sourceUsesPayrollLeave(S.incomes.find(x => x.id === id).source),
        tot: parts.tot, first: parts.first, second: parts.second,
        amt0: a0 && a0.amt, amt1: a1 && a1.amt,
        adj0, adj1, n0, n1, sum: n0 + n1, adjSum: adj0 + adj1
      };
    }
    return { pct: pack('pAdv'), fixed: pack('fAdv') };
  });
  /* advance → не payroll-leave; потеря 47600, spill на 2-й слот */
  expect(r.pct.usesPay).toBe(false);
  expect(r.fixed.usesPay).toBe(false);
  expect(r.pct.tot).toBe(47600);
  expect(r.pct.amt0).toBe(40000);
  expect(r.pct.amt1).toBe(60000);
  expect(r.pct.adj0).toBe(40000);
  expect(r.pct.adj1).toBe(7600);
  expect(r.pct.sum).toBe(52400);
  expect(r.pct.adjSum).toBe(47600);
  expect(r.fixed.amt0).toBe(40000);
  expect(r.fixed.adj0).toBe(40000);
  expect(r.fixed.adj1).toBe(7600);
  expect(r.fixed.sum).toBe(52400);
  expect(r.fixed.adjSum).toBe(47600);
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
