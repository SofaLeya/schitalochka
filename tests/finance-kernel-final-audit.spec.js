/**
 * Final independent financial-kernel audit (main after PR #69/#70).
 * App code is NOT modified. Oracles = independent cash arithmetic / Node ledger.
 * A failing assertion is a defect candidate; a passing "bug-shaped" expectation is forbidden.
 */
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MARKER = '})();\n/* Новая версия на сайте:';
const LEGACY = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures/synthetic-legacy-prefx.json'), 'utf8')
);

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(MARKER, 'window.__fkFinal = ' + scenario.toString() + ';\n' + MARKER)
    });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__fkFinal());
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Independent same-currency ledger (base = account native units). */
function Ledger(starts) {
  this.b = Object.assign({}, starts);
}
Ledger.prototype.apply = function (op) {
  const r2 = x => Math.round(x * 100) / 100;
  if (op.type === 'e') this.b[op.acc] = r2(this.b[op.acc] - op.amt);
  else if (op.type === 'i') this.b[op.acc] = r2(this.b[op.acc] + op.amt);
  else if (op.type === 't') {
    this.b[op.from] = r2(this.b[op.from] - op.amt);
    this.b[op.to] = r2(this.b[op.to] + op.amt);
  } else if (op.type === 'refund') this.b[op.acc] = r2(this.b[op.acc] + op.amt);
  else throw new Error('unknown op ' + op.type);
};
Ledger.prototype.snapshot = function () {
  return Object.assign({}, this.b);
};
Ledger.prototype.total = function (ids) {
  return ids.reduce((s, id) => s + this.b[id], 0);
};

function genOps(seed, n) {
  const rnd = mulberry32(seed);
  const ops = [];
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const money = () => Math.round((rnd() * 400 + 0.01) * 100) / 100;
  for (let i = 0; i < n; i++) {
    const kind = pick(['e', 'e', 'i', 't', 't', 'refund']);
    const day = String(1 + (i % 28)).padStart(2, '0');
    const date = '2026-11-' + day;
    if (kind === 'e') ops.push({ id: 'e' + i, type: 'e', acc: pick(['main', 'card']), amt: money(), cat: 'cafe', date, cls: 'need' });
    else if (kind === 'i') ops.push({ id: 'i' + i, type: 'i', acc: 'main', amt: money(), cat: 'salary', date });
    else if (kind === 't') {
      const from = pick(['main', 'card', 'pig']);
      let to = pick(['main', 'card', 'pig', 'debt']);
      if (to === from) to = from === 'main' ? 'pig' : 'main';
      ops.push({ id: 't' + i, type: 't', from, to, amt: money(), date });
    } else ops.push({ id: 'r' + i, type: 'i', acc: 'main', amt: money(), cat: 'refund', date, for: 'e0' });
  }
  return ops;
}

/* ===================== Generative conservation ===================== */

test('F1 generative seed=20261201: balances match independent ledger', async ({ page }) => {
  const seed = 20261201;
  const ops = genOps(seed, 48);
  const starts = { main: 100000, card: 25000, pig: 10000, debt: -15000 };
  const oracle = new Ledger(starts);
  ops.forEach(op => {
    if (op.type === 'e' || op.type === 't') oracle.apply(op);
    else oracle.apply({ type: 'i', acc: op.acc, amt: op.amt });
  });
  const expected = oracle.snapshot();
  const opsJson = JSON.stringify(ops);
  const startsJson = JSON.stringify(starts);

  const r = await probe(page, new Function(`
    const starts = ${startsJson};
    const ops = ${opsJson};
    T = '2026-11-28';
    S.demo = false; S.simple = true; S.irreg = false; S.planCalc = null; S.dayLimit = 2000;
    S.cur = 'RUB'; S.mrate = {};
    S.accounts = [
      { id: 'main', type: 'main', start: starts.main },
      { id: 'card', type: 'other', live: true, planSpend: true, start: starts.card },
      { id: 'pig', type: 'save', start: starts.pig },
      { id: 'debt', type: 'debt', start: starts.debt }
    ];
    S.entries = ops;
    S.incomes = []; S.recur = []; S.rules = []; S.rare = [];
    return {
      bals: {
        main: accBalN(accById('main')),
        card: accBalN(accById('card')),
        pig: accBalN(accById('pig')),
        debt: accBalN(accById('debt'))
      },
      live: balance(),
      sumNow: ['main','card','pig','debt'].reduce((s,id)=>s+accBalN(accById(id)),0),
      income: ops.filter(x=>x.type==='i').reduce((a,x)=>a+x.amt,0),
      expense: ops.filter(x=>x.type==='e').reduce((a,x)=>a+x.amt,0)
    };
  `));

  expect(r.bals.main).toBeCloseTo(expected.main, 2);
  expect(r.bals.card).toBeCloseTo(expected.card, 2);
  expect(r.bals.pig).toBeCloseTo(expected.pig, 2);
  expect(r.bals.debt).toBeCloseTo(expected.debt, 2);
  expect(r.live).toBeCloseTo(expected.main + expected.card, 2);
  // Money conservation across all wallets:
  const sumStart = starts.main + starts.card + starts.pig + starts.debt;
  expect(r.sumNow).toBeCloseTo(sumStart + r.income - r.expense, 2);
});

test('F2 generative seeds: no double-count of transfers in lifeNet', async ({ page }) => {
  const seeds = [7, 42, 99, 2026];
  for (const seed of seeds) {
    const ops = genOps(seed, 30).filter(o => o.type === 't' || o.type === 'e' || (o.type === 'i' && o.cat !== 'refund'));
    // Only pure transfers + spends for lifeNet check
    const tOnly = ops.filter(o => o.type === 't');
    const eOnly = ops.filter(o => o.type === 'e');
    const r = await probe(page, new Function(`
      const transfers = ${JSON.stringify(tOnly)};
      const expenses = ${JSON.stringify(eOnly)};
      T = '2026-11-28'; S.demo=false; S.simple=true; S.irreg=false; S.dayLimit=1000; S.planCalc=null;
      S.accounts=[
        {id:'main',type:'main',start:50000},
        {id:'card',type:'other',live:true,planSpend:true,start:10000},
        {id:'pig',type:'save',start:0},
        {id:'debt',type:'debt',start:-1000}
      ];
      S.entries = transfers.concat(expenses);
      S.incomes=[]; S.recur=[]; S.rules=[];
      return { life: lifeNet(S.entries), spent: expenses.reduce((a,x)=>a+x.amt,0), nT: transfers.length };
    `));
    expect(r.life, 'seed ' + seed).toBeCloseTo(r.spent, 2);
  }
});

/* ===================== D1–D5 residual recheck ===================== */

test('F10 D1: irreg+selfPay+missing FX bill → dayLimit 0, cashUntil/fc incomplete', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.irreg = true; S.cur = 'USD'; S.mrate = {}; RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 800 }];
    S.selfPay = { amt: 4000, every: 'm', acc: 'a1' };
    S.incomes = [{ id: 'side', name: 'Side', amt: 50, day: 15 }];
    S.recur = [{ id: 'rent', name: 'EUR rent', amt: 900, day: 8, cat: 'rent', cur: 'EUR' }];
    S.entries = []; S.rules = []; S.rare = []; S.fcPlans = [];
    const saved = CUR.EUR; CUR.EUR = ['€', 'Euro', 0];
    const p0 = planInfo0();
    const p1 = planInfo1();
    const dl = dayLimit();
    const pd = perDay();
    const cf = cashUntil(plannedItems(T, 40), '2026-12-25', {}, {});
    const fc = fcCalc();
    const cdp = cycleDayPlan();
    CUR.EUR = saved;
    return {
      p0fx: !!p0.fxGap, p0v: p0.v, p1fx: !!p1.fxGap, dl,
      pdfx: !!pd.fxGap, pdv: pd.val, cffx: !!cf.fxGap,
      fcfx: !!(fc && fc.fxGap), avail: fc && fc.avail, left: fc && fc.left,
      cdpfx: !!(cdp && cdp.fxGap), cdpv: cdp && cdp.v
    };
  });
  expect(r.p1fx).toBe(true);
  expect(r.p0fx).toBe(true);
  expect(r.p0v).toBe(0);
  expect(r.dl).toBe(0);
  expect(r.pdfx).toBe(true);
  expect(r.pdv).toBe(0);
  expect(r.cffx).toBe(true);
  expect(r.fcfx).toBe(true);
  expect(r.avail).toBe(0);
  expect(r.left).toBe(0);
});

test('F11 D2: fullPlan uses nominal period incomeRowsForPeriod, not pay calendar only', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-28';
    S.demo = false; S.simple = false; S.irreg = false; S.cur = 'RUB'; S.mrate = {};
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'sal', name: 'ЗП', amt: 70000, day: 1, cur: 'RUB',
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 70000, net: true, tax: 0,
        start: '2026-01-01', dates: [1], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: true, secondId: '', cur: 'RUB'
      }
    }];
    S.recur = []; S.rules = []; S.entries = []; S.rare = [];
    const rows = incomeRowsForPeriod('2027-01');
    const fp = fullPlan();
    // Force calendar month view for contrast
    const cal = incomeCalendarMonth('2027-01');
    return {
      scheduled: rows.map(x => x.scheduled),
      sourceYM: rows.map(x => x.sourceYM),
      cal,
      inc: fp.inc,
      fxGap: !!fp.fxGap
    };
  });
  expect(r.sourceYM).toContain('2027-01');
  expect(r.scheduled.some(d => d.startsWith('2026-12'))).toBe(true);
  expect(r.cal).not.toContain('2027-01-01');
  expect(r.inc).toBe(70000);
  expect(r.fxGap).toBe(false);
});

test('F12 D3: entryFx ec≠ac without manual charge locks ca; native stable on rate change', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = true; S.cur = 'USD'; S.mrate = { EUR: 1.1, GEL: 0.35 }; RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 0 },
      { id: 'gel', name: 'GEL', type: 'other', live: true, planSpend: true, start: 0, cur: 'GEL' }
    ];
    const d = Object.assign(newDraft('i'), {
      amt: '1000', cur: 'EUR', curSet: true, cat: 'side', date: T, note: 'Job',
      acc: 'gel', accManual: true, manual: true
    });
    const n = 1000;
    const fx = entryFx(d, n, null);
    const rec = {
      id: 'in1', type: 'i', amt: Math.round(n * fx.rate * 100) / 100,
      oc: 'EUR', oa: n, acc: 'gel', cat: 'side', date: T
    };
    if (fx.charge) rec.ca = Math.round(n * fx.charge * 100) / 100;
    S.entries = [rec];
    const before = { gel: accBalN(accById('gel')), free: balance() };
    S.mrate = { EUR: 1.1, GEL: 0.5 };
    const after = { gel: accBalN(accById('gel')), free: balance() };
    return { fx, ca: rec.ca, before, after, histAmt: rec.amt, oracle: Math.round((1100 / 0.35) * 100) / 100 };
  });
  expect(r.fx.charge).toBeCloseTo(1.1 / 0.35, 8);
  expect(r.ca).toBeCloseTo(r.oracle, 2);
  expect(r.before.gel).toBeCloseTo(r.oracle, 2);
  expect(r.after.gel).toBeCloseTo(r.before.gel, 2);
  expect(r.histAmt).toBe(1100);
  expect(r.after.free).toBeCloseTo(r.oracle * 0.5, 2);
});

test('F13 D4: migrate without own rate marks uncertain; no trusted rough nat; remigrate stable', async ({ page }) => {
  const r = await probe(page, () => {
    const raw = {
      cur: 'USD', mrate: {},
      accounts: [
        { id: 'a1', type: 'main', start: 10 },
        { id: 'pig', type: 'save', start: 5, cur: 'EUR' }
      ],
      entries: [{
        id: 'p1', type: 'e', amt: 40, cat: 'rent', date: '2026-12-10', acc: 'a1',
        funding: [{ acc: 'a1', amt: 10 }, { acc: 'pig', amt: 30 }]
      }],
      incomes: [], recur: [], rules: []
    };
    const m1 = migrate(JSON.parse(JSON.stringify(raw)));
    const m2 = migrate(JSON.parse(JSON.stringify(m1)));
    const pig1 = m1.entries[0].funding.find(p => p.acc === 'pig');
    const pig2 = m2.entries[0].funding.find(p => p.acc === 'pig');
    S = m1; S.demo = false; S.simple = true; T = '2026-12-12';
    S.mrate = { EUR: 3 };
    const natNow = natOf(S.entries[0], accById('pig'));
    return {
      uncertain1: !!pig1.fxUncertain,
      nat1: pig1.nat,
      flag1: !!m1.entries[0].fxFundingUncertain,
      uncertain2: !!pig2.fxUncertain,
      nat2: pig2.nat,
      same: JSON.stringify(pig1) === JSON.stringify(pig2),
      natNow,
      keptAmt: pig1.amt
    };
  });
  expect(r.uncertain1).toBe(true);
  expect(r.nat1).toBeFalsy();
  expect(r.flag1).toBe(true);
  expect(r.uncertain2).toBe(true);
  expect(r.nat2).toBeFalsy();
  expect(r.same).toBe(true);
  expect(r.keptAmt).toBe(30);
  // Reconciliation estimate uses current own rate, not locked rough
  expect(r.natNow).toBeCloseTo(10, 5);
});

test('F14 D5: rebaseMrates copies only own keys; rough/net never become mrate', async ({ page }) => {
  const r = await probe(page, () => {
    S.cur = 'RUB';
    S.mrate = { USD: 80 }; // own
    RT = { base: 'RUB', r: { eur: 1 / 93 }, date: '2026-12-01' }; // net EUR only
    const roughBefore = rateInfo('EUR'); // rough or net
    const outEmptyOwnEUR = rebaseMrates('RUB', 'USD');
    // Without own EUR, EUR must not appear as user rate after rebase
    const hasEur = Object.prototype.hasOwnProperty.call(outEmptyOwnEUR, 'EUR');
    S.mrate = { USD: 80, EUR: 93 };
    const out = rebaseMrates('RUB', 'USD');
    return {
      roughSrc: roughBefore.src,
      hasEurFromNet: hasEur,
      keys: Object.keys(out).sort(),
      rub: out.RUB,
      eur: out.EUR,
      usdAbsent: out.USD
    };
  });
  expect(['rough', 'net']).toContain(r.roughSrc);
  expect(r.hasEurFromNet).toBe(false);
  expect(r.keys).toEqual(['EUR', 'RUB']);
  expect(r.rub).toBeCloseTo(1 / 80, 8);
  expect(r.eur).toBeCloseTo(93 / 80, 8);
  expect(r.usdAbsent).toBeUndefined();
});

/* ===================== Base currency & historical immutability ===================== */

test('F20 base switch does not rewrite historical amt/start/oa; free money may change via rates only', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = true; S.cur = 'RUB'; S.mrate = { EUR: 100, USD: 80 }; RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 5000 },
      { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 25 }
    ];
    S.entries = [
      { id: 'e1', type: 'e', amt: 2000, oa: 20, oc: 'EUR', ca: 20, acc: 'eur', cat: 'tech', date: '2026-11-10', cls: 'need' },
      { id: 'i1', type: 'i', amt: 8000, acc: 'a1', cat: 'salary', date: '2026-11-25' }
    ];
    const snap = {
      startEur: accById('eur').start,
      startMain: accById('a1').start,
      eAmt: S.entries[0].amt,
      eOa: S.entries[0].oa,
      eCa: S.entries[0].ca,
      eurBalN: accBalN(accById('eur')),
      free: balance()
    };
    const old = 'RUB', neu = 'USD';
    S.mrate = rebaseMrates(old, neu);
    S.cur = neu;
    // Intentionally do NOT rewrite starts/amts (product rule after #70)
    return {
      snap,
      after: {
        startEur: accById('eur').start,
        startMain: accById('a1').start,
        eAmt: S.entries[0].amt,
        eOa: S.entries[0].oa,
        eCa: S.entries[0].ca,
        eurBalN: accBalN(accById('eur')),
        free: balance(),
        mrate: Object.assign({}, S.mrate)
      }
    };
  });
  expect(r.after.startEur).toBe(r.snap.startEur);
  expect(r.after.startMain).toBe(r.snap.startMain);
  expect(r.after.eAmt).toBe(r.snap.eAmt);
  expect(r.after.eOa).toBe(r.snap.eOa);
  expect(r.after.eCa).toBe(r.snap.eCa);
  expect(r.after.eurBalN).toBeCloseTo(r.snap.eurBalN, 5);
  // Residual risk (documented): free money in new base is revalued, not historically converted.
  expect(r.after.free).not.toBe(r.snap.free);
  expect(r.after.mrate.RUB).toBeCloseTo(1 / 80, 8);
});

test('F21 legacy FX transfer without fa must keep native balance when rate changes', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    const raw = {
      demo: false, simple: true, cur: 'RUB', mrate: { EUR: 100 },
      accounts: [
        { id: 'a1', type: 'main', start: 10000 },
        { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 50 }
      ],
      // Old dump: base amt only, no fa/ta
      entries: [{ id: 't1', type: 't', amt: 3000, date: '2026-11-01', from: 'a1', to: 'eur' }],
      incomes: [], recur: [], rules: []
    };
    S = migrate(JSON.parse(JSON.stringify(raw)));
    S.demo = false; RT = null;
    const locked = S.entries[0];
    const before = accBalN(accById('eur'));
    S.mrate = { EUR: 150 };
    const after = accBalN(accById('eur'));
    return { before, after, ta: locked.ta, uncertain: !!locked.fxTransferUncertain };
  });
  expect(r.uncertain).toBe(false);
  expect(r.ta).toBeCloseTo(30, 5);
  expect(r.before).toBeCloseTo(80, 5);
  expect(r.after).toBeCloseTo(r.before, 5);
});

test('F22 new FX transfer with fa/ta keeps native balance when rate changes', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = true; S.cur = 'RUB'; S.mrate = { EUR: 100 }; RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 10000 },
      { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 50 }
    ];
    S.entries = [{ id: 't1', type: 't', amt: 3000, fa: 30, ta: 30, date: '2026-11-01', from: 'a1', to: 'eur' }];
    const before = accBalN(accById('eur'));
    S.mrate = { EUR: 150 };
    const after = accBalN(accById('eur'));
    return { before, after };
  });
  expect(r.before).toBeCloseTo(80, 5);
  expect(r.after).toBeCloseTo(80, 5);
});

test('F23 AUD-1 both directions + no own rate → uncertain, no rough fa/ta, remigrate stable', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    const raw = {
      demo: false, simple: true, cur: 'RUB', mrate: {},
      accounts: [
        { id: 'a1', type: 'main', start: 20000 },
        { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 100 }
      ],
      entries: [
        { id: 'in', type: 't', amt: 5000, date: '2026-11-01', from: 'a1', to: 'eur' },
        { id: 'out', type: 't', amt: 2000, date: '2026-11-10', from: 'eur', to: 'a1' }
      ],
      incomes: [], recur: [], rules: []
    };
    const m1 = migrate(JSON.parse(JSON.stringify(raw)));
    const m2 = migrate(JSON.parse(JSON.stringify(m1)));
    S = m1; S.demo = false; RT = null; S.mrate = {};
    CUR.EUR = CUR.EUR || ['€', 'Euro', 93];
    const eIn = m1.entries.find(e => e.id === 'in');
    const eOut = m1.entries.find(e => e.id === 'out');
    const bal1 = accBalN(accById('eur'));
    S.mrate = { EUR: 200 }; // inventing rate later must not rewrite history
    const bal2 = accBalN(accById('eur'));
    const note = transferHistoryNote(eIn);
    const banner = fxTransferUncertainBanner();
    return {
      inU: !!eIn.fxTransferUncertain, outU: !!eOut.fxTransferUncertain,
      inTa: eIn.ta, outFa: eOut.fa,
      same: JSON.stringify(m1.entries) === JSON.stringify(m2.entries),
      bal1, bal2, note, hasBanner: !!(banner && banner.indexOf('data-fx="transfer"') >= 0)
    };
  });
  expect(r.inU).toBe(true);
  expect(r.outU).toBe(true);
  expect(r.inTa).toBeFalsy();
  expect(r.outFa).toBeFalsy();
  expect(r.same).toBe(true);
  // Without locked native, FX side does not invent amt/rate — start 100 stays
  expect(r.bal1).toBeCloseTo(100, 5);
  expect(r.bal2).toBeCloseTo(100, 5);
  expect(r.note).toMatch(/сверь остаток/i);
  expect(r.hasBanner).toBe(true);
});

test('F24 AUD-1 applyBackup / edit clear / delete+undo keep transfer semantics', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-01';
    const backup = {
      demo: false, simple: true, cur: 'RUB', mrate: { EUR: 100 },
      accounts: [
        { id: 'a1', type: 'main', start: 10000 },
        { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 50 }
      ],
      entries: [{ id: 't1', type: 't', amt: 3000, date: '2026-11-01', from: 'a1', to: 'eur' }],
      incomes: [], recur: [], rules: []
    };
    S = migrate(JSON.parse(JSON.stringify(backup)));
    S.demo = false; RT = null;
    const afterMig = { ta: S.entries[0].ta, eur: accBalN(accById('eur')) };
    // Local newer transfer then restore backup — extras kept, legacy repaired again
    S.entries.push({ id: 't2', type: 't', amt: 100, fa: 1, ta: 1, date: '2026-11-20', from: 'a1', to: 'eur' });
    await applyBackup(JSON.parse(JSON.stringify(backup)),{confirmed:true});
    const afterBak = {
      ids: S.entries.map(e => e.id).sort(),
      t1ta: S.entries.find(e => e.id === 't1').ta,
      eur: accBalN(accById('eur'))
    };
    // Edit: re-save with explicit fa/ta clears uncertainty path (simulate save write)
    const e = S.entries.find(x => x.id === 't1');
    e.ta = 30; e.fa = undefined; delete e.fxTransferUncertain;
    const afterEdit = accBalN(accById('eur'));
    S.mrate = { EUR: 180 };
    const afterRate = accBalN(accById('eur'));
    // Delete + undo
    const snap = JSON.stringify(S.entries);
    const removed = S.entries.filter(x => x.id === 't1');
    S.entries = S.entries.filter(x => x.id !== 't1');
    const afterDel = accBalN(accById('eur'));
    S.entries = JSON.parse(snap);
    const afterUndo = accBalN(accById('eur'));
    return { afterMig, afterBak, afterEdit, afterRate, afterDel, afterUndo, removedN: removed.length };
  });
  expect(r.afterMig.ta).toBeCloseTo(30, 5);
  expect(r.afterMig.eur).toBeCloseTo(80, 5);
  expect(r.afterBak.ids).toEqual(['t1', 't2']);
  expect(r.afterBak.t1ta).toBeCloseTo(30, 5);
  expect(r.afterEdit).toBeCloseTo(81, 5); // 50+30+1
  expect(r.afterRate).toBeCloseTo(81, 5);
  expect(r.afterDel).toBeCloseTo(51, 5); // 50+1
  expect(r.afterUndo).toBeCloseTo(81, 5);
  expect(r.removedN).toBe(1);
});

/* ===================== Migration / import ===================== */

test('F30 synthetic legacy migrate twice is idempotent; uncertain funding kept', async ({ page }) => {
  const raw = JSON.stringify(LEGACY);
  const r = await probe(page, new Function(`
    const raw = ${raw};
    const m1 = migrate(JSON.parse(JSON.stringify(raw)));
    const m2 = migrate(JSON.parse(JSON.stringify(m1)));
    const fund = m1.entries.find(e => e.id === 'fund1');
    const pig = fund && fund.funding && fund.funding.find(p => p.acc === 'eur');
    const same = JSON.stringify(m1.accounts) === JSON.stringify(m2.accounts)
      && JSON.stringify(m1.entries) === JSON.stringify(m2.entries);
    return {
      same,
      uncertain: !!(pig && pig.fxUncertain),
      nat: pig && pig.nat,
      flag: !!(fund && fund.fxFundingUncertain),
      archived: m1.accounts.filter(a => a.archived).map(a => a.id),
      nEntries: m1.entries.length
    };
  `));
  expect(r.same).toBe(true);
  expect(r.uncertain).toBe(true);
  expect(r.nat).toBeFalsy();
  expect(r.flag).toBe(true);
  expect(r.archived).toContain('gone');
  expect(r.nEntries).toBe(LEGACY.entries.length);
});

test('F31 applyBackup keeps post-backup extras; second restore does not duplicate extras', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-01';
    const backup = {
      cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [{ id: 'old', type: 'e', amt: 100, cat: 'cafe', date: '2026-11-01', acc: 'a1', cls: 'need' }],
      incomes: [], recur: [], rules: []
    };
    S = migrate(JSON.parse(JSON.stringify(backup)));
    S.demo = false;
    // Local newer entry
    S.entries.push({ id: 'new1', type: 'e', amt: 50, cat: 'cafe', date: '2026-11-20', acc: 'a1', cls: 'need' });
    await applyBackup(JSON.parse(JSON.stringify(backup)),{confirmed:true});
    const after1 = S.entries.map(e => e.id).sort();
    const bal1 = accBalN(accById('a1'));
    await applyBackup(JSON.parse(JSON.stringify(backup)),{confirmed:true});
    const after2 = S.entries.map(e => e.id).sort();
    const bal2 = accBalN(accById('a1'));
    return { after1, after2, bal1, bal2 };
  });
  expect(r.after1).toEqual(['new1', 'old']);
  expect(r.after2).toEqual(['new1', 'old']);
  expect(r.bal1).toBe(850);
  expect(r.bal2).toBe(850);
});

test('F32 merge3: same entry id prefers one funding version; no duplicate ids', async ({ page }) => {
  const r = await probe(page, () => {
    const base = {
      accounts: [{ id: 'a1', type: 'main', start: 0 }],
      entries: [{ id: 'e1', type: 'e', amt: 10, acc: 'a1', cat: 'cafe', date: '2026-11-01', funding: [{ acc: 'a1', amt: 10, nat: 10, cur: 'RUB' }] }]
    };
    const local = JSON.parse(JSON.stringify(base));
    local.entries[0].amt = 12;
    local.entries[0].funding = [{ acc: 'a1', amt: 12, nat: 12, cur: 'RUB' }];
    const remote = JSON.parse(JSON.stringify(base));
    remote.entries.push({ id: 'e2', type: 'e', amt: 3, acc: 'a1', cat: 'prod', date: '2026-11-02' });
    const m = merge3(base, local, remote);
    const ids = m.entries.map(e => e.id).sort();
    return { ids, e1amt: m.entries.find(e => e.id === 'e1').amt, n: m.entries.length };
  });
  expect(r.ids).toEqual(['e1', 'e2']);
  expect(r.n).toBe(2);
  expect(r.e1amt).toBe(12);
});

/* ===================== Edges & combinations ===================== */

test('F40 fractional / zero-reject / large / negative debt', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.demo = false; S.simple = true; S.dayLimit = 100; S.planCalc = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 0.1 },
      { id: 'debt', type: 'debt', start: -1e9 }
    ];
    S.entries = [
      { id: 'e1', type: 'e', amt: 0.07, cat: 'cafe', date: T, acc: 'a1', cls: 'need' },
      { id: 'i1', type: 'i', amt: 1e6 + 0.33, cat: 'salary', date: T, acc: 'a1' },
      { id: 'td', type: 't', amt: 500.125, date: T, from: 'a1', to: 'debt' }
    ];
    return {
      main: accBalN(accById('a1')),
      debt: accBalN(accById('debt')),
      free: balance(),
      day: dayNet(T).v
    };
  });
  // Independent: main = 0.1 - 0.07 + 1000000.33 - 500.125
  expect(r.main).toBeCloseTo(0.1 - 0.07 + 1000000.33 - 500.125, 2);
  expect(r.debt).toBeCloseTo(-1e9 + 500.125, 2);
  expect(r.free).toBeCloseTo(r.main, 2);
  expect(r.day).toBeCloseTo(0.07, 2);
});

test('F41 combo funding+refund+delete restores both wallets', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.demo = false; S.simple = true; S.cur = 'RUB'; S.mrate = { EUR: 100 };
    S.accounts = [
      { id: 'a1', type: 'main', start: 5000 },
      { id: 'eur', type: 'other', live: true, planSpend: true, cur: 'EUR', start: 30 }
    ];
    S.entries = [{
      id: 'buy', type: 'e', amt: 50, cat: 'tech', date: '2026-11-20', acc: 'a1', cls: 'need',
      funding: [
        { acc: 'a1', amt: 20, nat: 20, cur: 'RUB' },
        { acc: 'eur', amt: 30, nat: 0.3, cur: 'EUR' }
      ]
    }, {
      id: 'ref', type: 'i', amt: 10, cat: 'refund', date: '2026-11-21', acc: 'a1', for: 'buy'
    }];
    const mid = { main: accBalN(accById('a1')), eur: accBalN(accById('eur')), free: balance() };
    S.entries = S.entries.filter(e => e.id !== 'buy' && e.id !== 'ref');
    const after = { main: accBalN(accById('a1')), eur: accBalN(accById('eur')), free: balance() };
    return { mid, after };
  });
  expect(r.mid.main).toBeCloseTo(5000 - 20 + 10, 5);
  expect(r.mid.eur).toBeCloseTo(30 - 0.3, 5);
  expect(r.after.main).toBe(5000);
  expect(r.after.eur).toBe(30);
  expect(r.after.free).toBeCloseTo(5000 + 30 * 100, 5);
});

test('F42 archive excludes from free money; history spend preserved when planSpend', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.demo = false; S.simple = true; S.dayLimit = 500;
    S.accounts = [
      { id: 'a1', type: 'main', start: 3000 },
      { id: 'side', type: 'other', live: true, planSpend: true, start: 0 }
    ];
    S.entries = [
      { id: 't1', type: 't', amt: 400, date: '2026-11-28', from: 'a1', to: 'side' },
      { id: 'e1', type: 'e', amt: 400, cat: 'cafe', date: '2026-11-29', acc: 'side', cls: 'need' }
    ];
    const before = { free: balance(), day: dayNet('2026-11-29').v, can: canArchiveAccount(accById('side')) };
    accById('side').archived = true; accById('side').archivedAt = T;
    const after = { free: balance(), day: dayNet('2026-11-29').v, can: canArchiveAccount(accById('side')) };
    return { before, after };
  });
  expect(r.before.can).toBe('');
  expect(r.before.free).toBe(2600);
  expect(r.before.day).toBe(400);
  expect(r.after.free).toBe(2600);
  expect(r.after.day).toBe(400);
});

test('F43 income advance + payYm year boundary without double count in fullPlan', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-28';
    S.demo = false; S.simple = false; S.irreg = false; S.cur = 'RUB';
    S.accounts = [{ id: 'a1', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'sal', name: 'ЗП', amt: 50000, day: 1,
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0,
        start: '2026-01-01', dates: [1], interval: 1, unit: 'days', quantity: 1,
        share: 50, days: [], hours: 8, method: 'fixed', shift: true, secondId: '', cur: 'RUB'
      }
    }];
    S.recur = []; S.rules = []; S.rare = [];
    // Actual receipt already posted for Jan period on Dec 28
    S.entries = [{ id: 'got', type: 'i', amt: 50000, cat: 'salary', date: '2026-12-28', acc: 'a1', iid: 'sal', payYm: '2027-01', note: 'ЗП' }];
    const rows = incomeRowsForPeriod('2027-01');
    const actual = incomeFor(rows[0], '2027-01');
    const fp = fullPlan();
    return { actual, inc: fp.inc, nRows: rows.length, bal: balance() };
  });
  expect(r.nRows).toBe(1);
  expect(r.actual).toBe(50000);
  expect(r.inc).toBe(50000); // not 100000
  expect(r.bal).toBe(50000);
});

/* ===================== UI persist ===================== */

test('F50 UI: expense + deposit to piggy + reload preserves balances', async ({ page }) => {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12, 0));
  await page.goto('/index.html');
  await page.click('[data-a=onbNext]');
  await page.fill('#ob_bal', '20000');
  await page.click('[data-a=onbNext]');
  await page.fill('#ob_lim', '1500');
  await page.click('[data-a=onbNext]');
  await page.click('[data-a=onbGo]');
  await expect(page.locator('.hero .big')).toContainText('20');

  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('podkopka-v1'));
    d.accounts = [
      { id: 'a1', name: 'Основная карта', type: 'main', start: 20000 },
      { id: 'card', name: 'Наличные', type: 'other', live: true, planSpend: true, start: 3000 },
      { id: 'pig', name: 'Копилка', type: 'save', start: 0, goal: 5000 }
    ];
    d.unameAsked = 1;
    localStorage.setItem('podkopka-v1', JSON.stringify(d));
  });
  await page.reload();

  // Expense via real form (same path as app.spec)
  await page.click('.tabs .plus');
  await page.fill('#f_amt', '750.5');
  await page.fill('#f_note', 'Кофе и круассан');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();

  // Deposit to piggy via wallet UI
  await page.locator('#tabs >> text=Кошелёк').click();
  await page.locator('.ux-wallet-nav [data-a=walletPage][data-v=save]').click();
  await page.click('[data-a=newDeposit]');
  await expect(page.locator('#f_amt')).toBeVisible();
  await page.fill('#f_amt', '1000');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Копилки');
  await page.click('[data-a=walletBack]');
  await expect(page.locator('#ov .sheet')).toBeHidden();

  const readStore = () => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')));
  const balOf = (st, id) => {
    const a = st.accounts.find(x => x.id === id);
    let b = +a.start || 0;
    for (const x of st.entries || []) {
      if (x.demo || x.hist || x.nobal) continue;
      if (x.type === 't') {
        if (x.from === id) b -= +x.amt;
        if (x.to === id) b += +x.amt;
      } else if (x.type === 'e' && (x.acc === id || (x.funding || []).some(p => p.acc === id))) {
        if (x.funding) {
          const p = x.funding.find(p => p.acc === id);
          b -= p ? +(p.nat != null ? p.nat : p.amt) : 0;
        } else b -= +x.amt;
      } else if (x.type === 'i' && x.acc === id) b += +x.amt;
    }
    return Math.round(b * 100) / 100;
  };

  const beforeSt = await readStore();
  const before = {
    main: balOf(beforeSt, 'a1'),
    card: balOf(beforeSt, 'card'),
    pig: balOf(beforeSt, 'pig'),
    n: beforeSt.entries.filter(e => !e.demo).length
  };
  expect(before.n).toBeGreaterThanOrEqual(2);
  expect(before.pig).toBeCloseTo(1000, 2);
  expect(before.main).toBeCloseTo(20000 - 750.5 - 1000, 2);
  expect(before.card).toBe(3000);

  await page.reload();
  const afterSt = await readStore();
  const after = {
    main: balOf(afterSt, 'a1'),
    card: balOf(afterSt, 'card'),
    pig: balOf(afterSt, 'pig'),
    n: afterSt.entries.filter(e => !e.demo).length
  };
  expect(after).toEqual(before);
  await expect(page.locator('.hero .big')).toContainText('21');
});

test('F51 UI: delete expense then undo restores balance after reload path', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.demo = false; S.simple = true;
    S.accounts = [{ id: 'a1', type: 'main', start: 5000 }];
    S.entries = [{ id: 'e1', type: 'e', amt: 300, cat: 'cafe', date: T, acc: 'a1', cls: 'need' }];
    const b0 = balance();
    // emulate delEntryUndo then toast undo callback
    const removed = S.entries.splice(0, 1);
    const b1 = balance();
    S.entries.splice(0, 0, removed[0]);
    const b2 = balance();
    saveLocal();
    const raw = localStorage.getItem('podkopka-v1');
    const packed = JSON.parse(raw);
    S = migrate(packed); S.demo = false;
    const b3 = balance();
    return { b0, b1, b2, b3 };
  });
  expect(r.b0).toBe(4700);
  expect(r.b1).toBe(5000);
  expect(r.b2).toBe(4700);
  expect(r.b3).toBe(4700);
});
