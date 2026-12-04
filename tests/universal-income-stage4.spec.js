const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('s4 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s4 = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s4());
}

test('S4-1: quarterly bonus repeats every 3 months from payMonth', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-06-01'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [10],
        shift: false, calendar: 'none',
        bonuses: [{ id: 'q1', name: 'Кварт', kind: 'quarter', amountType: 'fixed', amount: 5000, confirmed: true, payDay: 20, payMonth: 6 }]
      }
    }];
    return {
      jun: incomeRows('2026-06').filter(x => x.bonusId === 'q1').length,
      jul: incomeRows('2026-07').filter(x => x.bonusId === 'q1').length,
      sep: incomeRows('2026-09').filter(x => x.bonusId === 'q1').length,
      dec: incomeRows('2026-12').filter(x => x.bonusId === 'q1').length,
      mar: incomeRows('2027-03').filter(x => x.bonusId === 'q1').length
    };
  });
  expect(r.jun).toBe(1);
  expect(r.jul).toBe(0);
  expect(r.sep).toBe(1);
  expect(r.dec).toBe(1);
  expect(r.mar).toBe(1);
});

test('S4-2: part-time 50k Mon/Wed 2h — real hours, no double rateShare', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.rucal = {}; S.entries = [];
    const src = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      days: [1, 3], hours: 2, method: 'hours', shift: false, share: 50,
      rateShare: 0.1, fullRateSalary: 50000, calendar: 'ru'
    };
    S.incomes = [{ id: 'side', name: 'Side', day: 25, source: src }];
    const row = incomeRows('2026-11').find(x => sourceRootId(x) === 'side' && x.slot === 0);
    const ok = payrollExpected({
      payroll: { gross: 50000, tax: 0, mode: 'hours', days: [1, 3], hours: 2, part: 'first', calendar: 'ru' }
    }, '2026-11');
    const doubled = payrollExpected({
      payroll: { gross: 5000, tax: 0, mode: 'hours', days: [1, 3], hours: 2, part: 'first', calendar: 'ru' }
    }, '2026-11');
    return { amt: row && row.amt, hrs: row && row.payrollHours, gross: row && row.payrollGross, ok, doubled, displayGross: sourceGross(src) };
  });
  expect(r.displayGross).toBe(5000);
  expect(r.gross).toBe(50000);
  expect(r.hrs).toBe(2);
  expect(r.amt).toBe(r.ok);
  expect(r.amt).toBeGreaterThan(r.doubled);
});

test('S4-3: leave balance per employer; holidays not charged', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-01'; S.rucal = {}; S.entries = [];
    S.incomes = [
      { id: 'a', name: 'A', day: 10, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [10], leaveDaysYear: 28, restPolicy: 'paidLeave' } },
      { id: 'b', name: 'B', day: 5, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 40000, net: true, tax: 0, start: '2026-01-01', dates: [5], leaveDaysYear: 28, restPolicy: 'paidLeave' } }
    ];
    /* 3–16 авг 2026: 14 календарных; праздников нет → 14 списаний у A */
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['a'], policies: { a: 'paidLeave' }
    }];
    return {
      balA: leaveBalanceOf('a', 2026),
      balB: leaveBalanceOf('b', 2026),
      charged: vacChargedDays('2026-08-03', '2026-08-16'),
      /* новый год: 28 дек 2026 – 8 янв 2027 — праздники января не списываются */
      nyCharge: vacChargedDays('2026-12-28', '2027-01-08'),
      nySpan: vacSpanDays('2026-12-28', '2027-01-08')
    };
  });
  expect(r.charged).toBe(14);
  expect(r.balA).toBe(14);
  expect(r.balB).toBe(28);
  expect(r.nySpan).toBe(12);
  expect(r.nyCharge).toBeLessThan(r.nySpan);
});

test('S4-4: restPolicy keep vs pause; vac pay row; no draft in totals', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-01'; S.rucal = {}; S.entries = [];
    S.incomes = [
      { id: 'job', name: 'Job', day: 25, amt: 100000,
        source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false, calendar: 'none', restPolicy: 'paidLeave', leaveDaysYear: 28 } },
      { id: 'bank', name: 'Bank', day: 5, amt: 4100,
        source: { kind: 'passive', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 4100, net: true, tax: 0, start: '2026-01-01', dates: [5], shift: false, calendar: 'none', restPolicy: 'keep' } },
      { id: 'gig', name: 'Gig', day: 28, amt: 20000,
        source: { kind: 'freelance', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 20000, net: true, tax: 0, start: '2026-01-01', dates: [28], shift: false, calendar: 'none', restPolicy: 'pause' } }
    ];
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['job', 'bank', 'gig'],
      policies: { job: 'paidLeave', bank: 'keep', gig: 'pause' }
    }];
    const tot = vacPeriodTotals(S.periods[0]);
    const by = Object.fromEntries(tot.sources.map(s => [s.id, s]));
    const vacRows = incomeRows('2026-07').concat(incomeRows('2026-08')).filter(x => x.vacPay && sourceRootId(x) === 'job');
    S.periods[0].status = 'draft';
    const draftTot = vacPeriodTotals(S.periods[0]);
    const draftRows = incomeRows('2026-07').concat(incomeRows('2026-08')).filter(x => x.vacPay && sourceRootId(x) === 'job');
    return {
      jobPay: by.job && by.job.vacPay,
      bankDiff: by.bank && by.bank.diff,
      gigWith: by.gig && by.gig.salaryWith,
      vacN: vacRows.length,
      vacAmt: vacRows[0] && vacRows[0].amt,
      draftPay: draftTot.totals.vacPay,
      draftRows: draftRows.length
    };
  });
  expect(r.jobPay).toBeGreaterThan(0);
  expect(r.bankDiff).toBe(0);
  expect(r.gigWith).toBe(0);
  expect(r.vacN).toBe(1);
  expect(r.vacAmt).toBe(r.jobPay);
  /* черновик: полная оценка в UI, но без строк отпускных в плане */
  expect(r.draftPay).toBeGreaterThan(0);
  expect(r.draftRows).toBe(0);
});

test('S4-5: date picker prefers more calendar days for same charge', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01'; S.rucal = {};
    S.incomes = [{ id: 'job', name: 'Job', day: 10, source: { kind: 'tk', amount: 100000, net: true, tax: 0, leaveDaysYear: 28, restPolicy: 'paidLeave', calendar: 'ru' } }];
    const opts = vacPickOptions(14, '2026-07', '2026-09', 'job');
    return {
      n: opts.length,
      best: opts[0] && { from: opts[0].from, to: opts[0].to, cal: opts[0].cal, chg: opts[0].chg, best: !!opts[0].best },
      allCharge14: opts.every(o => o.chg === 14)
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.best.best).toBe(true);
  expect(r.best.chg).toBe(14);
  expect(r.best.cal).toBeGreaterThanOrEqual(14);
  expect(r.allCharge14).toBe(true);
});
