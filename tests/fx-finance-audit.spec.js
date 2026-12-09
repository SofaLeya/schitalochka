/**
 * Independent FX finance audit (post multi-currency incomes + bills).
 * Oracles are hand-derived cash arithmetic; app helpers are under test, not sources of truth.
 * Audit-only: expectations describe correct product behavior. App code is not patched here.
 */
const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('audit probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__fxAudit = ' + scenario.toString() + ';\n' + marker)
    });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__fxAudit());
}

function mkSource(amount, cur, day, extra) {
  // Only used outside page; inside probes objects are inlined (no closure leakage).
  return Object.assign({
    kind: 'other', freq: 'monthly', basis: 'payment', amount, net: true, tax: 0,
    start: '2026-11-01', dates: [day], interval: 1, unit: 'days', quantity: 1,
    share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur
  }, extra || {});
}

/* ---------- Missing / approx rate & budget honesty ---------- */

test('FX1: true missing rate → fullPlan.fxGap and day budget stays 0', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.irreg = false;
    S.cur = 'USD';
    S.mrate = {};
    RT = null;
    S.accounts = [{ id: 'a1', name: 'Main', type: 'main', start: 0 }];
    const saved = CUR.EUR;
    CUR.EUR = ['€', 'Euro', 0];
    S.incomes = [{
      id: 'job', name: 'EUR job', amt: 1000, day: 25, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.recur = [{ id: 'rent', name: 'EUR rent', amt: 400, day: 5, cat: 'rent', cur: 'EUR' }];
    S.entries = []; S.rules = []; S.rare = [];
    const info = rateInfo('EUR');
    const incBase = incomeBaseExpected(incomeRows('2026-12')[0], '2026-12');
    const billBase = recurBase(S.recur[0]);
    const plan = fullPlan();
    const day = planCalcVal(plan);
    const dl = dayLimit();
    const notes = recurFxNotes();
    CUR.EUR = saved;
    return { info, incBase, billBase, plan, day, dl, missN: notes.miss.length };
  });
  expect(r.info.src).toBe('none');
  expect(Number.isNaN(r.incBase)).toBe(true);
  expect(Number.isNaN(r.billBase)).toBe(true);
  expect(r.plan.fxGap).toBe(true);
  expect(r.day).toBe(0);
  expect(r.dl).toBe(0);
  expect(r.missN).toBeGreaterThan(0);
});

test('FX2: missing bill rate must not inflate day budget', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.irreg = false;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{ id: 'sal', name: 'Salary', amt: 3100, day: 25 }];
    S.recur = [{ id: 'rent', name: 'EUR rent', amt: 1000, day: 5, cat: 'rent', cur: 'EUR' }];
    S.entries = []; S.rules = []; S.rare = [];
    const withRate = {
      fixed: fullPlan().fixed,
      day: planCalcVal(fullPlan()),
      dl: dayLimit()
    };
    const saved = CUR.EUR;
    CUR.EUR = ['€', 'Euro', 0];
    delete S.mrate.EUR;
    const broken = {
      missing: recurRateMissing('EUR'),
      base: recurBase(S.recur[0]),
      plan: fullPlan(),
      day: planCalcVal(fullPlan()),
      dl: dayLimit(),
      missN: recurFxNotes().miss.length
    };
    const oracleDay = planCalcVal({ inc: 3100, fixed: 1100, save: 0, irr: 0 });
    const inflatedDay = planCalcVal({ inc: 3100, fixed: 0, save: 0, irr: 0 });
    CUR.EUR = saved;
    return { withRate, broken, oracleDay, inflatedDay };
  });
  expect(r.withRate.fixed).toBe(1100);
  expect(r.broken.missing).toBe(true);
  expect(Number.isNaN(r.broken.base)).toBe(true);
  expect(r.broken.plan.fxGap).toBe(true);
  expect(r.broken.plan.inc).toBe(3100);
  expect(r.broken.day).toBe(0);
  expect(r.broken.dl).toBe(0);
  expect(r.broken.day).toBeLessThan(r.inflatedDay);
  expect(r.broken.day).toBeLessThan(r.oracleDay);
  expect(r.broken.missN).toBeGreaterThan(0);
});

/* ---------- Receive FX income onto FX account ---------- */

test('FX3: EUR income → EUR account via entryFx save: +native EUR, free uses locked amt', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [
      { id: 'a1', name: 'USD', type: 'main', start: 100 },
      { id: 'eu', name: 'EUR', type: 'other', live: true, start: 50, cur: 'EUR' }
    ];
    S.incomes = [{
      id: 'job', name: 'Job', amt: 1000, day: 15, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.entries = [];
    const d = Object.assign(newDraft('i'), {
      amt: '1000', cur: 'EUR', curSet: true, cat: 'side', date: T, note: 'Job',
      acc: 'eu', accManual: true, manual: true, iid: 'job', payYm: '2026-12'
    });
    const n = 1000;
    const fx = entryFx(d, n, null);
    const rec = {
      id: 'in1', type: 'i', amt: Math.round(n * fx.rate * 100) / 100,
      oc: 'EUR', oa: n, acc: 'eu', cat: 'side', date: T, note: 'Job', iid: 'job', payYm: '2026-12'
    };
    if (fx.charge) rec.ca = Math.round(n * fx.charge * 100) / 100;
    S.entries.push(rec);
    const eu = accBalN(accById('eu'));
    const free = balance();
    const nat = natOf(rec, accById('eu'));
    // Wrong pattern: treat base amt as native without oa/ca
    const wrongNat = 1100; // would happen if natOf fell through to amt without /rate
    return { fx, rec, eu, free, nat, wrongNat, rate: rateOf('EUR') };
  });
  expect(r.fx.rate).toBe(1.1);
  expect(r.fx.charge).toBe(0); // same currency → no ca
  expect(r.rec.ca).toBeUndefined();
  expect(r.rec.amt).toBe(1100);
  expect(r.nat).toBe(1000); // via oa when oc===account.cur
  expect(r.eu).toBe(1050);
  // free = 100 USD + 1050 EUR * 1.1
  expect(r.free).toBeCloseTo(100 + 1050 * 1.1, 5);
});

test('FX4: EUR income → GEL account without manual charge locks ca; rate change keeps native', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, GEL: 0.35 };
    RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 0 },
      { id: 'gel', name: 'GEL', type: 'other', live: true, start: 0, cur: 'GEL' }
    ];
    S.entries = [];
    const d = Object.assign(newDraft('i'), {
      amt: '1000', cur: 'EUR', curSet: true, cat: 'side', date: T, note: 'Job',
      acc: 'gel', accManual: true, manual: true, iid: 'job', payYm: '2026-12'
    });
    const n = 1000;
    const fx = entryFx(d, n, null);
    const rec = {
      id: 'in1', type: 'i', amt: Math.round(n * fx.rate * 100) / 100,
      oc: 'EUR', oa: n, acc: 'gel', cat: 'side', date: T, iid: 'job', payYm: '2026-12'
    };
    if (fx.charge) rec.ca = Math.round(n * fx.charge * 100) / 100;
    S.entries.push(rec);
    const beforeRateChange = { gel: accBalN(accById('gel')), free: balance(), hasCa: !!rec.ca, ca: rec.ca };
    S.mrate = { EUR: 1.1, GEL: 0.5 };
    const after = { gel: accBalN(accById('gel')), free: balance() };
    const oracleAt035 = Math.round((1100 / 0.35) * 100) / 100;
    return { fx, rec, beforeRateChange, after, oracleAt035, histAmt: rec.amt };
  });
  expect(r.fx.charge).toBeCloseTo(1.1 / 0.35, 8);
  expect(r.rec.ca).toBeCloseTo(r.oracleAt035, 2);
  expect(r.beforeRateChange.gel).toBeCloseTo(r.oracleAt035, 2);
  // Native GEL locked; base free = native × current GEL rate (holdings revalue, history amt stays).
  expect(r.after.gel).toBeCloseTo(r.beforeRateChange.gel, 2);
  expect(r.beforeRateChange.free).toBeCloseTo(r.oracleAt035 * 0.35, 2);
  expect(r.after.free).toBeCloseTo(r.oracleAt035 * 0.5, 2);
  expect(r.histAmt).toBe(1100);
});

/* ---------- Base currency switch ---------- */

test('FX5: base switch stamps legacy cur and rebases own mrate', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, RUB: 0.01 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 1000 }];
    S.incomes = [
      { id: 'legacy', name: 'Old', amt: 2000, day: 10 },
      {
        id: 'fx', name: 'EUR', amt: 1000, day: 15, cur: 'EUR',
        source: {
          kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
          start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1,
          share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
        }
      }
    ];
    S.recur = [{ id: 'bill', name: 'RUB bill', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    S.entries = [];
    const before = {
      fxBase: incomeBaseExpected(S.incomes[1], '2026-12'),
      bill: recurBase(S.recur[0]),
      day: planCalcVal(fullPlan())
    };
    const oldB = baseCur(), neu = 'EUR';
    const reb = rebaseMrates(oldB, neu);
    (S.recur || []).forEach(function (r0) { if (!r0.cur || !CUR[r0.cur]) r0.cur = oldB; });
    (S.incomes || []).forEach(function (r0) {
      if (!r0 || r0.sourceParent) return;
      if (r0.source) { if (!r0.source.cur || !CUR[r0.source.cur]) r0.source.cur = oldB; r0.cur = r0.source.cur; }
      else if (!r0.cur || !CUR[r0.cur]) r0.cur = oldB;
    });
    S.cur = neu; S.mrate = reb;
    const after = {
      legacyCur: incomeCur(S.incomes[0]),
      fxCur: incomeCur(S.incomes[1]),
      billCur: recurCur(S.recur[0]),
      fxBase: incomeBaseExpected(S.incomes[1], '2026-12'),
      bill: recurBase(S.recur[0]),
      legacyBase: incomeBaseExpected(S.incomes[0], '2026-12'),
      usdInfo: rateInfo('USD'),
      rubInfo: rateInfo('RUB'),
      mrateUsd: S.mrate.USD,
      mrateRub: S.mrate.RUB,
      day: planCalcVal(fullPlan()),
      approxN: recurFxNotes().approx.length
    };
    return { before, after };
  });
  expect(r.after.legacyCur).toBe('USD');
  expect(r.after.fxCur).toBe('EUR');
  expect(r.after.billCur).toBe('RUB');
  expect(r.after.fxBase).toBe(1000); // now base
  expect(r.before.fxBase).toBe(1100);
  // Own rates rebased: 1 USD = 1/1.1 EUR, 1 RUB = 0.01/1.1 EUR
  expect(r.after.usdInfo.src).toBe('own');
  expect(r.after.rubInfo.src).toBe('own');
  expect(r.after.mrateUsd).toBeCloseTo(1 / 1.1, 8);
  expect(r.after.mrateRub).toBeCloseTo(0.01 / 1.1, 8);
  expect(r.after.legacyBase).toBeCloseTo(Math.round(2000 / 1.1 * 100) / 100, 2);
  expect(r.after.bill).toBeCloseTo(Math.round(5000 * (0.01 / 1.1) * 100) / 100, 2);
  expect(r.after.approxN).toBe(0);
});

/* ---------- Shifted FX income ---------- */

test('FX6: shifted FX income — fullPlan uses period; Jan keeps income, Dec not inflated', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-30';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.irreg = false;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null; S.rucal = {};
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'sal', name: 'Salary', amt: 1000, day: 1, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [1], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: true, secondId: '', cur: 'EUR'
      }
    }];
    S.recur = []; S.entries = []; S.rules = []; S.rare = [];
    const period = incomeRowsForPeriod('2027-01');
    const row = period[0];
    S.entries.push({
      id: 'p1', type: 'i', amt: 1100, oa: 1000, oc: 'EUR',
      cat: 'salary', date: '2026-12-30', note: 'Salary', iid: row.id, payYm: '2027-01', acc: 'a1'
    });
    const planDec = fullPlan();
    const periodInc = incomeRowsForPeriod('2027-01').reduce((a, x) => a + incomeFor(x, '2027-01'), 0);
    T = '2027-01-05';
    const planJan = fullPlan();
    const janCalN = incomeRows('2027-01').length;
    const periodJan = incomeRowsForPeriod('2027-01').length;
    return {
      sch: row && row.scheduled,
      sourceYM: row && row.sourceYM,
      recJan: incomeReceived(row, '2027-01').length,
      bal: balance(),
      forJan: incomeFor(row, '2027-01'),
      doneJan: !!(doneFor('iid', row.id, '2027-01') || incomeReceived(row, '2027-01').length),
      planDecInc: planDec.inc,
      planJanInc: planJan.inc,
      periodInc,
      janCalN,
      periodJan
    };
  });
  expect(r.sch).toBe('2026-12-30');
  expect(r.sourceYM).toBe('2027-01');
  expect(r.recJan).toBe(1);
  expect(r.bal).toBe(1100);
  expect(r.forJan).toBe(1100);
  expect(r.doneJan).toBe(true);
  expect(r.periodInc).toBe(1100);
  // Dec plan = only Dec-period income (still unpaid here → 1100 planned), not +Jan receipt
  expect(r.planDecInc).toBe(1100);
  expect(r.janCalN).toBe(0);
  expect(r.periodJan).toBe(1);
  expect(r.planJanInc).toBe(1100);
});

/* ---------- Mix currencies + piggy ---------- */

test('FX7: EUR income plan + RUB bill from GEL piggy', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-12';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, RUB: 0.01, GEL: 0.35 };
    RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 500 },
      { id: 'pig', name: 'Payments', type: 'save', start: 200, cur: 'GEL' }
    ];
    S.incomes = [{
      id: 'job', name: 'EUR', amt: 1000, day: 25, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.recur = [{ id: 'mort', name: 'Mortgage', amt: 5000, day: 12, cat: 'rent', cur: 'RUB', acc: 'pig' }];
    S.entries = []; S.rules = []; S.rare = [];
    const plan = fullPlan();
    const base = 50;
    const gelNat = Math.round((base / 0.35) * 100) / 100;
    S.entries.push({
      id: 'pay', type: 'e', amt: base, oa: 5000, oc: 'RUB', ca: gelNat,
      cat: 'rent', date: T, note: 'Mortgage', rid: 'mort', cls: 'need', acc: 'pig'
    });
    return {
      inc: plan.inc, fixed: plan.fixed, fromAcc: plan.fromAcc,
      free: balance(), pig: accBalN(accById('pig')), gelNat,
      done: doneFor('rid', 'mort', '2026-12')
    };
  });
  expect(r.inc).toBe(1100);
  expect(r.fixed).toBe(0);
  expect(r.fromAcc).toBe(50);
  expect(r.free).toBe(500);
  expect(r.pig).toBeCloseTo(200 - r.gelNat, 2);
  expect(r.done).toBe(true);
});

/* ---------- Undo / rate lock / legacy / refund / funding ---------- */

test('FX8: remove FX income receipt restores free money and clears period mark', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 200 }];
    S.incomes = [{
      id: 'job', name: 'Job', amt: 1000, day: 15, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.entries = [{
      id: 'in1', type: 'i', amt: 1100, oa: 1000, oc: 'EUR',
      cat: 'side', date: T, note: 'Job', iid: 'job', payYm: '2026-12', acc: 'a1'
    }];
    const mid = { bal: balance(), got: incomeActual(incomeRows('2026-12')[0], '2026-12') };
    S.entries = S.entries.filter(e => e.id !== 'in1');
    const row = incomeRows('2026-12')[0];
    return {
      mid,
      after: { bal: balance(), got: incomeActual(row, '2026-12'), expected: incomeBaseExpected(row, '2026-12') }
    };
  });
  expect(r.mid.bal).toBe(1300);
  expect(r.mid.got).toBe(1100);
  expect(r.after.bal).toBe(200);
  expect(r.after.got).toBe(null);
  expect(r.after.expected).toBe(1100);
});

test('FX9: rate change after FX income receipt must not rewrite history or free money', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = true; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'job', name: 'Job', amt: 1000, day: 15, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.entries = [{
      id: 'in1', type: 'i', amt: 1100, oa: 1000, oc: 'EUR',
      cat: 'side', date: T, note: 'Job', iid: 'job', payYm: '2026-12', acc: 'a1'
    }];
    const before = { bal: balance(), hist: S.entries[0].amt, future: incomeBaseExpected(S.incomes[0], '2027-01') };
    S.mrate = { EUR: 2 };
    const after = { bal: balance(), hist: S.entries[0].amt, future: incomeBaseExpected(S.incomes[0], '2027-01') };
    return { before, after };
  });
  expect(r.before.bal).toBe(1100);
  expect(r.after.bal).toBe(1100);
  expect(r.after.hist).toBe(1100);
  expect(r.before.future).toBe(1100);
  expect(r.after.future).toBe(2000);
});

test('FX10: old bill/income without cur keeps USD meaning after switch to EUR', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.recur = [{ id: 'old', name: 'Phone', amt: 20, day: 3, cat: 'conn' }];
    S.incomes = [{ id: 'sal', name: 'Salary', amt: 2000, day: 10 }];
    S.entries = [];
    const oldB = 'USD', neu = 'EUR';
    const reb = rebaseMrates(oldB, neu);
    S.recur.forEach(r0 => { if (!r0.cur || !CUR[r0.cur]) r0.cur = oldB; });
    S.incomes.forEach(r0 => { if (!r0.cur || !CUR[r0.cur]) r0.cur = oldB; });
    S.cur = neu; S.mrate = reb;
    return {
      afterBillCur: recurCur(S.recur[0]),
      afterIncCur: incomeCur(S.incomes[0]),
      afterBillNative: recurNative(S.recur[0]),
      afterIncAmt: S.incomes[0].amt,
      usdOwn: rateInfo('USD').src,
      wronglyAsEur: recurCur(S.recur[0]) === 'EUR' && recurNative(S.recur[0]) === 20
    };
  });
  expect(r.afterBillCur).toBe('USD');
  expect(r.afterIncCur).toBe('USD');
  expect(r.afterBillNative).toBe(20);
  expect(r.afterIncAmt).toBe(2000);
  expect(r.usdOwn).toBe('own');
  expect(r.wronglyAsEur).toBe(false);
});

test('FX11: refund of FX expense restores base free money using locked historical amt', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-10';
    S.demo = false; S.simple = true; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 200 }];
    S.entries = [
      { id: 'e1', type: 'e', amt: 110, oa: 100, oc: 'EUR', cat: 'cafe', date: T, note: 'Lunch', acc: 'a1' }
    ];
    const afterSpend = balance();
    S.entries.push({ id: 'r1', type: 'i', amt: 110, cat: 'refund', date: T, note: 'Возврат: Lunch', acc: 'a1', for: 'e1' });
    S.mrate = { EUR: 2 };
    return { afterSpend, afterRefund: balance(), life: lifeNet(S.entries), day: dayNet(T).v };
  });
  expect(r.afterSpend).toBe(90);
  expect(r.afterRefund).toBe(200);
  expect(r.life).toBe(0);
  expect(r.day).toBe(0);
});

test('FX12: combined funding of FX bill — parts in base sum to locked amt', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-12';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 };
    RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 40 },
      { id: 'pig', type: 'save', start: 30 }
    ];
    S.recur = [{ id: 'mort', name: 'Mortgage', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    S.entries = [{
      id: 'p1', type: 'e', amt: 50, oa: 5000, oc: 'RUB',
      cat: 'rent', date: T, note: 'Mortgage', rid: 'mort', cls: 'need', acc: 'a1',
      funding: [{ acc: 'a1', amt: 40 }, { acc: 'pig', amt: 10 }]
    }];
    return {
      free: balance(),
      pig: accBalN(accById('pig')),
      main: accBalN(accById('a1')),
      portionMain: expensePortion(S.entries[0], id => id === 'a1'),
      portionAll: expensePortion(S.entries[0], () => true)
    };
  });
  expect(r.portionAll).toBe(50);
  expect(r.main).toBe(0);
  expect(r.pig).toBe(20);
  expect(r.free).toBe(0);
});

/* ---------- Extra uncovered scenarios ---------- */

test('FX13: FX income with net/tax — native and base use net amount', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'job', name: 'Gross EUR', amt: 1000, day: 10, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: false, tax: 13,
        start: '2026-11-01', dates: [10], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.entries = [];
    const row = incomeRows('2026-12')[0];
    const nat = incomeNativeExpected(row, '2026-12');
    const base = incomeBaseExpected(row, '2026-12');
    // Independent: net = 1000 * 0.87 = 870 EUR → 870 * 1.1 = 957 USD
    return { nat, base, plan: fullPlan().inc };
  });
  expect(r.nat).toBeCloseTo(870, 5);
  expect(r.base).toBeCloseTo(957, 5);
  expect(r.plan).toBeCloseTo(957, 5);
});

test('FX14: edit FX income definition currency mid-month without receipt — plan follows new cur', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-10';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, GEL: 0.35 };
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'job', name: 'Job', amt: 1000, day: 25, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    const before = fullPlan().inc;
    S.incomes[0].source.cur = 'GEL';
    S.incomes[0].cur = 'GEL';
    S.incomes[0].source.amount = 1000;
    S.incomes[0].amt = 1000;
    const after = fullPlan().inc;
    return { before, after, gelOracle: Math.round(1000 * 0.35 * 100) / 100 };
  });
  expect(r.before).toBe(1100);
  expect(r.after).toBe(r.gelOracle);
});

test('FX15: funding with nat/cur locks FX piggy; migrate repairs legacy funding', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-12';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { RUB: 0.01, EUR: 1.1 };
    RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 20 },
      { id: 'pig', type: 'save', start: 100, cur: 'EUR' }
    ];
    S.recur = [{ id: 'mort', name: 'Mortgage', amt: 5000, day: 12, cat: 'rent', cur: 'RUB' }];
    const goodNat = Math.round((30 / 1.1) * 100) / 100;
    const good = {
      id: 'p1', type: 'e', amt: 50, oa: 5000, oc: 'RUB',
      cat: 'rent', date: T, note: 'Mortgage', rid: 'mort', cls: 'need', acc: 'a1',
      funding: [
        { acc: 'a1', amt: 20, nat: 20, cur: 'USD' },
        { acc: 'pig', amt: 30, nat: goodNat, cur: 'EUR' }
      ]
    };
    S.entries = [good];
    const locked = { pig: accBalN(accById('pig')), debit: expenseDebit(good, accById('pig')) };
    S.mrate = { RUB: 0.01, EUR: 2 };
    const lockedAfter = { pig: accBalN(accById('pig')) };
    // Legacy funding without nat/cur → migrate stamps and locks
    const raw = {
      cur: 'USD', mrate: { RUB: 0.01, EUR: 1.1 },
      accounts: [
        { id: 'a1', type: 'main', start: 20 },
        { id: 'pig', type: 'save', start: 100, cur: 'EUR' }
      ],
      entries: [{
        id: 'p2', type: 'e', amt: 50, oa: 5000, oc: 'RUB',
        cat: 'rent', date: T, note: 'Mortgage', rid: 'mort', cls: 'need', acc: 'a1',
        funding: [{ acc: 'a1', amt: 20 }, { acc: 'pig', amt: 30 }]
      }],
      incomes: [], recur: [], rules: []
    };
    const migrated = migrate(JSON.parse(JSON.stringify(raw)));
    const part = migrated.entries[0] && migrated.entries[0].funding && migrated.entries[0].funding.find(p => p.acc === 'pig');
    S.accounts = migrated.accounts;
    S.entries = migrated.entries;
    S.mrate = { RUB: 0.01, EUR: 1.1 };
    const repairedPig = accBalN(accById('pig'));
    S.mrate = { RUB: 0.01, EUR: 2 };
    const repairedAfter = accBalN(accById('pig'));
    return {
      locked, lockedAfter, goodNat,
      part,
      repairedPig, repairedAfter,
      oracleNat: goodNat
    };
  });
  expect(r.locked.debit).toBeCloseTo(r.goodNat, 2);
  expect(r.locked.pig).toBeCloseTo(100 - r.goodNat, 2);
  expect(r.lockedAfter.pig).toBeCloseTo(r.locked.pig, 2);
  expect(r.part).toBeTruthy();
  expect(r.part.cur).toBe('EUR');
  expect(r.part.nat).toBeCloseTo(r.oracleNat, 2);
  expect(r.repairedPig).toBeCloseTo(100 - r.oracleNat, 2);
  expect(r.repairedAfter).toBeCloseTo(r.repairedPig, 2);
});

test('FX16 UI: receive EUR income onto EUR card via Пришло — native +1k, free +rate', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-15';
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1; S.unameAsked = 1;
    S.accounts = [
      { id: 'a1', name: 'USD', type: 'main', start: 100 },
      { id: 'eu', name: 'EUR card', type: 'other', live: true, start: 50, cur: 'EUR' }
    ];
    S.incomes = [{
      id: 'job', name: 'Freelance', amt: 1000, day: 15, cur: 'EUR',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-11-01', dates: [15], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR'
      }
    }];
    S.recur = []; S.entries = []; S.rules = []; S.rare = [];
    window.__fx16 = function () {
      const e = S.entries.find(x => x.iid === 'job' || (x.type === 'i' && x.oc === 'EUR'));
      return {
        n: S.entries.length,
        oa: e && e.oa,
        oc: e && e.oc,
        amt: e && e.amt,
        ca: e && e.ca,
        acc: e && e.acc,
        eu: accBalN(accById('eu')),
        free: balance()
      };
    };
    closeSheet(); save(); tab = 'plan'; itab = 'calendar'; render();
  });
  await page.locator('[data-a=toggle][data-k=i]').first().click();
  await expect(page.locator('#f_amt')).toBeVisible();
  await expect(page.locator('#f_cur')).toHaveValue('EUR');
  await page.selectOption('#f_acc', 'eu');
  await page.fill('#f_amt', '1000');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
  const nums = await page.evaluate(() => window.__fx16());
  expect(nums.n).toBe(1);
  expect(nums.oa).toBe(1000);
  expect(nums.oc).toBe('EUR');
  expect(nums.amt).toBe(1100);
  expect(nums.acc).toBe('eu');
  expect(nums.eu).toBe(1050);
  expect(nums.free).toBeCloseTo(100 + 1050 * 1.1, 5);
});
