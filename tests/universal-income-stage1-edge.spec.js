const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__edgeProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__edgeProbe());
}

test('EDGE-1: two same-day manual payouts — independent receive/undo, +13000, backup keeps links', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-07-20'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 1000 }];
    const k1 = makeOccKey('gig', '2026-07', '2026-07-20');
    const k2 = makeOccKey('gig', '2026-07', '2026-07-20:2');
    S.incomes = [{
      id: 'gig', name: 'Gig', day: 20, amt: 0,
      source: {
        kind: 'freelance', planMode: 'manual', freq: 'irregular', basis: 'payment', amount: 0, net: true, tax: 0,
        start: '2026-07-01', shift: false, acc: 'a1',
        overrides: {
          [k1]: { date: '2026-07-20', amt: 5000, sourceYM: '2026-07', nominal: '2026-07-20', pinned: true },
          [k2]: { date: '2026-07-20', amt: 8000, sourceYM: '2026-07', nominal: '2026-07-20', pinned: true }
        }
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'gig').sort((a, b) => a.amt - b.amt);
    const ids = rows.map(x => x.id);
    const keys = rows.map(payKey);
    const a = rows[0], b = rows[1];
    const bal0 = balance();
    // mark first received
    S.entries.push({ id: 'e1', type: 'i', iid: a.id, payYm: a.sourceYM, date: '2026-07-20', amt: a.amt, acc: 'a1' });
    const afterFirst = {
      bal: balance(),
      aDone: incomeReceived(a, a.sourceYM).length > 0,
      bDone: incomeReceived(b, b.sourceYM).length > 0,
      pending: incomeRows('2026-07').filter(x => sourceRootId(x) === 'gig' && !incomeReceived(x, x.sourceYM).length).map(x => x.amt)
    };
    S.entries.push({ id: 'e2', type: 'i', iid: b.id, payYm: b.sourceYM, date: '2026-07-20', amt: b.amt, acc: 'a1' });
    const afterBoth = { bal: balance(), pending: incomeRows('2026-07').filter(x => sourceRootId(x) === 'gig' && !incomeReceived(x, x.sourceYM).length).length };
    // undo only first
    S.entries = S.entries.filter(x => x.id !== 'e1');
    const afterUndo = {
      bal: balance(),
      aDone: incomeReceived(a, a.sourceYM).length > 0,
      bDone: incomeReceived(b, b.sourceYM).length > 0
    };
    const snap = JSON.parse(JSON.stringify(S));
    S.entries = []; S.incomes = [];
    await applyBackup(snap,{confirmed:true});
    const rows2 = incomeRows('2026-07').filter(x => sourceRootId(x) === 'gig').sort((a2, b2) => a2.amt - b2.amt);
    return {
      n: rows.length, ids, keys, idsUnique: new Set(ids).size === ids.length, keysUnique: new Set(keys).size === keys.length,
      bal0, afterFirst, afterBoth, afterUndo,
      restoredKeys: rows2.map(payKey).sort(),
      restoredIids: (S.entries || []).map(e => e.iid).sort(),
      restoredBal: balance()
    };
  });
  expect(r.n).toBe(2);
  expect(r.idsUnique).toBe(true);
  expect(r.keysUnique).toBe(true);
  expect(r.afterFirst.aDone).toBe(true);
  expect(r.afterFirst.bDone).toBe(false);
  expect(r.afterFirst.pending).toEqual([8000]);
  expect(r.afterFirst.bal - r.bal0).toBe(5000);
  expect(r.afterBoth.bal - r.bal0).toBe(13000);
  expect(r.afterBoth.pending).toBe(0);
  expect(r.afterUndo.aDone).toBe(false);
  expect(r.afterUndo.bDone).toBe(true);
  expect(r.afterUndo.bal - r.bal0).toBe(8000);
  expect(r.restoredBal - 1000).toBe(8000);
  expect(r.restoredKeys).toEqual([...r.keys].sort());
  expect(r.restoredIids).toHaveLength(1);
  expect(r.ids).toContain(r.restoredIids[0]);
});

test('EDGE-2: override move Nov→Feb across >1 month keeps single row and occKey', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-02-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 10000,
      source: { kind: 'other', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 10000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false }
    }];
    const nov = incomeRows('2026-11').find(x => sourceRootId(x) === 'job');
    const key = payKey(nov);
    S.incomes[0].source.overrides = { [key]: { date: '2027-02-10', amt: 10000 } };
    const counts = {
      nov: incomeRows('2026-11').filter(x => payKey(x) === key).length,
      dec: incomeRows('2026-12').filter(x => payKey(x) === key).length,
      jan: incomeRows('2027-01').filter(x => payKey(x) === key).length,
      feb: incomeRows('2027-02').filter(x => payKey(x) === key).length
    };
    const feb = incomeRows('2027-02').find(x => payKey(x) === key);
    const allFebJob = incomeRows('2027-02').filter(x => sourceRootId(x) === 'job');
    return {
      key, counts,
      febSched: feb && feb.scheduled,
      febYm: feb && feb.sourceYM,
      febKey: feb && payKey(feb),
      febDup: allFebJob.filter(x => payKey(x) === key).length,
      nativeFebAlso: allFebJob.filter(x => x.scheduled === '2027-02-25' || (+x.day === 25 && x.sourceYM === '2027-02')).length
    };
  });
  expect(r.counts).toEqual({ nov: 0, dec: 0, jan: 0, feb: 1 });
  expect(r.febSched).toBe('2027-02-10');
  expect(r.febYm).toBe('2026-11');
  expect(r.febKey).toBe(r.key);
  expect(r.febDup).toBe(1);
  // native February payday still exists separately
  expect(r.nativeFebAlso).toBe(1);
});

test('EDGE-3: UI override added in auto mode appears in incomeRows', async ({ page }) => {
  await probe(page, () => {
    T = '2026-07-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 }];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 10000,
      source: { kind: 'other', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 10000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false, overrides: {} }
    }];
    sh = { id: 'job', k: 'i', d: S.incomes[0] };
    incomeSourceSheet();
  });
  await expect(page.locator('#is_planMode')).toHaveValue('auto');
  await page.locator('[data-a=incomeSection][data-v=dates]').click();
  await expect(page.locator('#is_ov_date')).toBeVisible();
  await page.fill('#is_ov_date', '2026-07-18');
  await page.fill('#is_ov_amt', '3210');
  await page.click('[data-a=ovAdd]');
  await page.click('#fm button[type=submit]');
  const r = await page.evaluate(() => {
    const S = JSON.parse(localStorage.getItem('podkopka-v1'));
    return S.incomes.find(x => x.id === 'job').source;
  });
  // reload app state via probe continuation
  const live = await probe(page, () => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    S = migrate(raw); T = '2026-07-15'; S.rucal = {};
    const ovs = (S.incomes.find(x => x.id === 'job').source.overrides) || {};
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const extra = rows.find(x => x.scheduled === '2026-07-18' && +x.amt === 3210);
    const native = rows.find(x => +x.day === 25 || x.scheduled === '2026-07-25');
    return {
      ovCount: Object.keys(ovs).length,
      rowCount: rows.length,
      hasExtra: !!extra,
      extraKey: extra && payKey(extra),
      hasNative: !!native,
      orphanIgnored: Object.keys(ovs).some(k => !rows.some(row => payKey(row) === k || row.id === k))
    };
  });
  expect(r.planMode).toBe('auto');
  expect(Object.keys(r.overrides || {}).length).toBeGreaterThanOrEqual(1);
  expect(live.hasExtra).toBe(true);
  expect(live.hasNative).toBe(true);
  expect(live.orphanIgnored).toBe(false);
});
