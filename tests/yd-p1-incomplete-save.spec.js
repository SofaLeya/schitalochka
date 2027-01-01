/**
 * P1: incomplete cloud profile must not zero a valid local save;
 * Disk success only after a durable write of the main profile.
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
      body: html.replace(marker, 'window.__ydP1 = () => (' + scenario.toString() + ')(' + JSON.stringify(arg) + ');\n' + marker),
    });
  });
  await page.goto('/index.html');
  return page.evaluate(async () => await window.__ydP1());
}

function profile(extra) {
  return Object.assign({
    v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
    accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
    entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
    incomes: [], recur: [], rules: [], tomb: {}, gone: {},
  }, extra || {});
}

function mockCloud(store) {
  ydMeta = async () => (store.mainPack || store.main ? { modified: store.mod } : null);
  ydDir = async () => {};
  ydListDevPacks = async () => Object.keys(store.shadows || {}).map(n => ({ name: n, path: 'app:/Копии/' + n }));
  ydDownloadPath = async (p) => {
    const n = String(p).split('/').pop();
    if (store.shadows && store.shadows[n] !== undefined) {
      const v = store.shadows[n];
      if (v && v.__corrupt) return v.raw;
      return { data: JSON.parse(JSON.stringify(v)), v: 1 };
    }
    throw { code: 404 };
  };
  ydDownload = async () => {
    if (store.missing) throw { code: 404 };
    if (store.corruptMain) throw { code: 'bad' };
    if (!store.main && !store.mainPack) throw { code: 404 };
    if (store.mainPack) return JSON.parse(JSON.stringify(store.mainPack));
    return { data: JSON.parse(JSON.stringify(store.main)), v: 1 };
  };
  ydUpload = async (path, body) => {
    store.puts = (store.puts || 0) + 1;
    store.putPaths = (store.putPaths || []).concat([String(path)]);
    const pack = typeof body === 'string' ? JSON.parse(body) : body;
    const data = pack.data || pack;
    if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
      store.main = JSON.parse(JSON.stringify(data));
      store.mainPack = { data: store.main, v: 1 };
      store.mod = 'm' + Date.now();
    }
    if (String(path).indexOf('dev-') >= 0) {
      store.shadows = store.shadows || {};
      store.shadows[String(path).split('/').pop()] = JSON.parse(JSON.stringify(data));
    }
    return { ok: true };
  };
  ydDaily = async () => {};
}

test('P1 incomplete main {entries:[]} does not zero local 900/history', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false;
    saveLocal();
    const store = { mod: 'mIncomplete', main: { entries: [] }, mainPack: { data: { entries: [] }, v: 1 }, shadows: {}, puts: 0, putPaths: [] };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {};
    ydListDevPacks = async () => [];
    ydDownloadPath = async () => { throw { code: 404 }; };
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async (path) => { store.puts++; store.putPaths.push(String(path)); return { ok: true }; };
    ydDaily = async () => {};
    ydSet({ tok: 't', mod: 'mConfirmed', sent: 50, chg: 50, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(S)));
    try { syncIdxReset(); } catch (e) {}
    const ls0 = localStorage.getItem(KEY);
    const bal0 = accBalN(accById('a1'));
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 40));
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      validRestore: validRestoreBackup({ entries: [] }),
      okBackup: okBackup({ entries: [] }),
      bal0, bal: accBalN(accById('a1')),
      n0: 1, n: (S.entries || []).filter(e => !e.demo).length,
      st: YD.st, msg: YD.msg,
      lsSame: localStorage.getItem(KEY) === ls0,
      storedN: (stored.entries || []).length,
      storedStart: stored.accounts && stored.accounts[0] && stored.accounts[0].start,
      puts: store.puts,
      dirty: ydDirty(),
      baseN: ((ydBase() || {}).entries || []).length,
      mod: ydGet().mod,
    };
  });
  expect(r.validRestore).toBe(false);
  expect(r.okBackup).toBe(true);
  expect(r.bal0).toBe(900);
  expect(r.bal).toBe(900);
  expect(r.n).toBe(1);
  expect(r.st).not.toBe('ok');
  expect(r.lsSame).toBe(true);
  expect(r.storedN).toBe(1);
  expect(r.storedStart).toBe(1000);
  expect(r.puts).toBe(0);
  expect(r.baseN).toBe(1);
  expect(r.mod).toBe('mConfirmed');
});

test('P1 save fail: no Disk ✓, keep 1000 on LS, retry gets remote 500 once', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false;
    saveLocal();
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const store = { mod: 'mNew', main: remote, mainPack: { data: remote, v: 1 }, shadows: {}, puts: 0 };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async (path, body) => {
      store.puts++;
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('dev-') >= 0) {
        store.shadows[String(path).split('/').pop()] = JSON.parse(JSON.stringify(data));
      }
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.main = JSON.parse(JSON.stringify(data));
        store.mainPack = { data: store.main, v: 1 };
      }
      return { ok: true };
    };
    ydDaily = async () => {};
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(local)));
    try { syncIdxReset(); } catch (e) {}

    const real = Storage.prototype.setItem;
    window.__p1Block = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__p1Block && k === KEY) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 40));
    const fail = {
      st: YD.st,
      dirty: ydDirty(),
      memN: (S.entries || []).filter(e => !e.demo).length,
      memAmt: ((S.entries || []).find(e => e.id === 'r500') || {}).amt,
      ls: localStorage.getItem(KEY),
      bal: accBalN(accById('a1')),
      mod: ydGet().mod,
      baseIds: ((ydBase() || {}).entries || []).map(e => e.id),
    };
    window.__p1Block = false;
    Storage.prototype.setItem = real;
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 40));
    const after = JSON.parse(localStorage.getItem(KEY) || '{}');
    const ids = (after.entries || []).filter(e => !e.demo).map(e => e.id);
    return {
      fail,
      afterSt: YD.st,
      afterN: ids.length,
      afterIds: ids,
      afterBal: accBalN(accById('a1')),
      afterDirty: ydDirty(),
    };
  });
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.st).toBe('err');
  expect(JSON.parse(r.fail.ls).entries || []).toEqual([]);
  expect(r.fail.mod).toBe('mOld');
  expect(r.fail.baseIds).toEqual([]);
  expect(r.fail.bal).toBe(1000);
  expect(r.afterN).toBe(1);
  expect(r.afterIds).toEqual(['r500']);
  expect(r.afterBal).toBe(500);
});

test('corrupt JSON / bad main / bad shadow: no overwrite, no PUT', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    async function runCase(kind) {
      S = migrate(JSON.parse(JSON.stringify(local)));
      S.demo = false; saveLocal();
      const ls0 = localStorage.getItem(KEY);
      let puts = 0;
      ydSet({ tok: 't', mod: 'mConfirmed', sent: 5, chg: 5, dev: 'devA' });
      ydBaseSet(JSON.parse(JSON.stringify(S)));
      ydDir = async () => {};
      ydDaily = async () => {};
      ydUpload = async () => { puts++; return { ok: true }; };
      if (kind === 'json') {
        ydMeta = async () => ({ modified: 'mBad' });
        ydDownload = async () => { throw { code: 'bad' }; };
        ydListDevPacks = async () => [];
      } else if (kind === 'main') {
        ydMeta = async () => ({ modified: 'mBad' });
        ydDownload = async () => ({ data: { entries: [], foo: 1 }, v: 1 });
        ydListDevPacks = async () => [];
      } else {
        ydMeta = async () => ({ modified: 'mConfirmed' });
        ydDownload = async () => ({ data: JSON.parse(JSON.stringify(S)), v: 1 });
        ydListDevPacks = async () => [{ name: 'dev-peer.json', path: 'app:/Копии/dev-peer.json' }];
        ydDownloadPath = async () => ({ data: { entries: [] }, v: 1 });
      }
      YD.busy = false; YD.again = false;
      await ydSync();
      await new Promise(r => setTimeout(r, 30));
      return {
        st: YD.st, puts, lsSame: localStorage.getItem(KEY) === ls0,
        n: (S.entries || []).length, bal: accBalN(accById('a1')),
      };
    }
    return { json: await runCase('json'), main: await runCase('main'), shadow: await runCase('shadow') };
  });
  expect(r.json.st).not.toBe('ok');
  expect(r.main.st).not.toBe('ok');
  expect(r.shadow.st).not.toBe('ok');
  expect(r.json.puts).toBe(0);
  expect(r.main.puts).toBe(0);
  expect(r.shadow.puts).toBe(0);
  expect(r.json.lsSame && r.main.lsSame && r.shadow.lsSame).toBe(true);
  expect(r.json.n).toBe(1);
  expect(r.main.n).toBe(1);
  expect(r.shadow.n).toBe(1);
  expect(r.json.bal).toBe(900);
  expect(r.main.bal).toBe(900);
  expect(r.shadow.bal).toBe(900);
});

test('legacy full copy, empty configured profile, missing remote file', async ({ page }) => {
  const r = await probe(page, async () => {
    ydDir = async () => {}; ydDaily = async () => {};
    // legacy: v+start, no accounts array
    const legacyRemote = {
      v: 1, start: 2000, demo: false,
      entries: [{ id: 'L1', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-03', acc: 'a1', upd: 3 }],
      incomes: [], recur: [], rules: [],
    };
    S = migrate({
      v: 1, start: 2000, demo: false, simple: true, setup: 1, onb: 1,
      entries: [], incomes: [], recur: [],
    });
    S.demo = false; saveLocal();
    ydSet({ tok: 't', mod: 'mL0', sent: 1, chg: 1, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(S)));
    ydMeta = async () => ({ modified: 'mL1' });
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(legacyRemote)), v: 1 });
    let puts = 0;
    ydUpload = async (path, body) => {
      puts++;
      return { ok: true };
    };
    YD.busy = false; await ydSync();
    const legacy = {
      ok: validRestoreBackup(legacyRemote),
      n: (S.entries || []).length,
      id: (S.entries[0] || {}).id,
      st: YD.st,
    };

    // empty configured
    const emptyCfg = {
      v: 1, demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(emptyCfg)));
    S.demo = false; saveLocal();
    ydSet({ tok: 't', mod: 'mE0', sent: 2, chg: 2, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(S)));
    ydMeta = async () => ({ modified: 'mE1' });
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(emptyCfg)), v: 1 });
    YD.busy = false; await ydSync();
    const empty = {
      ok: validRestoreBackup(emptyCfg),
      n: (S.entries || []).length,
      start: accById('a1') && accById('a1').start,
      st: YD.st,
    };

    // missing remote file on first sync
    S = migrate({
      v: 1, demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [],
    });
    S.demo = false; saveLocal();
    ydSet({ tok: 't', sent: 0, chg: 9, dev: 'devA' });
    try { localStorage.removeItem('yd-base'); } catch (e) {}
    ydMeta = async () => null;
    ydDownload = async () => { throw { code: 404 }; };
    ydListDevPacks = async () => [];
    puts = 0;
    let uploaded = null;
    ydUpload = async (path, body) => {
      puts++;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) uploaded = JSON.parse(body);
      return { ok: true };
    };
    ydMeta = async () => (uploaded ? { modified: 'mFirst' } : null);
    YD.busy = false; await ydSync();
    const missing = {
      n: (S.entries || []).length,
      bal: accBalN(accById('a1')),
      puts,
      uploadedN: uploaded && uploaded.data && (uploaded.data.entries || []).length,
    };
    return { legacy, empty, missing };
  });
  expect(r.legacy.ok).toBe(true);
  expect(r.legacy.n).toBe(1);
  expect(r.legacy.id).toBe('L1');
  expect(r.empty.ok).toBe(true);
  expect(r.empty.n).toBe(0);
  expect(r.empty.start).toBe(1000);
  expect(r.missing.n).toBe(1);
  expect(r.missing.bal).toBe(900);
  expect(r.missing.puts).toBeGreaterThan(0);
});

test('reload after incomplete sync keeps original LS bytes', async ({ page }) => {
  await page.addInitScript(() => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1, unameAsked: 1, planAsked: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    if (!sessionStorage.getItem('p1-keep')) localStorage.setItem('podkopka-v1', JSON.stringify(local));
  });
  const first = await probe(page, async () => {
    const storePack = { data: { entries: [] }, v: 1 };
    ydMeta = async () => ({ modified: 'mIncomplete' });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(storePack));
    let puts = 0; ydUpload = async () => { puts++; return { ok: true }; };
    ydSet({ tok: 't', mod: 'mConfirmed', sent: 4, chg: 4, dev: 'devA' });
    ydBaseSet(JSON.parse(localStorage.getItem(KEY)));
    YD.busy = false; await ydSync();
    return { raw: localStorage.getItem(KEY), puts, st: YD.st, n: (S.entries || []).length };
  });
  expect(first.n).toBe(1);
  expect(first.puts).toBe(0);
  await page.evaluate(() => sessionStorage.setItem('p1-keep', '1'));
  await page.reload();
  const after = await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
    return { n: (o.entries || []).length, start: o.accounts && o.accounts[0] && o.accounts[0].start, raw: localStorage.getItem('podkopka-v1') };
  });
  expect(after.n).toBe(1);
  expect(after.start).toBe(1000);
  expect(after.raw).toBe(first.raw);
});
