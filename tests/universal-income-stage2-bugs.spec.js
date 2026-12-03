const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('stage2-bugs probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s2b = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s2b());
}

test('BUG-05: carryTargetDate prefers live toPayKey over stale toDate', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }];
    S.rules = []; S.recur = []; S.entries = []; S.carry = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10, amt: 50000,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0,
        start: '2026-01-01', dates: [10], shift: false,
        overrides: { 'job@2026-08#10': { amt: 50000, date: '2026-08-12' } }
      }
    }];
    const moved = incomeRows('2026-08').find(x => sourceRootId(x) === 'job' && x.scheduled === '2026-08-12');
    const key = payKey(moved);
    const live = carryTargetDate({ id: 'c1', acc: 'p', amt: 1000, from: '2026-07-25', toPayKey: key, toDate: '2026-08-10' });
    S.incomes[0].source.overrides['job@2026-09#10'] = { amt: 50000, date: '2026-09-08' };
    const sep = incomeRows('2026-09').find(x => sourceRootId(x) === 'job' && x.scheduled === '2026-09-08');
    const across = carryTargetDate({ id: 'c2', acc: 'p', amt: 500, from: '2026-07-25', toPayKey: payKey(sep), toDate: '2026-09-10' });
    S.incomes[0].source.overrides['job@2027-01#10'] = { amt: 50000, date: '2027-01-11' };
    const jan = incomeRows('2027-01').find(x => sourceRootId(x) === 'job' && x.scheduled === '2027-01-11');
    const year = carryTargetDate({ id: 'c3', acc: 'p', amt: 200, from: '2026-12-25', toPayKey: payKey(jan), toDate: '2027-01-10' });
    return { live, across, year, key, sepKey: payKey(sep), janKey: payKey(jan) };
  });
  expect(r.key).toBeTruthy();
  expect(r.live).toBe('2026-08-12');
  expect(r.across).toBe('2026-09-08');
  expect(r.year).toBe('2027-01-11');
});

test('BUG-06: orphan when target gone — no silent fallback date', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }];
    S.rules = []; S.recur = []; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10, amt: 50000,
      source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [10], shift: false }
    }];
    const row = incomeRows('2026-08').find(x => sourceRootId(x) === 'job');
    const key = payKey(row);
    S.carry = [{ id: 'c1', acc: 'p', amt: 3990, from: '2026-07-25', toPayKey: key, toDate: '2026-08-10' }];
    const before = { alive: carryTargetAlive(S.carry[0]), orphans: carryOrphans().length, date: carryTargetDate(S.carry[0]), key };
    S.incomes[0].source.archived = true;
    const archived = { alive: carryTargetAlive(S.carry[0]), orphans: carryOrphans().map(c => c.id), date: carryTargetDate(S.carry[0]) };
    delete S.incomes[0].source.archived;
    S.carry[0].toPayKey = 'job@2099-01#ghost';
    S.carry[0].toDate = '2099-01-15';
    const gone = { alive: carryTargetAlive(S.carry[0]), orphans: carryOrphans().map(c => c.id), date: carryTargetDate(S.carry[0]) };
    return { before, archived, gone };
  });
  expect(r.before.key).toBeTruthy();
  expect(r.before.alive).toBe(true);
  expect(r.before.orphans).toBe(0);
  expect(r.before.date).toBe('2026-08-10');
  expect(r.archived.alive).toBe(false);
  expect(r.archived.orphans).toEqual(['c1']);
  expect(r.archived.date).toBe(null);
  expect(r.gone.alive).toBe(false);
  expect(r.gone.orphans).toEqual(['c1']);
  expect(r.gone.date).toBe(null);
});

test('BUG-07: prefs and carry bind to occKey, not only day', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }, { id: 'v', name: 'Отпуск', type: 'save', start: 0 }];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 15000, day: 25, acc: 'p' }, { id: 'r2', name: 'Отпуск', amt: 8000, day: 25, acc: 'v' }];
    S.recur = []; S.entries = []; S.payoutPrefs = {};
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 30000,
      source: {
        kind: 'tk', planMode: 'manual', freq: 'monthly', basis: 'payment', amount: 30000, net: true, tax: 0,
        start: '2026-01-01', dates: [25], shift: false,
        overrides: {
          'job@2026-07#a': { amt: 22000, date: '2026-07-25', note: 'первая' },
          'job@2026-07#b': { amt: 30000, date: '2026-07-25', note: 'вторая' }
        }
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const a = rows[0], b = rows[1];
    setPayoutPref(dayPrefKey(25), { shortfallPolicy: 'proportional' });
    setPayoutPref(srcPrefKey('job'), { shortfallPolicy: 'priority' });
    setPayoutPref(occPrefKey(payKey(a)), { shortfallPolicy: 'carryNext', carryTo: { kind: 'occurrence', id: payKey(b) } });
    setPayoutPref(occPrefKey(payKey(b)), { shortfallPolicy: 'ask' });
    const prefA = resolvePayoutPref(25, 'job', payKey(a));
    const prefB = resolvePayoutPref(25, 'job', payKey(b));
    const ctxA = payoutContext(25, '2026-07', payKey(a));
    S.carry = [
      { id: 'cA', acc: 'p', amt: 1000, from: '2026-06-25', toPayKey: payKey(a), fromPayKey: 'x' },
      { id: 'cB', acc: 'v', amt: 2000, from: '2026-06-25', toPayKey: payKey(b), fromPayKey: 'y' }
    ];
    return {
      prefA: prefA.shortfallPolicy, prefB: prefB.shortfallPolicy,
      carryToA: ctxA.carryTarget && ctxA.carryTarget.key,
      forA: carryForPayout(25, '2026-07', '2026-07-25', payKey(a)).map(c => c.id),
      forB: carryForPayout(25, '2026-07', '2026-07-25', payKey(b)).map(c => c.id),
      aKey: payKey(a), bKey: payKey(b)
    };
  });
  expect(r.prefA).toBe('carryNext');
  expect(r.prefB).toBe('ask');
  expect(r.carryToA).toBe(r.bKey);
  expect(r.forA).toEqual(['cA']);
  expect(r.forB).toEqual(['cB']);
});

test('BUG-08: free never auto-selected; proportional/priority do not create carry', async ({ page }) => {
  const r = await probe(page, () => ({
    modeNoNext: shortfallModeChoice({ shortfallPolicy: 'carryNext' }, null),
    modeProp: shortfallModeChoice({ shortfallPolicy: 'proportional' }, '2026-08-10'),
    modePri: shortfallModeChoice({ shortfallPolicy: 'priority' }, '2026-08-10'),
    modeFree: shortfallModeChoice({ shortfallPolicy: 'free' }, '2026-08-10'),
    modeAsk: shortfallModeChoice({ shortfallPolicy: 'ask' }, null),
    createsCarry: {
      carryNext: shortfallCreatesCarry('carryNext'),
      proportional: shortfallCreatesCarry('proportional'),
      priority: shortfallCreatesCarry('priority'),
      free: shortfallCreatesCarry('free'),
      none: shortfallCreatesCarry('none'),
      ask: shortfallCreatesCarry('ask')
    }
  }));
  expect(r.modeNoNext).toBe('none');
  expect(r.modeProp).toBe('none');
  expect(r.modePri).toBe('none');
  expect(r.modeFree).toBe('free');
  expect(r.modeAsk).toBe('none');
  expect(r.createsCarry.carryNext).toBe(true);
  expect(r.createsCarry.proportional).toBe(false);
  expect(r.createsCarry.priority).toBe(false);
  expect(r.createsCarry.free).toBe(false);
});

test('BUG-09: undo income restores only that payout carries', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }, { id: 'v', name: 'Отпуск', type: 'save', start: 0 }];
    S.rules = []; S.recur = []; S.carry = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 30000,
      source: {
        kind: 'tk', planMode: 'manual', freq: 'monthly', basis: 'payment', amount: 30000, net: true, tax: 0,
        start: '2026-01-01', dates: [25], shift: false,
        overrides: {
          'job@2026-07#a': { amt: 22000, date: '2026-07-25', note: 'a' },
          'job@2026-07#b': { amt: 30000, date: '2026-07-25', note: 'b' }
        }
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const a = rows[0], b = rows[1];
    S.entries = [
      { id: 'ia', type: 'i', amt: 22000, cat: 'salary', date: T, iid: a.id, payYm: '2026-07', acc: 'a1' },
      { id: 'ib', type: 'i', amt: 30000, cat: 'salary', date: T, iid: b.id, payYm: '2026-07', acc: 'a1' },
      { id: 'ta', type: 't', amt: 1000, date: T, payYm: '2026-07', from: 'a1', to: 'p', payKey: payKey(a), carryRestore: { id: 'ca', acc: 'p', amt: 1000, from: T, fromPayKey: payKey(a), toPayKey: payKey(b) } },
      { id: 'tb', type: 't', amt: 2000, date: T, payYm: '2026-07', from: 'a1', to: 'v', payKey: payKey(b), carryRestore: { id: 'cb', acc: 'v', amt: 2000, from: T, fromPayKey: payKey(b), toPayKey: 'next' } }
    ];
    const restored = restoreCarriesForIncome(a, '2026-07');
    return {
      restoredIds: restored.map(c => c.id).sort(),
      leftTransfers: S.entries.filter(e => e.type === 't').map(e => e.id),
      incomes: S.entries.filter(e => e.type === 'i').map(e => e.id),
      carry: (S.carry || []).map(c => c.id).sort()
    };
  });
  expect(r.restoredIds).toEqual(['ca']);
  expect(r.leftTransfers).toEqual(['tb']);
  expect(r.incomes).toEqual(['ia', 'ib']);
  expect(r.carry).toEqual(['ca']);
});

test('extras: carryTo applied, surplusPolicy, partial carry, dayLimit once', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }, { id: 'v', name: 'Отпуск', type: 'save', start: 0 }];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 15000, day: 25, acc: 'p' }, { id: 'r2', name: 'Отпуск', amt: 8000, day: 25, acc: 'v' }];
    S.recur = []; S.entries = []; S.payoutPrefs = {};
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 52000,
      source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 52000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], shift: false }
    }];
    const aug = incomeRows('2026-08').find(x => +x.day === 10) || incomeRows('2026-08')[0];
    const toKey = payKey(aug);
    setPayoutPref(dayPrefKey(25), { shortfallPolicy: 'carryNext', carryTo: { kind: 'occurrence', id: toKey }, surplusPolicy: 'rules', mode: 'part' });
    const ctx = payoutContext(25, '2026-07');
    const plan = applySurplusToRules([{ baseAmt: 15000, amt: 15000 }, { baseAmt: 8000, amt: 8000 }], 52000, resolvePayoutPref(25));
    S.carry = [{ id: 'c1', acc: 'p', amt: 3990, from: '2026-07-25', toPayKey: toKey, toDate: '2026-08-10' }];
    const left = applyCarryPayment('c1', 1000);
    T = '2026-07-26';
    const carries = plannedItems(T, 50).filter(e => e.carry && e.id === 'c1');
    return {
      tgtKey: ctx.carryTarget && ctx.carryTarget.key, toKey,
      surplusSum: plan.reduce((a, x) => a + x.amt, 0),
      leftAmt: left && left.amt, leftKey: left && left.toPayKey,
      carryN: carries.length, dueCarry: carries.reduce((a, e) => a + e.amt, 0)
    };
  });
  expect(r.tgtKey).toBe(r.toKey);
  expect(r.surplusSum).toBe(52000);
  expect(r.leftAmt).toBe(2990);
  expect(r.leftKey).toBe(r.toKey);
  expect(r.carryN).toBe(1);
  expect(r.dueCarry).toBe(2990);
});

test('UI E2E: two same-day incomes, occ prefs, carry to second, cancel independent, reload', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'a1', name: 'Карта', type: 'main', start: 80000 },
      { id: 'p', name: 'Подушка', type: 'save', start: 0 },
      { id: 'v', name: 'Отпуск', type: 'save', start: 0 }
    ];
    S.rules = [
      { id: 'r1', name: 'Подушка', amt: 15000, day: 25, acc: 'p' },
      { id: 'r2', name: 'Отпуск', amt: 8000, day: 25, acc: 'v' }
    ];
    S.recur = []; S.entries = []; S.carry = []; S.skips = []; S.payoutPrefs = {};
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 30000,
      source: {
        kind: 'tk', planMode: 'manual', freq: 'monthly', basis: 'payment', amount: 30000, net: true, tax: 0,
        start: '2026-01-01', dates: [25], shift: false,
        overrides: {
          'job@2026-07#a': { amt: 22000, date: '2026-07-25', note: 'первая' },
          'job@2026-07#b': { amt: 30000, date: '2026-07-25', note: 'вторая' }
        }
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const first = rows[0], second = rows[1];
    const k1 = payKey(first), k2 = payKey(second);
    setPayoutPref(occPrefKey(k1), { mode: 'part', shortfallPolicy: 'carryNext', carryTo: { kind: 'occurrence', id: k2 }, surplusPolicy: 'life' });
    setPayoutPref(occPrefKey(k2), { mode: 'part', shortfallPolicy: 'ask', surplusPolicy: 'life' });
    const ctx1 = payoutContext(25, '2026-07', k1);
    const ctx2 = payoutContext(25, '2026-07', k2);
    /* получить первую */
    S.entries.push({ id: 'i1', type: 'i', amt: 22000, cat: 'salary', date: T, iid: first.id, payYm: '2026-07', acc: 'a1' });
    const paid = [11010, 5860];
    const parts = shortfallParts([15000, 8000], paid);
    S.entries.push(
      { id: 't1', type: 't', amt: paid[0], date: T, payYm: '2026-07', from: 'a1', to: 'p', rule: 'r1', payKey: k1, note: 'Подушка · по плану' },
      { id: 't2', type: 't', amt: paid[1], date: T, payYm: '2026-07', from: 'a1', to: 'v', rule: 'r2', payKey: k1, note: 'Отпуск · по плану' }
    );
    S.carry = parts.map((amt, i) => ({
      id: 'c' + i, acc: i ? 'v' : 'p', amt, from: T, fromPayKey: k1, toPayKey: k2, toDate: '2026-07-25', note: S.rules[i].name
    }));
    /* вторая ожидается */
    const secondPending = !S.entries.some(e => e.type === 'i' && e.iid === second.id);
    const firstReceived = S.entries.some(e => e.type === 'i' && e.iid === first.id);
    S.entries.push({ id: 'i2', type: 'i', amt: 30000, cat: 'salary', date: T, iid: second.id, payYm: '2026-07', acc: 'a1' });
    const carryForSecond = carryForPayout(25, '2026-07', T, k2);
    const balAfter = balance();
    /* частичная оплата переноса с второй */
    const left = applyCarryPayment('c0', 1000);
    const snap = JSON.stringify(S);
    S = migrate(JSON.parse(snap));
    const balReload = balance();
    const carryReload = (S.carry || []).map(c => ({ id: c.id, amt: c.amt, to: c.toPayKey })).sort((a, b) => a.id < b.id ? -1 : 1);
    /* отмена первой — только её carryRestore (если были), вторая независима */
    const firstItem = incomeRows('2026-07').find(x => payKey(x) === k1) || first;
    /* смоделируем carryRestore на переводе первой */
    S.entries.push({ id: 'tx', type: 't', amt: 500, date: T, payYm: '2026-07', from: 'a1', to: 'p', payKey: k1, carryRestore: { id: 'crx', acc: 'p', amt: 500, from: T, fromPayKey: k1, toPayKey: k2 } });
    restoreCarriesForIncome(firstItem, '2026-07');
    S.entries = S.entries.filter(e => !(e.type === 'i' && e.iid === first.id));
    const afterCancel = {
      incomes: S.entries.filter(e => e.type === 'i').map(e => e.iid),
      carryIds: (S.carry || []).map(c => c.id).sort(),
      secondIncome: S.entries.some(e => e.type === 'i' && e.iid === second.id),
      txGone: !S.entries.some(e => e.id === 'tx')
    };
    return {
      k1, k2,
      pref1: ctx1.pref.shortfallPolicy, pref2: ctx2.pref.shortfallPolicy,
      carryTo: ctx1.carryTarget && ctx1.carryTarget.key,
      parts, carrySum: parts.reduce((a, x) => a + x, 0),
      secondPending, firstReceived,
      carryForSecond: carryForSecond.map(c => c.id).sort(),
      balAfter, balReload,
      leftAmt: left && left.amt,
      carryReload,
      afterCancel,
      modeFreeAuto: shortfallModeChoice({ shortfallPolicy: 'carryNext' }, null)
    };
  });
  expect(r.k1).not.toBe(r.k2);
  expect(r.pref1).toBe('carryNext');
  expect(r.pref2).toBe('ask');
  expect(r.carryTo).toBe(r.k2);
  expect(r.parts).toEqual([3990, 2140]);
  expect(r.carrySum).toBe(6130);
  expect(r.firstReceived).toBe(true);
  expect(r.secondPending).toBe(true);
  expect(r.carryForSecond).toEqual(['c0', 'c1']);
  expect(r.balAfter).toBe(r.balReload);
  expect(r.leftAmt).toBe(2990);
  expect(r.carryReload.find(c => c.id === 'c0').amt).toBe(2990);
  expect(r.carryReload.find(c => c.id === 'c1').amt).toBe(2140);
  expect(r.afterCancel.secondIncome).toBe(true);
  expect(r.afterCancel.txGone).toBe(true);
  expect(r.afterCancel.carryIds).toContain('crx');
  expect(r.modeFreeAuto).toBe('none');
});
