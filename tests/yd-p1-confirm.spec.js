/**
 * Confirmation commit boundaries and durable current profile.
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
      body: html.replace(marker, 'window.__ydP1c = () => (' + scenario.toString() + ')(' + JSON.stringify(arg) + ');\n' + marker),
    });
  });
  await page.goto('/index.html');
  return page.evaluate(async () => await window.__ydP1c());
}

function emptyLocal() {
  return {
    v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
    accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
    entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
  };
}

function remote500() {
  return {
    v: 1, cur: 'RUB', demo: false, simple: true,
    accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
    entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
    incomes: [], recur: [], rules: [], tomb: {}, gone: {},
  };
}

test('adopt confirm: fail second/last yd-sync write keeps consistent base/mod and no ✓', async ({ page }) => {
  const r = await probe(page, async (failAt) => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    const store = { mod: 'mNew', mainPack: { data: remote, v: 1 }, puts: 0 };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async (path, body) => {
      store.puts++;
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.mainPack = { data: JSON.parse(JSON.stringify(data)), v: 1 };
        store.mod = 'mPut' + store.puts;
      }
      return { ok: true };
    };
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(local)));
    const real = Storage.prototype.setItem;
    let metaWrites = 0;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'yd-sync') {
        metaWrites++;
        if (metaWrites === failAt) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      }
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    const fail = {
      st: YD.st,
      mod: ydGet().mod,
      sent: ydGet().sent,
      baseIds: ((ydBase() || {}).entries || []).map(e => e.id),
      lsIds: (JSON.parse(localStorage.getItem(KEY) || '{}').entries || []).map(e => e.id),
      consistent: !((ydGet().mod === 'mNew') !== (((ydBase() || {}).entries || []).some(e => e.id === 'r500'))),
    };
    Storage.prototype.setItem = real;
    YD.busy = false; YD.again = false;
    await ydSync();
    const after = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      fail,
      afterN: (after.entries || []).filter(e => e.id === 'r500').length,
      afterSt: YD.st,
      puts: store.puts,
    };
  }, 2);
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.consistent).toBe(true);
  expect(r.afterN).toBe(1);
});

test('adopt confirm: fail first yd-sync write after base restores previous pair', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    ydMeta = async () => ({ modified: 'mNew' });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(remote)), v: 1 });
    ydUpload = async () => ({ ok: true });
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(local)));
    const real = Storage.prototype.setItem;
    let baseTouched = false;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'yd-base') baseTouched = true;
      if (k === 'yd-sync' && baseTouched) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    const fail = {
      st: YD.st, mod: ydGet().mod, sent: ydGet().sent,
      baseIds: ((ydBase() || {}).entries || []).map(e => e.id),
      consistent: !((ydGet().mod !== 'mOld') !== (((ydBase() || {}).entries || []).some(e => e.id === 'r500'))),
    };
    Storage.prototype.setItem = real;
    YD.busy = false; YD.again = false;
    await ydSync();
    const after = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { fail, afterN: (after.entries || []).filter(e => e.id === 'r500').length };
  });
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.consistent).toBe(true);
  expect(r.afterN).toBe(1);
});

test('adopt confirm: fail last yd-sync write; reload/retry keeps one remote op', async ({ page }) => {
  const first = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1, unameAsked: 1, planAsked: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    ydMeta = async () => ({ modified: 'mNew' });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(remote)), v: 1 });
    ydUpload = async () => ({ ok: true });
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(local)));
    const real = Storage.prototype.setItem;
    let metaWrites = 0;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'yd-sync') {
        metaWrites++;
        if (metaWrites >= 2) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      }
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    const fail = {
      st: YD.st, mod: ydGet().mod, sent: ydGet().sent,
      baseN: ((ydBase() || {}).entries || []).length,
      consistent: !((ydGet().mod !== 'mOld') !== (((ydBase() || {}).entries || []).some(e => e.id === 'r500'))),
    };
    Storage.prototype.setItem = real;
    localStorage.setItem('p1c-keep', '1');
    return fail;
  });
  expect(first.st).not.toBe('ok');
  expect(first.consistent).toBe(true);

  await page.addInitScript(() => {});
  await page.reload();
  const retry = await probe(page, async () => {
    const remote = {
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    const store = { mod: 'mNew', mainPack: { data: remote, v: 1 }, puts: 0, uploaded: [] };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async (path, body) => {
      store.puts++;
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      store.uploaded.push(((pack.data || pack).entries || []).map(e => e.id));
      return { ok: true };
    };
    if (!ydGet().tok) ydSet({ tok: 't', dev: 'devA' });
    YD.busy = false; YD.again = false;
    await ydSync();
    const ids = (JSON.parse(localStorage.getItem(KEY) || '{}').entries || []).map(e => e.id);
    return { ids, n: ids.filter(id => id === 'r500').length, st: YD.st, puts: store.puts };
  });
  expect(retry.n).toBe(1);
  expect(retry.ids).toEqual(['r500']);
});

test('merged===mine: fail base after mod write does not leave new mod with old base', async ({ page }) => {
  const r = await probe(page, async () => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'r500', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-02', acc: 'a1', upd: 20 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet({
      v: 1, cur: 'RUB', demo: false, simple: true,
      accounts: local.accounts, entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    });
    ydMeta = async () => ({ modified: 'mNew' });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(local)), v: 1 });
    ydUpload = async () => ({ ok: true });
    const real = Storage.prototype.setItem;
    window.__blockBase = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__blockBase && k === 'yd-base') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    YD.busy = false; YD.again = false;
    await ydSync();
    const fail = {
      st: YD.st, mod: ydGet().mod,
      baseN: ((ydBase() || {}).entries || []).length,
      mixed: ydGet().mod === 'mNew' && ((ydBase() || {}).entries || []).length === 0,
    };
    window.__blockBase = false;
    Storage.prototype.setItem = real;
    YD.busy = false; YD.again = false;
    await ydSync();
    const after = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { fail, afterN: (after.entries || []).filter(e => e.id === 'r500').length };
  });
  expect(r.fail.st).not.toBe('ok');
  expect(r.fail.mixed).toBe(false);
  expect(r.afterN).toBe(1);
});

test('durable profile checks current S; chg write fail then reload pushes op once', async ({ page }) => {
  await page.addInitScript(() => {
    const local = {
      v: 1, cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1, unameAsked: 1, planAsked: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    if (!sessionStorage.getItem('p1c-chg')) localStorage.setItem('podkopka-v1', JSON.stringify(local));
  });
  const first = await probe(page, async () => {
    const local = JSON.parse(localStorage.getItem(KEY));
    S = migrate(JSON.parse(JSON.stringify(local)));
    S.demo = false; saveLocal();
    ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(S)));
    S.entries.push({ id: 'loc1', type: 'e', amt: 70, cat: 'cafe', date: '2026-12-04', acc: 'a1', upd: 40 });
    const unsavedDurable = ydDurableProfileSaved();
    saveLocal();
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'yd-sync') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      return real.call(this, k, v);
    };
    ydChanged();
    const afterChg = { dirty: ydDirty(), chg: ydGet().chg, sent: ydGet().sent, lsHas: localStorage.getItem(KEY).indexOf('loc1') >= 0 };
    Storage.prototype.setItem = real;
    sessionStorage.setItem('p1c-chg', '1');
    return { unsavedDurable, afterChg, durableNow: ydDurableProfileSaved() };
  });
  expect(first.unsavedDurable).toBe(false);
  expect(first.afterChg.lsHas).toBe(true);
  expect(first.afterChg.chg).toBe(10);
  expect(first.afterChg.sent).toBe(10);

  await page.reload();
  const retry = await probe(page, async () => {
    const store = {
      mod: 'mOld',
      mainPack: { data: JSON.parse(JSON.stringify(ydBase() || S)), v: 1 },
      puts: 0, uploadedIds: [],
    };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {}; ydDaily = async () => {};
    ydListDevPacks = async () => [];
    ydDownload = async () => JSON.parse(JSON.stringify(store.mainPack));
    ydUpload = async (path, body) => {
      store.puts++;
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      store.uploadedIds = (data.entries || []).map(e => e.id);
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.mainPack = { data: JSON.parse(JSON.stringify(data)), v: 1 };
        store.mod = 'mPut';
      }
      return { ok: true };
    };
    if (!ydGet().tok) ydSet({ tok: 't', mod: 'mOld', sent: 10, chg: 10, dev: 'devA' });
    YD.busy = false; YD.again = false;
    await ydSync();
    const cloudN = ((store.mainPack.data || {}).entries || []).filter(e => e.id === 'loc1').length;
    return {
      dirtyBefore: ydGet().chg === ydGet().sent,
      st: YD.st,
      cloudN,
      locN: ((store.mainPack.data || {}).entries || []).filter(e => e.id === 'loc1').length,
      ids: ((store.mainPack.data || {}).entries || []).map(e => e.id),
      puts: store.puts,
    };
  });
  expect(retry.cloudN).toBe(1);
  expect(retry.ids.filter(id => id === 'loc1')).toEqual(['loc1']);
});
