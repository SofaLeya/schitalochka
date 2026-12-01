/**
 * Residual FX defects after PR #69 acceptance: D1 (fxGap leak), D4 (rough→nat), D5 (rough→own mrate).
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
      body: html.replace(marker, 'window.__fxRes = ' + scenario.toString() + ';\n' + marker)
    });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__fxRes());
}

/* ---------- D1: fxGap must survive irreg / self-pay and cash paths ---------- */

test('R1: planInfo0 keeps fxGap under irreg + self-pay (no inflated day limit)', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.irreg = true;
    S.cur = 'USD';
    S.mrate = {};
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 500 }];
    S.selfPay = { amt: 3100, every: 'm', acc: 'a1' };
    S.incomes = [{ id: 'side', name: 'Side', amt: 100, day: 20 }];
    S.recur = [{ id: 'rent', name: 'EUR rent', amt: 1000, day: 5, cat: 'rent', cur: 'EUR' }];
    S.entries = []; S.rules = []; S.rare = [];
    const saved = CUR.EUR;
    CUR.EUR = ['€', 'Euro', 0];
    const info = rateInfo('EUR');
    const miss = recurFxNotes().miss.length;
    const p1 = planInfo1();
    const p0 = planInfo0();
    const dl = dayLimit();
    const inflated = planCalcVal({ inc: 3100, fixed: 0, save: 0, irr: 0 });
    CUR.EUR = saved;
    return { info, p1, p0, dl, inflated, miss };
  });
  expect(r.info.src).toBe('none');
  expect(r.miss).toBeGreaterThan(0);
  expect(r.p1.fxGap).toBeTruthy();
  expect(r.p0.fxGap).toBeTruthy();
  expect(r.p0.v).toBe(0);
  expect(r.dl).toBe(0);
  expect(r.inflated).toBeGreaterThan(0);
});

test('R2: perDay / cashUntil / fcCalc mark incomplete FX dues (no inflated avail)', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
    S.irreg = false;
    S.cur = 'USD';
    S.mrate = {};
    RT = null;
    S.accounts = [{ id: 'a1', type: 'main', start: 2000 }];
    S.incomes = [{ id: 'sal', name: 'Salary', amt: 3000, day: 25 }];
    S.recur = [{ id: 'rent', name: 'EUR rent', amt: 1000, day: 10, cat: 'rent', cur: 'EUR' }];
    S.entries = []; S.rules = []; S.rare = []; S.fcPlans = [];
    const saved = CUR.EUR;
    CUR.EUR = ['€', 'Euro', 0];
    const ev = plannedItems(T, 40);
    const gapItems = ev.filter(e => e.fxGap);
    const cf = cashUntil(ev, '2026-12-25', {}, {});
    const pd = perDay();
    const fc = fcCalc();
    CUR.EUR = saved;
    return {
      gapN: gapItems.length,
      cf,
      pd,
      fc: fc && { avail: fc.avail, due: fc.due, left: fc.left, fxGap: fc.fxGap },
      bal: balance()
    };
  });
  expect(r.gapN).toBeGreaterThan(0);
  expect(r.cf.fxGap).toBeTruthy();
  expect(r.pd.fxGap).toBeTruthy();
  expect(r.pd.val).toBe(0);
  expect(r.fc).toBeTruthy();
  expect(r.fc.fxGap).toBeTruthy();
  // Must not treat missing FX dues as 0 and report full balance as available
  expect(r.fc.avail).toBe(0);
  expect(r.fc.left).toBe(0);
});

/* ---------- D4: migrate must not lock rough into trusted nat ---------- */

test('R3: migrate funding without own rate keeps data and marks uncertainty (no trusted rough nat)', async ({ page }) => {
  const r = await probe(page, () => {
    const raw = {
      cur: 'USD',
      mrate: {}, // no own EUR rate — only rough table exists
      accounts: [
        { id: 'a1', type: 'main', start: 40 },
        { id: 'pig', type: 'save', start: 100, cur: 'EUR' }
      ],
      entries: [{
        id: 'p1', type: 'e', amt: 50,
        cat: 'rent', date: '2026-12-12', note: 'Mortgage', rid: 'mort', cls: 'need', acc: 'a1',
        funding: [{ acc: 'a1', amt: 20 }, { acc: 'pig', amt: 30 }]
      }],
      incomes: [], recur: [], rules: []
    };
    const migrated = migrate(JSON.parse(JSON.stringify(raw)));
    const e = migrated.entries[0];
    const pig = e && e.funding && e.funding.find(p => p.acc === 'pig');
    const main = e && e.funding && e.funding.find(p => p.acc === 'a1');
    // Apply migrated state and change rough-equivalent rate — trusted nat must not pretend lock from rough
    S.cur = 'USD';
    S.mrate = { EUR: 2 }; // later user sets own rate
    S.accounts = migrated.accounts;
    S.entries = migrated.entries;
    RT = null;
    const debitGuess = expenseDebit(e, accById('pig'));
    return {
      keptFunding: !!(e && e.funding && e.funding.length === 2),
      pig,
      main,
      entryUncertain: !!(e && e.fxFundingUncertain),
      debitGuess,
      // If rough were locked at ~30/roughEUR, changing own rate would NOT move debit — that would be false certainty
    };
  });
  expect(r.keptFunding).toBe(true);
  expect(r.main.nat).toBe(20); // base currency part is exact
  expect(r.pig.fxUncertain).toBeTruthy();
  expect(r.entryUncertain).toBeTruthy();
  // Must not present a locked trusted nat invented from rough
  expect(r.pig.natSrc === 'rough' || !(r.pig.nat > 0) || r.pig.fxUncertain).toBeTruthy();
  if (r.pig.nat > 0 && !r.pig.fxUncertain) {
    throw new Error('rough-derived nat must not look trusted');
  }
});

test('R4: migrate funding with own rate may stamp nat; still valid and rate-stable', async ({ page }) => {
  const r = await probe(page, () => {
    const raw = {
      cur: 'USD',
      mrate: { EUR: 1.1 },
      accounts: [
        { id: 'a1', type: 'main', start: 20 },
        { id: 'pig', type: 'save', start: 100, cur: 'EUR' }
      ],
      entries: [{
        id: 'p1', type: 'e', amt: 50,
        cat: 'rent', date: '2026-12-12', note: 'Mortgage', acc: 'a1',
        funding: [{ acc: 'a1', amt: 20 }, { acc: 'pig', amt: 30 }]
      }],
      incomes: [], recur: [], rules: []
    };
    const migrated = migrate(JSON.parse(JSON.stringify(raw)));
    const pig = migrated.entries[0].funding.find(p => p.acc === 'pig');
    S.cur = 'USD'; S.mrate = { EUR: 1.1 }; S.accounts = migrated.accounts; S.entries = migrated.entries; RT = null;
    const before = accBalN(accById('pig'));
    S.mrate = { EUR: 2 };
    const after = accBalN(accById('pig'));
    return { pig, before, after, oracle: Math.round((30 / 1.1) * 100) / 100 };
  });
  expect(r.pig.fxUncertain).toBeFalsy();
  expect(r.pig.nat).toBeCloseTo(r.oracle, 2);
  expect(r.after).toBeCloseTo(r.before, 2);
});

/* ---------- D5: rebaseMrates must not promote rough to own ---------- */

test('R5: rebaseMrates without own rate for new base does not invent own mrate from rough', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01';
    S.demo = false; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { RUB: 0.01 }; // own RUB only — no own EUR
    RT = null;
    const infoBefore = rateInfo('EUR'); // rough
    const reb = rebaseMrates('USD', 'EUR');
    S.cur = 'EUR';
    S.mrate = reb;
    const usd = rateInfo('USD');
    const rub = rateInfo('RUB');
    const keys = Object.keys(S.mrate || {});
    return {
      infoBeforeSrc: infoBefore.src,
      reb,
      keys,
      usdSrc: usd.src,
      rubSrc: rub.src,
      // Historical entry amts must remain untouched by switch helper itself
    };
  });
  expect(r.infoBeforeSrc).toBe('rough');
  // Must not write rough-derived cross rates into mrate as user-owned
  expect(Object.keys(r.reb).length).toBe(0);
  expect(r.keys.length).toBe(0);
  expect(r.usdSrc).not.toBe('own');
});

test('R6: rebaseMrates with own rate for new base converts only previous own rates', async ({ page }) => {
  const r = await probe(page, () => {
    S.cur = 'USD';
    S.mrate = { EUR: 1.1, RUB: 0.01 };
    RT = null;
    const reb = rebaseMrates('USD', 'EUR');
    return { reb };
  });
  expect(r.reb.USD).toBeCloseTo(1 / 1.1, 8);
  expect(r.reb.RUB).toBeCloseTo(0.01 / 1.1, 8);
  expect(r.reb.EUR).toBeUndefined();
});

test('R7: base currency switch does not rewrite historical entry amt / account start', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15';
    S.demo = false; S.simple = true; S.setup = 1; S.onb = 1;
    S.cur = 'USD';
    S.mrate = { EUR: 1.1 };
    RT = null;
    S.accounts = [
      { id: 'a1', type: 'main', start: 100 },
      { id: 'eu', type: 'other', live: true, start: 50, cur: 'EUR' }
    ];
    S.entries = [
      { id: 'e1', type: 'e', amt: 40, cat: 'cafe', date: '2026-12-10', acc: 'a1' },
      { id: 'i1', type: 'i', amt: 1100, oa: 1000, oc: 'EUR', cat: 'side', date: '2026-12-12', acc: 'a1' }
    ];
    const before = {
      amts: S.entries.map(e => e.amt),
      starts: S.accounts.map(a => a.start),
      euN: accBalN(accById('eu'))
    };
    const oldB = 'USD', neu = 'EUR';
    const reb = rebaseMrates(oldB, neu);
    S.recur = []; S.incomes = [{ id: 'x', name: 'x', amt: 1, day: 1 }];
    (S.incomes || []).forEach(function (r0) { if (!r0.cur || !CUR[r0.cur]) r0.cur = oldB; });
    S.cur = neu; S.mrate = reb;
    const after = {
      amts: S.entries.map(e => e.amt),
      starts: S.accounts.map(a => a.start),
      euN: accBalN(accById('eu')),
      mrate: Object.assign({}, S.mrate)
    };
    return { before, after };
  });
  expect(r.after.amts).toEqual(r.before.amts);
  expect(r.after.starts).toEqual(r.before.starts);
  expect(r.after.euN).toBe(r.before.euN);
});
