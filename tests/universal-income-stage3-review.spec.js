const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('s3r probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s3r = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s3r());
}

test('R3-1: bonus survives holiday shift into previous calendar month', async ({ page }) => {
  const r = await probe(page, () => {
    /* 1 Jan 2027 — праздник; сдвиг на рабочий день уходит в декабрь 2026 */
    T = '2026-12-20'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [10],
        shift: true, calendar: 'ru',
        bonuses: [
          { id: 'ny', name: 'НГ', kind: 'once', amountType: 'fixed', amount: 20000, confirmed: true, payDate: '2027-01-01' }
        ]
      }
    }];
    const dec = incomeRows('2026-12').filter(x => x.bonusId === 'ny');
    const jan = incomeRows('2027-01').filter(x => x.bonusId === 'ny');
    return {
      decN: dec.length,
      janN: jan.length,
      dec: dec[0] && { scheduled: dec[0].scheduled, sourceYM: dec[0].sourceYM, amt: dec[0].amt, key: payKey(dec[0]) },
      jan: jan[0] && { scheduled: jan[0].scheduled, sourceYM: jan[0].sourceYM }
    };
  });
  expect(r.decN).toBe(1);
  expect(r.janN).toBe(0);
  expect(r.dec.amt).toBe(20000);
  expect(r.dec.scheduled < '2027-01-01').toBe(true);
  expect(r.dec.sourceYM).toBe('2027-01');
  expect(r.dec.key).toContain('bonus:ny');
});

test('R3-2: monthly/quarterly/yearly bonuses with pay month and confirm', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-06-15'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [10],
        shift: false, calendar: 'none',
        bonuses: [
          { id: 'm1', name: 'Ежем', kind: 'month', amountType: 'fixed', amount: 1000, confirmed: true, payDay: 15 },
          { id: 'q1', name: 'Кварт', kind: 'quarter', amountType: 'pctSalary', amount: 5, confirmed: false, payDay: 20, payMonth: 6 },
          { id: 'y1', name: 'Год', kind: 'year', amountType: 'fixed', amount: 50000, confirmed: true, payDate: '2026-12-25' }
        ]
      }
    }];
    const allJun = incomeRows('2026-06').filter(x => sourceRootId(x) === 'job');
    const jun = allJun.filter(x => x.bonusId);
    const sep = incomeRows('2026-09').filter(x => x.bonusId === 'q1');
    const dec = incomeRows('2026-12').filter(x => x.bonusId);
    const jul = incomeRows('2026-07').filter(x => x.bonusId === 'q1');
    const budgetJun = allJun.reduce((a, x) => a + (incomeBaseExpected(x, x.sourceYM || '2026-06') || 0), 0);
    return {
      jun: jun.map(x => ({ id: x.bonusId, amt: x.amt, prov: !!x.provisional, day: x.scheduled })),
      sepQ: sep.length,
      dec: dec.map(x => ({ id: x.bonusId, amt: x.amt })),
      julQ: jul.length,
      budgetJun
    };
  });
  expect(r.jun.some(x => x.id === 'm1' && x.amt === 1000 && x.day === '2026-06-15')).toBe(true);
  expect(r.jun.some(x => x.id === 'q1' && x.amt === 5000 && x.prov)).toBe(true);
  expect(r.sepQ).toBe(1); /* якорь июнь → повтор через 3 мес */
  expect(r.julQ).toBe(0);
  expect(r.dec.some(x => x.id === 'y1' && x.amt === 50000)).toBe(true);
  expect(r.dec.some(x => x.id === 'q1')).toBe(true);
  /* зарплата 100000 + подтверждённая месячная 1000; квартальная не в бюджете */
  expect(r.budgetJun).toBe(101000);
});

test('R3-3: clearing fullRateSalary and advance sticks on save', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01';
    S.incomes = [{
      id: 'job', name: 'Job', day: 25,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
        amount: 80000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
        method: 'fixed', share: 50, days: [1, 2, 3, 4, 5], shift: false,
        rateShare: 1, fullRateSalary: 120000, advance: { mode: 'pct', value: 40 }, calendar: 'ru'
      }
    }];
    sh = { id: 'job', k: 'i', d: { name: 'Job', source: Object.assign({}, S.incomes[0].source), cur: 'RUB' } };
    incomeSourceSheet();
    incomeNavigate('pay');
    document.getElementById('is_fullRate').value = '';
    saveIncomeSource();
    incomeNavigate('dates');
    document.getElementById('is_advMode').value = '';
    document.getElementById('is_advVal').value = '';
    saveIncomeSource();
    const p = S.incomes[0].source;
    return { full: p.fullRateSalary, adv: p.advance, amt: S.incomes[0].amt };
  });
  expect(r.full).toBeFalsy();
  expect(r.adv).toBeFalsy();
  expect(r.amt).toBe(80000);
});

test('R3-4: hours + rateShare no double cut; keep real hours', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.rucal = {};
    const src = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [25, 10],
      days: [1, 2, 3, 4, 5], hours: 4, method: 'hours', shift: true, share: 50,
      rateShare: 0.5, fullRateSalary: 132000, calendar: 'ru'
    };
    const gross = sourceGross(src);
    S.incomes = [{ id: 'job', name: 'Job', day: 25, source: src }];
    S.entries = [];
    const row = incomeRows('2026-11').find(x => sourceRootId(x) === 'job' && x.slot === 0);
    const byRealHours = payrollExpected({
      id: 'e', payroll: { gross: 132000, tax: 13, mode: 'hours', days: [1, 2, 3, 4, 5], hours: 4, part: 'first', calendar: 'ru' }
    }, '2026-11');
    const doubleCut = payrollExpected({
      id: 'd', payroll: { gross: 66000, tax: 13, mode: 'hours', days: [1, 2, 3, 4, 5], hours: 4, part: 'first', calendar: 'ru' }
    }, '2026-11');
    /* независимый эталон: полный оклад 50000, пн/ср по 2 часа */
    const side = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      days: [1, 3], hours: 2, method: 'hours', shift: false, share: 50,
      rateShare: 1, fullRateSalary: 50000, calendar: 'ru'
    };
    S.incomes = [{ id: 'side', name: 'Side', day: 25, source: side }];
    const sideRow = incomeRows('2026-11').find(x => sourceRootId(x) === 'side' && x.slot === 0);
    const sideOk = payrollExpected({
      payroll: { gross: 50000, tax: 0, mode: 'hours', days: [1, 3], hours: 2, part: 'first', calendar: 'ru' }
    }, '2026-11');
    const sideForced8 = payrollExpected({
      payroll: { gross: 50000, tax: 0, mode: 'hours', days: [1, 3], hours: 8, part: 'first', calendar: 'ru' }
    }, '2026-11');
    const sideDoubleShare = payrollExpected({
      payroll: { gross: 5000, tax: 0, mode: 'hours', days: [1, 3], hours: 2, part: 'first', calendar: 'ru' }
    }, '2026-11');
    return {
      gross, rowAmt: row && row.amt, byRealHours, doubleCut, payHours: row && row.payrollHours, rowGross: row && row.payrollGross,
      sideAmt: sideRow && sideRow.amt, sideHrs: sideRow && sideRow.payrollHours, sideOk, sideForced8, sideDoubleShare
    };
  });
  expect(r.gross).toBe(66000);
  /* короткий день: полный оклад + реальные часы, без rateShare в gross */
  expect(r.rowGross).toBe(132000);
  expect(r.payHours).toBe(4);
  expect(r.rowAmt).toBe(r.byRealHours);
  expect(r.rowAmt).toBeGreaterThan(r.doubleCut);
  expect(r.sideHrs).toBe(2);
  expect(r.sideAmt).toBe(r.sideOk);
  expect(r.sideAmt).toBeLessThan(r.sideForced8);
  expect(r.sideAmt).toBeGreaterThan(r.sideDoubleShare);
});

test('R3-5: calendar and advance applied inside payroll path', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.rucal = {}; S.entries = [];
    const base = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [5, 20],
      days: [1, 2, 3, 4, 5], hours: 8, method: 'days', share: 50, shift: true
    };
    S.incomes = [
      { id: 'ru', name: 'RU', day: 5, source: Object.assign({}, base, { calendar: 'ru', advance: { mode: 'pct', value: 40 } }) },
      { id: 'no', name: 'NO', day: 5, source: Object.assign({}, base, { calendar: 'none', advance: { mode: 'fixed', value: 25000 } }) }
    ];
    const ruRows = incomeRows('2026-12').filter(x => sourceRootId(x) === 'ru');
    const noRows = incomeRows('2026-12').filter(x => sourceRootId(x) === 'no');
    const ruFirst = ruRows.find(x => x.slot === 0);
    const noFirst = noRows.find(x => x.slot === 0);
    const peRu = payrollExpected({
      payroll: { gross: 100000, tax: 0, mode: 'days', days: [1, 2, 3, 4, 5], hours: 8, part: 'first', calendar: 'ru' }
    }, '2026-12');
    const peNone = payrollExpected({
      payroll: { gross: 100000, tax: 0, mode: 'days', days: [1, 2, 3, 4, 5], hours: 8, part: 'first', calendar: 'none' }
    }, '2026-12');
    return {
      ruSched: ruFirst && ruFirst.scheduled,
      noSched: noFirst && noFirst.scheduled,
      ruAmt: ruFirst && ruFirst.amt,
      noAmt: noFirst && noFirst.amt,
      peRu, peNone,
      ruUsedPayroll: !!(ruFirst && ruFirst.payrollUsed),
      noUsedPayroll: !!(noFirst && noFirst.payrollUsed)
    };
  });
  expect(r.ruSched).toBe('2026-12-04'); /* 5-е сб → 4 */
  expect(r.noSched).toBe('2026-12-05');
  expect(r.ruAmt).toBe(40000); /* advance pct поверх payroll-месяца / net */
  expect(r.noAmt).toBe(25000);
  /* calendar none считает субботу рабочим для payroll-дней — pe отличается от ru */
  expect(r.peRu).not.toBe(r.peNone);
});
