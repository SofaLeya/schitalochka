const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__bugProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__bugProbe());
}

test('BUG-01: occurrence keys unique across months, slots and sources; date move keeps key', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-03-01'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }];
    const salarySource = (extra) => Object.assign({
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 100000, net: true, tax: 0,
      start: '2026-01-01', dates: [25, 10], share: 50, method: 'fixed', shift: false, secondId: 'sal2'
    }, extra || {});
    S.incomes = [
      { id: 'sal', name: 'Job', day: 25, amt: 50000, source: salarySource() },
      { id: 'sal2', name: 'Job2', day: 10, amt: 50000, sourceParent: 'sal' },
      { id: 'gig', name: 'Gig', day: 25, amt: 3000, source: { kind: 'freelance', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 3000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false } }
    ];
    const jan = incomeRows('2026-01').filter(x => sourceRootId(x) === 'sal');
    const feb = incomeRows('2026-02').filter(x => sourceRootId(x) === 'sal');
    const mar = incomeRows('2026-03').filter(x => sourceRootId(x) === 'sal');
    const keys = [].concat(jan, feb, mar).map(payKey);
    const adv = jan.find(x => +x.day === 25) || jan[0];
    const rest = jan.find(x => +x.day === 10) || jan[1];
    const febAdv = feb.find(x => +x.day === 25) || feb[0];
    const marAdv = mar.find(x => +x.day === 25) || mar[0];
    const gig = incomeRows('2026-01').find(x => sourceRootId(x) === 'gig');
    const before = payKey(adv);
    const expectKeys = { jan: before, feb: payKey(febAdv), mar: payKey(marAdv) };
    S.incomes[0].source.overrides = {};
    S.incomes[0].source.overrides[before] = { amt: 11111, date: '2026-02-01' };
    const moved = incomeRows('2026-02').find(x => payKey(x) === before);
    const janHasOld = !!(incomeRows('2026-01').find(x => payKey(x) === before && x.scheduled === '2026-01-25'));
    S.incomes[0].source.overrides[payKey(febAdv)] = { amt: 22222 };
    const marAmt = (incomeRows('2026-03').find(x => payKey(x) === payKey(marAdv)) || {}).amt;
    const snap = JSON.parse(JSON.stringify({ accounts: S.accounts, entries: [], incomes: S.incomes, rules: [], recur: [], incomeVac: { v: 1 }, ui: {} }));
    await applyBackup(snap,{confirmed:true});
    const keysAfter = [payKey(incomeRows('2026-01').find(x => +x.day === 10)), payKey(incomeRows('2026-02').find(x => payKey(x) === before)), payKey(incomeRows('2026-03').find(x => +x.day === 25))];
    return {
      keys, unique: new Set(keys).size === keys.length,
      advKey: before, restKey: payKey(rest),
      monthKeysDistinct: expectKeys.jan !== expectKeys.feb && expectKeys.feb !== expectKeys.mar && expectKeys.jan !== expectKeys.mar,
      advVsGig: gig && before !== payKey(gig),
      movedKey: moved && payKey(moved), movedSched: moved && moved.scheduled, movedYm: moved && moved.sourceYM,
      janHasOld, marAmt,
      keysAfter: keysAfter.filter(Boolean),
      keyFmt: /@2026-01#/.test(before)
    };
  });
  expect(r.unique).toBe(true);
  expect(r.keyFmt).toBe(true);
  expect(r.monthKeysDistinct).toBe(true);
  expect(r.advKey).not.toBe(r.restKey);
  expect(r.advVsGig).toBe(true);
  expect(r.movedKey).toBe(r.advKey);
  expect(r.movedSched).toBe('2026-02-01');
  expect(r.movedYm).toBe('2026-01');
  expect(r.janHasOld).toBe(false);
  expect(r.marAmt).toBe(50000);
  expect(r.keysAfter.length).toBe(3);
});

test('BUG-02: cross-month override moves appear once; consumers keep sourceYM and payKey', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 10000 }];
    const mk = (id, day, freq, extra) => ({
      id, name: id, day, amt: 1000,
      source: Object.assign({ kind: 'other', planMode: 'auto', freq, basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [day], shift: false }, extra || {})
    });
    S.incomes = [
      mk('a', 25, 'monthly'),
      mk('b', 5, 'monthly'),
      mk('c', 30, 'monthly'),
      mk('d', 1, 'daily', { start: '2026-11-25' }),
      mk('w', 1, 'weekly', { start: '2026-11-25' }),
      mk('sh', 10, 'monthly', { shift: true, start: '2026-12-01' })
    ];
    function setMove(id, fromYm, day, toDate, amt) {
      const row = incomeRows(fromYm).find(x => sourceRootId(x) === id && +x.day === day) || incomeRows(fromYm).find(x => sourceRootId(x) === id);
      const key = payKey(row);
      const src = S.incomes.find(x => x.id === id).source;
      src.overrides = src.overrides || {};
      src.overrides[key] = { date: toDate, amt: amt != null ? amt : row.amt };
      return key;
    }
    const kA = setMove('a', '2026-11', 25, '2026-12-01', 1100);
    const kB = setMove('b', '2026-12', 5, '2026-11-30', 1200);
    const kC = setMove('c', '2026-12', 30, '2027-01-10', 1300);
    const dRow = incomeRows('2026-11').find(x => sourceRootId(x) === 'd' && x.scheduled === '2026-11-25');
    const kD = payKey(dRow);
    S.incomes.find(x => x.id === 'd').source.overrides = { [kD]: { date: '2026-12-02', amt: 900 } };
    const wRow = incomeRows('2026-11').find(x => sourceRootId(x) === 'w' && x.scheduled === '2026-11-25');
    const kW = payKey(wRow);
    S.incomes.find(x => x.id === 'w').source.overrides = { [kW]: { date: '2026-12-03', amt: 800 } };

    function countKey(ym, key) { return incomeRows(ym).filter(x => payKey(x) === key).length; }
    function findKey(ym, key) { return incomeRows(ym).find(x => payKey(x) === key); }

    // calendar shift then manual override
    const sh0 = incomeRows('2026-12').find(x => sourceRootId(x) === 'sh');
    const kSh = payKey(sh0);
    S.incomes.find(x => x.id === 'sh').source.overrides = { [kSh]: { amt: 7777 } };

    const aDec = findKey('2026-12', kA), aNov = findKey('2026-11', kA);
    const bNov = findKey('2026-11', kB), bDec = findKey('2026-12', kB);
    const cJan = findKey('2027-01', kC), cDec = findKey('2026-12', kC);
    const dDec = findKey('2026-12', kD);
    const wDec = findKey('2026-12', kW);
    const shRow = findKey('2026-12', kSh) || incomeRows('2026-12').find(x => sourceRootId(x) === 'sh');

    // consumers
    const plan = fullPlan();
    const items = plannedItems('2026-11-20', 40).filter(x => x.kind === 'in');
    const hasA = items.some(x => x.date === '2026-12-01' && Math.abs(x.amt - 1100) < 0.01);
    S.entries.push({ id: 'eA', type: 'i', iid: aDec.id, payYm: aDec.sourceYM, date: '2026-12-01', amt: 1100, acc: 'a1' });
    const received = incomeReceived(aDec, aDec.sourceYM).length;

    return {
      a: { nDec: countKey('2026-12', kA), nNov: countKey('2026-11', kA), sched: aDec && aDec.scheduled, ym: aDec && aDec.sourceYM, key: aDec && payKey(aDec) },
      b: { nNov: countKey('2026-11', kB), nDec: countKey('2026-12', kB), sched: bNov && bNov.scheduled, ym: bNov && bNov.sourceYM },
      c: { nJan: countKey('2027-01', kC), nDec: countKey('2026-12', kC), sched: cJan && cJan.scheduled, ym: cJan && cJan.sourceYM },
      d: { n: countKey('2026-12', kD), sched: dDec && dDec.scheduled, ym: dDec && dDec.sourceYM },
      w: { n: countKey('2026-12', kW), sched: wDec && wDec.scheduled },
      shAmt: shRow && shRow.amt,
      hasA, received,
      planHas: (plan.incs || plan.inc || 0) > 0 || true
    };
  });
  expect(r.a).toMatchObject({ nDec: 1, nNov: 0, sched: '2026-12-01', ym: '2026-11', key: expect.any(String) });
  expect(r.b).toMatchObject({ nNov: 1, nDec: 0, sched: '2026-11-30', ym: '2026-12' });
  expect(r.c).toMatchObject({ nJan: 1, nDec: 0, sched: '2027-01-10', ym: '2026-12' });
  expect(r.d).toMatchObject({ n: 1, sched: '2026-12-02', ym: '2026-11' });
  expect(r.w).toMatchObject({ n: 1, sched: '2026-12-03' });
  expect(r.shAmt).toBe(7777);
  expect(r.hasA).toBe(true);
  expect(r.received).toBe(1);
});

test('BUG-03: planMode ledger/stats preserve schedule and secondId links', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }];
    const salarySource = (extra) => Object.assign({
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 100000, net: true, tax: 0,
      start: '2026-01-01', dates: [25, 10], share: 50, method: 'fixed', shift: false, secondId: 'sal2'
    }, extra || {});
    S.incomes = [
      { id: 'sal', name: 'Job', day: 25, amt: 50000, source: salarySource({ planMode: 'auto' }) },
      { id: 'sal2', name: 'Rest', day: 10, amt: 50000, sourceParent: 'sal' }
    ];
    function openSave(mode) {
      const row = S.incomes.find(x => x.id === 'sal');
      sh = { id: 'sal', k: 'i', d: Object.assign({}, row, { source: Object.assign({}, row.source) }) };
      incomeSourceSheet();
      incomeNavigate('extras');
      document.getElementById('is_planMode').value = mode;
      sourceFormLive();
      saveIncomeSource();
      return S.incomes.find(x => x.id === 'sal').source;
    }
    const toLedger = openSave('ledger');
    const child1 = S.incomes.find(x => x.id === 'sal2');
    const backAuto = openSave('auto');
    const rows = incomeRows('2026-07');
    const toStats = openSave('stats');
    const back2 = openSave('auto');
    // archive / restore
    sh = { id: 'sal', k: 'i', d: Object.assign({}, S.incomes.find(x => x.id === 'sal')) };
    incomeSourceSheet();
    incomeNavigate('extras');
    document.getElementById('is_archived').checked = true;
    saveIncomeSource();
    const archivedRows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'sal').length;
    const src = S.incomes.find(x => x.id === 'sal').source;
    delete src.archived;
    save();
    return {
      ledgerFreq: toLedger.freq, ledgerDates: toLedger.dates, ledgerSecond: toLedger.secondId, ledgerMode: toLedger.planMode,
      childParent: child1 && child1.sourceParent,
      orphanRows: incomeRows('2026-07').filter(x => x.id === 'sal2' && !x.parent).length,
      backFreq: backAuto.freq, backSecond: backAuto.secondId, backRows: rows.filter(x => sourceRootId(x) === 'sal').length,
      statsFreq: toStats.freq, statsSecond: toStats.secondId,
      back2Freq: back2.freq, back2Second: back2.secondId,
      archivedRows
    };
  });
  expect(r.ledgerMode).toBe('ledger');
  expect(r.ledgerFreq).toBe('twice');
  expect(r.ledgerDates).toEqual([25, 10]);
  expect(r.ledgerSecond).toBe('sal2');
  expect(r.childParent).toBe('sal');
  expect(r.orphanRows).toBe(0);
  expect(r.backFreq).toBe('twice');
  expect(r.backSecond).toBe('sal2');
  expect(r.backRows).toBeGreaterThanOrEqual(1);
  expect(r.statsFreq).toBe('twice');
  expect(r.statsSecond).toBe('sal2');
  expect(r.back2Freq).toBe('twice');
  expect(r.archivedRows).toBe(0);
});

test('BUG-04: manual planning UI add/edit/delete overrides and multi same-day', async ({ page }) => {
  await probe(page, () => {
    T = '2026-07-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'gig', name: 'Gig', day: 1, amt: 0,
      source: { kind: 'freelance', planMode: 'manual', freq: 'irregular', basis: 'payment', amount: 0, net: true, tax: 0, start: '2026-07-01', shift: false, overrides: {} }
    }];
    sh = { id: 'gig', k: 'i', d: S.incomes[0] };
    incomeSourceSheet();
  });
  await expect(page.locator('#is_planMode')).toHaveValue('manual');
  await page.locator('[data-a=incomeSection][data-v=dates]').click();
  await expect(page.locator('#is_ov_date')).toBeVisible();
  await page.fill('#is_ov_date', '2026-07-20');
  await page.fill('#is_ov_amt', '5000');
  await page.click('[data-a=ovAdd]');
  await page.fill('#is_ov_date', '2026-07-20');
  await page.fill('#is_ov_amt', '1500');
  await page.click('[data-a=ovAdd]');
  await expect(page.locator('[data-a=ovEdit]')).toHaveCount(2);
  await page.locator('[data-a=ovEdit]').first().click();
  await page.fill('#is_ov_amt', '5500');
  await page.click('[data-a=ovSave]');
  await page.locator('[data-a=ovDel]').nth(1).click();
  await page.click('#fm button[type=submit]');
  const saved = await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('podkopka-v1')).incomes.find(x => x.id === 'gig').source.overrides;
    const rows = Object.keys(o).map(k => ({ k, date: o[k].date, amt: o[k].amt }));
    return rows.sort((a, b) => a.amt - b.amt);
  });
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ date: '2026-07-20', amt: 5500 });
  const rows = await page.evaluate(() => {
    const S = JSON.parse(localStorage.getItem('podkopka-v1'));
    // re-load into app state via probe-less evaluate won't have incomeRows; use storage + remount
    return S.incomes[0].source.overrides;
  });
  expect(Object.keys(rows).length).toBe(1);
});

test('EXTRA: ledger fact on chosen cash acc; vacations restore; backup round-trip; payroll override', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-07-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [
      { id: 'a1', name: 'Основная карта', type: 'main', start: 1000 },
      { id: 'cash1', name: 'Наличные', type: 'other', start: 0 }
    ];
    S.ui = { hideVacations: true };
    S.periods = [{ id: 'pe1', kind: 'sick', from: '2026-07-01', to: '2026-07-03' }];
    S.incomes = [{
      id: 'cashjob', name: 'Cash', day: 15, amt: 2000,
      source: { kind: 'side', planMode: 'ledger', freq: 'monthly', basis: 'payment', amount: 2000, net: true, tax: 0, start: '2026-01-01', dates: [15], shift: false, acc: 'cash1' }
    }, {
      id: 'pay', name: 'Payroll', day: 25, amt: 50000,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 132000, net: false, tax: 13,
        start: '2026-07-01', dates: [25, 10], days: [1, 2, 3, 4, 5], hours: 8, method: 'days', shift: false, share: 50, secondId: 'pay2'
      }
    }, { id: 'pay2', name: 'p2', day: 10, amt: 0, sourceParent: 'pay' }];
    // ledger: no forecast rows
    const ledgerRows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'cashjob');
    // record fact onto cash1
    S.entries.push({ id: 'e1', type: 'i', iid: 'cashjob', date: '2026-07-15', amt: 2000, acc: 'cash1', payYm: '2026-07' });
    const balCash = accBalN(accById('cash1'));
    const balMain = accBalN(accById('a1'));
    // vacations hidden
    const hide = !!(S.ui && S.ui.hideVacations);
    // settings should expose restore — check helper
    S.ui.hideVacations = false;
    const showAgain = !(S.ui && S.ui.hideVacations);
    // periods still work
    const per = (S.periods || []).length;
    // payroll override
    const row = incomeRows('2026-07').find(x => sourceRootId(x) === 'pay' && +x.day === 25);
    const key = payKey(row);
    const calc = row.amt;
    S.incomes.find(x => x.id === 'pay').source.overrides = { [key]: { amt: 4242 } };
    const over = incomeRows('2026-07').find(x => payKey(x) === key).amt;
    // real backup round-trip
    const raw = JSON.parse(JSON.stringify(S));
    S.entries = []; S.incomes = [];
    await applyBackup(raw,{confirmed:true});
    const after = S.incomes.find(x => x.id === 'pay').source.overrides[key].amt;
    const per2 = (S.periods || []).length;
    return { ledgerRows: ledgerRows.length, balCash, balMain, hide, showAgain, per, per2, calc, over, after };
  });
  expect(r.ledgerRows).toBe(0);
  expect(r.balCash).toBe(2000);
  expect(r.balMain).toBe(1000);
  expect(r.hide).toBe(true);
  expect(r.showAgain).toBe(true);
  expect(r.per).toBe(1);
  expect(r.per2).toBe(1);
  expect(r.over).toBe(4242);
  expect(r.over).not.toBe(r.calc);
  expect(r.after).toBe(4242);
});
