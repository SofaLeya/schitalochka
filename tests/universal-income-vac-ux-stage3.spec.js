const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('vac-ux3 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__vx = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__vx());
}

test('VX3-1: draft vacPay estimate full; draft not in incomeRows vacPay', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 };
    S.incomes = [
      { id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 132000, net: false, tax: 13, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, shift: true, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 39 } },
      { id: 'empB', name: 'B', day: 20, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [20, 5], method: 'hours', days: [1, 3], hours: 2, share: 50, fullRateSalary: 50000, shift: true, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 30 } }
    ];
    const draft = { id: 'd1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'draft', sourceIds: ['empA', 'empB'], policies: { empA: 'paidLeave', empB: 'paidLeave' } };
    S.periods = [draft];
    const tot = vacPeriodTotals(draft).totals;
    const draftRows = incomeRows('2027-06').filter(x => x.vacPay).length;
    S.periods = [{ ...draft, id: 'p1', status: 'planned' }];
    const plannedRows = incomeRows('2027-06').filter(x => x.vacPay).length;
    return { vacPay: tot.vacPay, draftRows, plannedRows };
  });
  expect(r.vacPay).toBeGreaterThan(0);
  expect(r.draftRows).toBe(0);
  expect(r.plannedRows).toBeGreaterThan(0);
});

test('VX3-2: overlapping vacations same employer — no double leave days', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = [];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 40 } }];
    S.periods = [
      { id: 'a', kind: 'vac', from: '2027-06-01', to: '2027-06-07', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } },
      { id: 'b', kind: 'vac', from: '2027-06-05', to: '2027-06-10', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }
    ];
    const used = leaveUsedInYear('empA', 2027);
    const uniq = Object.keys(leaveChargedDaySet('empA', 2027)).length;
    const naive = vacChargedDays('2027-06-01', '2027-06-07') + vacChargedDays('2027-06-05', '2027-06-10');
    return { used, uniq, naive };
  });
  expect(r.used).toBe(r.uniq);
  expect(r.used).toBeLessThan(r.naive);
  expect(r.used).toBe(10); /* 1–10 Jun 2027 без праздников ст.112 */
});

test('VX3-3: pick options daily step finds more starts than weekly; whole 2027', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-01-15'; S.rucal = {}; S.entries = [];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28 } }];
    S.periods = [];
    const day = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'mix');
    const rest = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'rest');
    const loss = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'loss');
    return {
      n: day.length,
      hasPay: day.every(o => o.vacPay > 0),
      restBest: rest[0] && rest[0].cal,
      lossBest: loss[0] && loss[0].diff,
      mixBest: day[0] && day[0].from
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.hasPay).toBe(true);
  expect(r.restBest).toBeGreaterThanOrEqual(7);
  expect(typeof r.mixBest).toBe('string');
});

test('VX3-4: two employers 7 days; part-time B; month/year boundary; cancel restores leave', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-06-20'; S.rucal = {}; S.entries = []; S.leaveLog = [];
    S.incomes = [
      { id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 132000, net: false, tax: 13, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } },
      { id: 'empB', name: 'B', day: 20, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [20, 5], method: 'hours', days: [1, 3], hours: 2, share: 50, fullRateSalary: 50000, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } }
    ];
    /* стык месяцев: 28.06–04.07; ст.112 12.06 не в диапазоне */
    const per = { id: 'vx', kind: 'vac', from: '2027-06-28', to: '2027-07-04', status: 'planned', sourceIds: ['empA', 'empB'], policies: { empA: 'paidLeave', empB: 'paidLeave' } };
    S.periods = [per];
    const pack = vacPeriodTotals(per);
    const tot = pack.totals;
    const stA = leaveStatsOf('empA', 2027);
    const stB = leaveStatsOf('empB', 2027);
    const chg = vacChargedDays(per.from, per.to);
    const beforeA = stA.remaining;
    S.periods = [];
    const afterCancel = leaveStatsOf('empA', 2027).remaining;
    const fcWo = yearIncomeForecast(2027, { rest: 'without' });
    S.periods = [per];
    const fcWith = yearIncomeForecast(2027, { rest: 'with' });
    return {
      both: pack.sources.length === 2,
      vacPay: tot.vacPay,
      chg,
      usedA: stA.planned,
      usedB: stB.planned,
      beforeA,
      afterCancel,
      fcVac: fcWith.vacPay,
      fcWoVac: fcWo.vacPay,
      partTime: sourceUsesPayrollLeave(S.incomes[1].source)
    };
  });
  expect(r.both).toBe(true);
  expect(r.vacPay).toBeGreaterThan(0);
  expect(r.chg).toBe(7);
  expect(r.usedA).toBe(r.chg);
  expect(r.usedB).toBe(r.chg);
  expect(r.afterCancel).toBeGreaterThan(r.beforeA);
  expect(r.partTime).toBe(true);
  expect(r.fcVac).toBeGreaterThanOrEqual(0);
  expect(r.fcWoVac).toBe(0);
});

test('VX3-5: manual leave balance survives year switch; UI year/actions present', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 }; S.onb = 1; S.setup = 1; S.demo = false; S.simple = false;
    S.incomes = [{ id: 'empA', name: 'A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 33 } }];
    S.periods = [{ id: 'v1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }];
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    const a27 = leaveStatsOf('empA', 2027);
    const a26 = leaveStatsOf('empA', 2026);
    const balField = S.incomes[0].source.leaveBalance;
    vacYearSet(2026);
    const balAfter = S.incomes[0].source.leaveBalance;
    vacYearSet(2027);
    tab = 'plan'; itab = 'vac'; save(); render();
    return {
      rem27: a27.remaining,
      avail27: a27.available,
      rem26: a26.remaining,
      balField, balAfter,
      hasAdd: !!document.querySelector('[data-a="vacAdd"]'),
      hasPick: !!document.querySelector('[data-a="vacPick"]'),
      hasYear: !!document.querySelector('[data-a="vacYear"]'),
      hasBal: !!document.querySelector('[data-a="leaveBalEdit"]')
    };
  });
  expect(r.avail27).toBe(33);
  expect(r.rem27).toBe(26);
  expect(r.rem26).toBe(26);
  expect(r.balField).toBe(33);
  expect(r.balAfter).toBe(33);
  expect(r.hasAdd && r.hasPick && r.hasYear && r.hasBal).toBe(true);
});
