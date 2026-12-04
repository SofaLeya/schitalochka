const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('s5 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s5 = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s5());
}

test('S5-pre: perIncAdj once by earning period; no double subtract in expected', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 100000,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25],
        shift: false, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28
      }
    }];
    /* отпуск целиком в августе */
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const rows = incomeRows('2026-08').filter(x => sourceRootId(x) === 'job' && !x.vacPay);
    const row = rows[0];
    const period = row.sourceYM || '2026-08';
    const adj = perIncAdj(row, period);
    const adjJul = perIncAdj(row, '2026-07');
    const raw = 100000;
    const native = incomeNativeExpected(row, period);
    return { adj, adjJul, native, raw, once: native === Math.max(0, raw - adj) };
  });
  expect(r.adj).toBeGreaterThan(0);
  expect(r.adjJul).toBe(0);
  expect(r.once).toBe(true);
  expect(r.native).toBe(Math.max(0, r.raw - r.adj));
});

test('S5-pre: vac pick configurable + multi-source finance; edit/confirm/manual balance; restPolicy all kinds', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01'; S.rucal = {}; S.entries = [];
    S.incomes = [
      { id: 'job', name: 'Job', day: 10, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [10], restPolicy: 'paidLeave', leaveDaysYear: 28 } },
      { id: 'gig', name: 'Gig', day: 15, source: { kind: 'freelance', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 20000, net: true, tax: 0, start: '2026-01-01', dates: [15], restPolicy: 'pause' } },
      { id: 'bank', name: 'Bank', day: 5, source: { kind: 'passive', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 4000, net: true, tax: 0, start: '2026-01-01', dates: [5], restPolicy: 'keep' } }
    ];
    const opts = vacPickOptions(7, '2026-08', '2026-09', ['job', 'gig', 'bank']);
    const best = opts[0];
    /* edit + confirm draft */
    S.periods = [{ id: 'd1', kind: 'vac', from: '2026-08-03', to: '2026-08-09', status: 'draft', sourceIds: ['job'], policies: { job: 'paidLeave' } }];
    const before = vacPeriodTotals(S.periods[0]).totals.vacPay;
    S.periods[0].status = 'planned';
    S.periods[0].to = '2026-08-16';
    const after = vacPeriodTotals(S.periods[0]).totals.vacPay;
    /* manual balance: пул = желаемый остаток + уже списанное; отображение уменьшается с новым отпуском */
    const used0 = leaveUsedInYear('job', 2026);
    S.incomes[0].source.leaveBalance = 11 + used0;
    const bal = leaveBalanceOf('job', 2026);
    S.periods.push({ id: 'v2', kind: 'vac', from: '2026-09-01', to: '2026-09-07', status: 'planned', sourceIds: ['job'], policies: { job: 'paidLeave' } });
    const balAfter = leaveBalanceOf('job', 2026);
    delete S.incomes[0].source.leaveBalance;
    const auto = leaveBalanceOf('job', 2026);
    return {
      n: opts.length,
      hasDiff: opts.every(o => typeof o.diff === 'number'),
      bestChg: best && best.chg,
      before, after,
      bal, balAfter, auto,
      polGig: defaultRestPolicy(S.incomes[1].source),
      polBank: defaultRestPolicy(S.incomes[2].source)
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.hasDiff).toBe(true);
  expect(r.bestChg).toBe(7);
  /* черновик уже с полной оценкой отпускных; после confirm/edit сумма меняется */
  expect(r.before).toBeGreaterThan(0);
  expect(r.after).toBeGreaterThan(0);
  expect(r.after).not.toBe(r.before);
  expect(r.bal).toBe(11);
  expect(r.balAfter).toBeLessThan(r.bal);
  expect(r.auto).toBeLessThan(28);
  expect(r.polGig).toBe('pause');
  expect(r.polBank).toBe('keep');
});

test('S5-1: year forecast scenarios with/without vacation; cash vs accrual', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-06-15'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25,
      source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false, calendar: 'none', restPolicy: 'paidLeave', leaveDaysYear: 28 }
    }];
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const withVac = yearIncomeForecast(2026, { expect: 'base', rest: 'with', basis: 'cash' });
    const noVac = yearIncomeForecast(2026, { expect: 'base', rest: 'without', basis: 'cash' });
    const accrual = yearIncomeForecast(2026, { expect: 'base', rest: 'with', basis: 'accrual' });
    return {
      withTotal: withVac.total, noTotal: noVac.total,
      vacPay: withVac.vacPay, noVacPay: noVac.vacPay,
      months: withVac.months.length,
      accrualTotal: accrual.total,
      src: withVac.sources[0] && withVac.sources[0].amt
    };
  });
  expect(r.months).toBe(12);
  expect(r.vacPay).toBeGreaterThan(0);
  expect(r.noVacPay).toBe(0);
  expect(r.withTotal).toBeGreaterThan(0);
  expect(r.noTotal).toBeGreaterThan(0);
  expect(r.accrualTotal).toBeGreaterThan(0);
  expect(r.src).toBeGreaterThan(0);
});

test('S5-2: stats forecast estimate; affectBudget gate; expected scenario includes stats', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01'; S.rucal = {};
    S.entries = [];
    for (let i = 1; i <= 3; i++) {
      const ym = '2026-0' + i;
      S.entries.push({ id: 'e' + i, type: 'i', amt: 10000 * i, date: ym + '-10', iid: 'side', cat: 'side' });
    }
    S.incomes = [{
      id: 'side', name: 'Side', day: 10,
      source: {
        kind: 'freelance', planMode: 'stats', freq: 'monthly', basis: 'payment',
        amount: 1, net: true, tax: 0, start: '2026-01-01', dates: [10],
        restPolicy: 'pause',
        stats: { windowMonths: 3, metric: 'avg', affectBudget: false }
      }
    }];
    const est = statsSourceMonthly(S.incomes[0]);
    const rowsOff = incomeRows('2026-07').filter(x => sourceRootId(x) === 'side');
    S.incomes[0].source.stats.affectBudget = true;
    const rowsOn = incomeRows('2026-07').filter(x => sourceRootId(x) === 'side');
    const yc = yearIncomeForecast(2026, { expect: 'expected', rest: 'without', basis: 'cash' });
    return { est, off: rowsOff.length, on: rowsOn.length, onAmt: rowsOn[0] && rowsOn[0].amt, yearSide: (yc.sources.find(s => s.id === 'side') || {}).amt };
  });
  expect(r.est).toBe(20000); /* (10+20+30)/3 */
  expect(r.off).toBe(0);
  expect(r.on).toBe(1);
  expect(r.onAmt).toBe(20000);
  expect(r.yearSide).toBeGreaterThan(0);
});
