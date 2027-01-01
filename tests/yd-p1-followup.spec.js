/**
 * Follow-up to P1 Disk sync: two-tab rollback, strict cloud core, durable meta/base.
 * Synthetic data + in-memory Disk mock only.
 */
const { test, expect } = require('@playwright/test');

async function probe(page, scenario, arg) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__ydP1b = () => (' + scenario.toString() + ')(' + JSON.stringify(arg) + ');\n' + marker),
    });
  });
  await page.goto('/index.html');
  return page.evaluate(async () => await window.__ydP1b());
}

function ledger(extra) {
  return Object.assign({
    v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
    accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
    entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
    incomes: [], recur: [], rules: [], tomb: {}, gone: {},
  }, extra || {});
}

test('two tabs: failed sync save does not overwrite the other tab write', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:8771' });
  const a = await context.newPage();
  const b = await context.newPage();
  await a.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await b.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  const scenario = async () => {
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [
        { id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 },
        { id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 },
      ],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    ydMeta = async () => ({ modified: 'mNew' });
    ydDir = async () => {};
    ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(remote)), v: 1 });
    ydUpload = async () => ({ ok: true });
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(localStorage.getItem(KEY)));
    // Синк уже начался со старым lastRaw: чужая запись из другой вкладки ещё не в памяти.
    lastRaw = window.__p1OldRaw;
    S = migrate(JSON.parse(window.__p1OldRaw));
    S.demo = false;
    YD.busy = false; YD.again = false;
    await ydSync();
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      st: YD.st,
      ids: (stored.entries || []).map(e => e.id).sort(),
      memIds: (S.entries || []).map(e => e.id).sort(),
      hasB: (stored.entries || []).some(e => e.id === 'bTab'),
      mod: ydGet().mod,
      baseIds: ((ydBase() || {}).entries || []).map(e => e.id).sort(),
    };
  };
  await a.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__ydP1b = () => (' + scenario.toString() + ')();\n' + marker),
    });
  });
  const local = ledger();
  await a.addInitScript((raw) => {
    if (!localStorage.getItem('podkopka-v1')) localStorage.setItem('podkopka-v1', raw);
  }, JSON.stringify(local));
  await b.addInitScript((raw) => {
    if (!localStorage.getItem('podkopka-v1')) localStorage.setItem('podkopka-v1', raw);
  }, JSON.stringify(local));
  await a.goto('/index.html');
  await b.goto('/index.html');
  await a.evaluate(() => { window.__p1OldRaw = localStorage.getItem('podkopka-v1'); });
  await b.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.entries.push({ id: 'bTab', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-03', acc: 'a1', upd: 30 });
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  const r = await a.evaluate(async () => await window.__ydP1b());
  await context.close();
  expect(r.hasB).toBe(true);
  expect(r.ids).toContain('bTab');
  expect(r.st).not.toBe('ok');
  expect(r.mod).toBe('mOld');
});

test('strict cloud core rejects damaged remote; legacy missing lists still ok', async ({ page }) => {
  const r = await probe(page, () => {
    const good = {
      v: 1, cur: 'RUB', demo: false,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [],
    };
    const legacyMissing = {
      v: 1, start: 2000, demo: false,
      entries: [{ id: 'L1', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-03', acc: 'a1' }],
    };
    const cases = {
      good: ydCloudProfileOk(good),
      legacyMissing: ydCloudProfileOk(legacyMissing),
      emptySeed: ydCloudProfileOk({ entries: [], accounts: [] }),
      negAmt: ydCloudProfileOk(Object.assign({}, good, { entries: [{ id: 'e100', type: 'e', amt: -5, cat: 'cafe', date: '2026-12-01', acc: 'a1' }] })),
      badDate: ydCloudProfileOk(Object.assign({}, good, { entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-02-31', acc: 'a1' }] })),
      dupId: ydCloudProfileOk(Object.assign({}, good, { entries: [
        { id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1' },
        { id: 'e100', type: 'e', amt: 20, cat: 'cafe', date: '2026-12-02', acc: 'a1' },
      ] })),
      badFund: ydCloudProfileOk(Object.assign({}, good, { entries: [{
        id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1',
        funding: [{ acc: 'a1', amt: 60 }, { acc: 'pot', amt: 30 }],
      }] })),
      badRecur: ydCloudProfileOk(Object.assign({}, good, { recur: [{ id: 'bill', amt: -1 }] })),
      v99: ydCloudProfileOk(Object.assign({}, good, { v: 99 })),
    };
    return cases;
  });
  expect(r.good).toBe(true);
  expect(r.legacyMissing).toBe(true);
  expect(r.emptySeed).toBe(false);
  expect(r.negAmt).toBe(false);
  expect(r.badDate).toBe(false);
  expect(r.dupId).toBe(false);
  expect(r.badFund).toBe(false);
  expect(r.badRecur).toBe(false);
  expect(r.v99).toBe(false);
});

test('yd-base write fail: no Disk ✓, keep old mod/base, retry and reload keep one op', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const store = { mod: 'mNew', mainPack: { data: remote, v: 1 }, puts: 0 };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async () => { store.puts++; return { ok: true }; };
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(local)));
    const real = Storage.prototype.setItem;
    window.__blockBase = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__blockBase && k === 'yd-base') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(res => setTimeout(res, 350));
    const fail = {
      st: YD.st,
      mod: ydGet().mod,
      sent: ydGet().sent,
      baseIds: ((ydBase() || {}).entries || []).map(e => e.id),
      lsIds: (JSON.parse(localStorage.getItem(KEY) || '{}').entries || []).map(e => e.id),
      puts: store.puts,
    };
    window.__blockBase = false;
    Storage.prototype.setItem = real;
    YD.busy = false; YD.again = false;
    await ydSync();
    const after = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      fail,
      afterSt: YD.st,
      afterIds: (after.entries || []).map(e => e.id),
      afterN: (after.entries || []).filter(e => e.id === 'r500').length,
    };
  });
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.mod).toBe('mOld');
  expect(r.fail.sent).toBe(10);
  expect(r.fail.baseIds).toEqual([]);
  expect(r.fail.puts).toBeLessThan(3);
  expect(r.afterN).toBe(1);
  expect(r.afterIds).toEqual(['r500']);

  await page.addInitScript(() => {});
  const raw = await page.evaluate(k => localStorage.getItem(k), 'podkopka-v1');
  await page.reload();
  const re = await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
    return { n: (o.entries || []).filter(e => e.id === 'r500').length, ids: (o.entries || []).map(e => e.id) };
  });
  expect(re.n).toBe(1);
  expect(raw).toBeTruthy();
});

test('metadata write fail and same/no-change: no ok, no confirmed advance, bounded PUT', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(S)));
    let puts = 0;
    ydMeta = async () => ({ modified: 'mNew' });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(S)), v: 1 });
    ydUpload = async () => { puts++; return { ok: true }; };
    const real = Storage.prototype.setItem;
    window.__blockMeta = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__blockMeta && k === 'yd-sync') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(res => setTimeout(res, 350));
    const fail = { st: YD.st, mod: ydGet().mod, sent: ydGet().sent, puts, ls: localStorage.getItem(KEY) };
    window.__blockMeta = false;
    Storage.prototype.setItem = real;
    return { fail, lsSame: fail.ls === JSON.stringify(S) || !!fail.ls };
  });
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.mod).toBe('mOld');
  expect(r.fail.puts).toBe(0);
});
