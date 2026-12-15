/**
 * Stage-5: prove whether fullPlan.fixed double-reserves paid bills in daily budget.
 * Monthly fixed (obligations) vs payLeft (unpaid remainder) are distinct by design.
 */
const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__fx = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__fx());
}

test('paid rent: cycle/perDay do not double-reserve; fixed stays monthly obligation', async ({ page }) => {
  const x = await probe(page, () => {
    function snap() {
      const fp = fullPlan();
      const cp = cycleDayPlan();
      const pd = perDay();
      const pi = planInfo1();
      let payP = 0, payF = 0, payLeft = 0;
      recurRows(T.slice(0, 7)).forEach(function (r) {
        if (markSkipped('r', r.id, T.slice(0, 7))) return;
        var rb = recurBase(r); if (!Number.isFinite(rb)) rb = 0;
        payP += rb;
        if (doneFor('rid', r.id, T.slice(0, 7))) payF += recurFact(r.id, T.slice(0, 7));
        else payLeft += rb;
      });
      return {
        bal: Math.round(balance() * 100) / 100,
        fixed: fp.fixed,
        payP, payF, payLeft,
        dl: Math.round(dayLimit() * 100) / 100,
        src: pi.src,
        hasCycle: !!cp,
        cpV: cp ? Math.round(cp.v * 100) / 100 : null,
        cpDue: cp ? Math.round(cp.due * 100) / 100 : null,
        cpFree: cp ? Math.round(cp.free * 100) / 100 : null,
        pdVal: Math.round(pd.val * 100) / 100,
        pdDue: Math.round(pd.due * 100) / 100,
        fallback: Math.round(planCalcVal(fp) * 100) / 100,
        outs: plannedItems(T, 40).filter(e => e.kind === 'out' && !e.rule).map(e => [e.date, e.id, e.amt, e.ym]),
        dueDecRent: plannedItems(T, 40).some(e => e.kind === 'out' && e.id === 'rent' && e.date === '2026-12-05'),
        dueJanRent: plannedItems(T, 40).some(e => e.kind === 'out' && e.id === 'rent' && e.date === '2027-01-05'),
      };
    }

    // T before rent due so rent is still in plannedItems/cashUntil due
    T = '2026-12-03';
    S.demo = false; S.simple = false; S.rare = []; S.irreg = false;
    S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'main', type: 'main', start: 80000, name: 'Карта' }];
    S.incomes = [
      { id: 'p0', name: 'Ноябрь', day: 25, amt: 40000, scheduled: '2026-11-25', acc: 'main' },
      { id: 'p1', name: 'Аванс', day: 10, amt: 30000, scheduled: '2026-12-10', acc: 'main' },
      { id: 'p2', name: 'Зарплата', day: 25, amt: 40000, scheduled: '2026-12-25', acc: 'main' },
    ];
    S.recur = [
      { id: 'rent', name: 'Аренда', amt: 35000, day: 5, cat: 'rent' },
      { id: 'net', name: 'Интернет', amt: 700, day: 20, cat: 'other' },
    ];
    S.rules = [];
    S.entries = [
      // prior life payout so cycleDayPlan is active
      { id: 'got', type: 'i', iid: 'p0', date: '2026-11-25', amt: 40000, acc: 'main', cat: 'salary', payYm: '2026-11' },
    ];
    const before = snap();
    // pay rent early (cash today); balance drops, Dec bill leaves plannedItems
    S.entries.push({ id: 'paidRent', type: 'e', amt: 35000, date: '2026-12-03', rid: 'rent', cat: 'rent', acc: 'main', note: 'Аренда' });
    const after = snap();

    // fallback path: no received income → dayLimit = planCalcVal(fullPlan)
    const noCycleBeforePay = (() => {
      S.entries = [];
      S.accounts[0].start = 80000;
      return snap();
    })();
    S.entries.push({ id: 'paidRent', type: 'e', amt: 35000, date: '2026-12-03', rid: 'rent', cat: 'rent', acc: 'main', note: 'Аренда' });
    const noCycleAfterPay = snap();

    // new month: Dec payment must not close Jan rent; T before Jan due so bill is upcoming
    T = '2027-01-03';
    S.accounts[0].start = 80000;
    S.entries = [
      { id: 'gotJan', type: 'i', iid: 'p2', date: '2026-12-25', amt: 40000, acc: 'main', cat: 'salary', payYm: '2026-12' },
      { id: 'paidRent', type: 'e', amt: 35000, date: '2026-12-03', rid: 'rent', cat: 'rent', acc: 'main', note: 'Аренда' },
    ];
    S.incomes = [
      { id: 'p1', name: 'Аванс', day: 10, amt: 30000, scheduled: '2027-01-10', acc: 'main' },
      { id: 'p2', name: 'Зарплата', day: 25, amt: 40000, scheduled: '2026-12-25', acc: 'main' },
    ];
    const janUnpaid = snap();
    S.entries.push({ id: 'paidRentJan', type: 'e', amt: 35000, date: '2027-01-03', rid: 'rent', cat: 'rent', acc: 'main', note: 'Аренда' });
    const janPaid = snap();

    return { before, after, noCycleBeforePay, noCycleAfterPay, janUnpaid, janPaid };
  });

  // Monthly obligation metric stays 35700; unpaid remainder drops 35700→700
  expect(x.before.fixed).toBe(35700);
  expect(x.after.fixed).toBe(35700);
  expect(x.before.payLeft).toBe(35700);
  expect(x.after.payLeft).toBe(700);
  expect(x.after.payF).toBe(35000);

  // Cycle path: rent leaves due; free/day does not fall by ~35000/days (no double reserve)
  expect(x.before.hasCycle).toBe(true);
  expect(x.after.hasCycle).toBe(true);
  // Dec rent drops from forecast; Jan rent remains (next period)
  expect(x.before.dueDecRent).toBe(true);
  expect(x.after.dueDecRent).toBe(false);
  expect(x.after.dueJanRent).toBe(true);
  expect(x.after.cpDue).toBeCloseTo(x.before.cpDue - 35000, 0);
  // daily cycle value stays in a small band (balance−35000 offset by due−35000)
  expect(Math.abs(x.after.cpV - x.before.cpV)).toBeLessThan(50);
  expect(Math.abs(x.after.pdVal - x.before.pdVal)).toBeLessThan(50);
  expect(x.after.bal).toBeCloseTo(x.before.bal - 35000, 0);

  // Fallback without cycle: planCalcVal ignores cash; fixed unchanged → same structural day limit
  expect(x.noCycleBeforePay.hasCycle).toBe(false);
  expect(x.noCycleAfterPay.hasCycle).toBe(false);
  expect(x.noCycleBeforePay.fallback).toBe(x.noCycleAfterPay.fallback);
  expect(x.noCycleBeforePay.fixed).toBe(35700);
  expect(x.noCycleAfterPay.payLeft).toBe(700);

  // New month: Dec payment does not mark Jan rent done; Jan fixed still full obligations
  expect(x.janUnpaid.fixed).toBe(35700);
  expect(x.janUnpaid.payLeft).toBe(35700);
  expect(x.janUnpaid.outs.some(o => o[1] === 'rent' && o[0].slice(0, 7) === '2027-01')).toBe(true);
  expect(x.janPaid.payLeft).toBe(700);
  expect(x.janPaid.outs.some(o => o[1] === 'rent' && o[0].slice(0, 7) === '2027-01')).toBe(false);
});
