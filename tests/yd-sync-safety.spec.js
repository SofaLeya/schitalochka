/**
 * Regression: Yandex Disk sync safety (no silent loss), tombstones, backup confirm.
 * Synthetic data + in-memory / stubbed cloud only. Does not call real Yandex Disk.
 */
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

async function probe(page, scenario, arg) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__ydSafe = () => (' + scenario.toString() + ')(' + JSON.stringify(arg) + ');\n' + marker),
    });
  });
  await page.goto('/index.html');
  return page.evaluate(async () => await window.__ydSafe());
}

function base() {
  return {
    cur: 'RUB', demo: false, simple: true,
    accounts: [{ id: 'a1', type: 'main', start: 10000, name: 'Карта' }],
    entries: [], incomes: [], recur: [], rules: [], tomb: {},
    pet: { kind: 'fluff', visualStyle: 'glossy', name: 'Тест' },
  };
}

test('P0: concurrent A111+B222 — device shadows + merge keep both; loser does not drop id', async ({ page }) => {
  const r = await probe(page, () => {
    const shared = {
      cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 10000 }],
      entries: [], incomes: [], recur: [], rules: [], tomb: {},
    };
    const a = JSON.parse(JSON.stringify(shared));
    a.entries = [{ id: 'ea', type: 'e', amt: 111, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 100 }];
    const b = JSON.parse(JSON.stringify(shared));
    b.entries = [{ id: 'eb', type: 'e', amt: 222, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 100 }];

    // Old buggy path: base=A after LWW of B
    const oldLoser = merge3(a, a, b);
    // Cloud union of device shadows (main=B LWW + shadow A + shadow B), null-base fold
    const union = merge3State(null, merge3State(null, b, a), b);
    const afterA = merge3State(shared, a, union);
    const afterB = merge3State(shared, b, union);
    const afterC = union;

    function ids(s) {
      return (s.entries || []).map(e => ({ id: e.id, amt: e.amt })).sort((x, y) => (x.id < y.id ? -1 : 1));
    }
    return {
      oldLoser: ids(oldLoser),
      afterA: ids(afterA),
      afterB: ids(afterB),
      afterC: ids(afterC),
      coveredA: ydLocalCoveredByCloud(a, union),
      coveredB: ydLocalCoveredByCloud(b, union),
    };
  });
  expect(r.oldLoser).toEqual([{ id: 'eb', amt: 222 }]); // documented prior defect
  expect(r.afterA).toEqual([{ id: 'ea', amt: 111 }, { id: 'eb', amt: 222 }]);
  expect(r.afterB).toEqual([{ id: 'ea', amt: 111 }, { id: 'eb', amt: 222 }]);
  expect(r.afterC).toEqual([{ id: 'ea', amt: 111 }, { id: 'eb', amt: 222 }]);
  expect(r.coveredA && r.coveredB).toBe(true);
});

test('P0 mock race: two uploads then union from shadows recovers both before success', async ({ page }) => {
  const r = await probe(page, () => {
    const store = { main: null, mods: {}, shadows: {} };
    const shared = {
      accounts: [{ id: 'a1', type: 'main', start: 10000 }],
      entries: [], tomb: {},
    };
    const stateA = JSON.parse(JSON.stringify(shared));
    stateA.entries = [{ id: 'ea', type: 'e', amt: 111, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }];
    const stateB = JSON.parse(JSON.stringify(shared));
    stateB.entries = [{ id: 'eb', type: 'e', amt: 222, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }];

    // Concurrent LWW on main
    store.main = stateA; store.shadows.devA = stateA;
    store.main = stateB; store.shadows.devB = stateB;

    const union = merge3State(null, merge3State(null, store.main, store.shadows.devA), store.shadows.devB);
    return {
      mainOnly: (store.main.entries || []).map(e => e.id),
      union: (union.entries || []).map(e => e.id).sort(),
      coversA: ydLocalCoveredByCloud(stateA, union),
      coversB: ydLocalCoveredByCloud(stateB, union),
    };
  });
  expect(r.mainOnly).toEqual(['eb']);
  expect(r.union).toEqual(['ea', 'eb']);
  expect(r.coversA && r.coversB).toBe(true);
});

test('P1: tombstone blocks resurrection; newer edit beats older tomb', async ({ page }) => {
  const r = await probe(page, () => {
    const base = {
      accounts: [{ id: 'a1', type: 'main', start: 10000 }],
      entries: [{ id: 'e1', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      tomb: {},
    };
    const deleted = {
      accounts: base.accounts,
      entries: [],
      tomb: { e1: 50 },
    };
    const editedOld = {
      accounts: base.accounts,
      entries: [{ id: 'e1', type: 'e', amt: 250, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 40, note: 'old edit' }],
      tomb: {},
    };
    const editedNew = {
      accounts: base.accounts,
      entries: [{ id: 'e1', type: 'e', amt: 250, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 80, note: 'new edit' }],
      tomb: {},
    };
    const delWins = merge3State(base, deleted, editedOld);
    const editWins = merge3State(base, deleted, editedNew);
    const bothDel = merge3State(base, deleted, { accounts: base.accounts, entries: [], tomb: { e1: 60 } });
    return {
      delWinsIds: (delWins.entries || []).map(e => e.id),
      delWinsTomb: delWins.tomb && delWins.tomb.e1,
      editWins: (editWins.entries || []).map(e => ({ id: e.id, amt: e.amt, note: e.note })),
      bothDel: (bothDel.entries || []).length,
    };
  });
  expect(r.delWinsIds).toEqual([]);
  expect(r.delWinsTomb).toBeGreaterThanOrEqual(50);
  expect(r.editWins).toEqual([{ id: 'e1', amt: 250, note: 'new edit' }]);
  expect(r.bothDel).toBe(0);
});

test('P0/P1 restore+peer: missing mid is not tomb; peer mid survives via union', async ({ page }) => {
  const r = await probe(page, () => {
    const cloudBefore = {
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [
        { id: 'old', type: 'e', amt: 100, cat: 'cafe', date: '2026-11-01', acc: 'a1', upd: 1 },
        { id: 'mid', type: 'e', amt: 250, cat: 'cafe', date: '2026-11-15', acc: 'a1', upd: 1 },
      ],
      tomb: {},
    };
    const restored = {
      accounts: cloudBefore.accounts,
      entries: [{ id: 'old', type: 'e', amt: 100, cat: 'cafe', date: '2026-11-01', acc: 'a1', upd: 1 }],
      tomb: {},
    };
    const peer = JSON.parse(JSON.stringify(cloudBefore));
    peer.entries.push({ id: 'peer', type: 'e', amt: 40, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 2 });

    // After restore we set ydBase=restored (not old cloud) so mid absence ≠ delete
    const aMerge = merge3State(restored, restored, peer);
    // Shadows fold with null base (same as ydCloudUnion) — mid not treated as delete
    const union = merge3State(null, restored, peer);
    return {
      aMergeIds: aMerge.entries.map(e => e.id).sort(),
      unionIds: union.entries.map(e => e.id).sort(),
      midOnA: aMerge.entries.some(e => e.id === 'mid'),
      peerOnA: aMerge.entries.some(e => e.id === 'peer'),
      badFoldDropsMid: !merge3State(cloudBefore, restored, peer).entries.some(e => e.id === 'mid'),
    };
  });
  expect(r.midOnA).toBe(true);
  expect(r.peerOnA).toBe(true);
  expect(r.unionIds).toEqual(['mid', 'old', 'peer']);
  // без tomb отсутствие id в l больше не удаляет mid, если r/peer его держит
  expect(r.badFoldDropsMid).toBe(false);
});

test('backup preview + confirmed restore keeps extras; cancel no-op', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-14';
    const backup = {
      cur: 'RUB', demo: false, simple: true,
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [{ id: 'op100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1' }],
      incomes: [], recur: [], rules: [], tomb: {},
      pet: { kind: 'fluff', visualStyle: 'glossy', name: 'Было' },
    };
    S = migrate(JSON.parse(JSON.stringify(backup)));
    S.demo = false;
    S.entries[0].amt = 250;
    S.entries.push({ id: 'op300', type: 'e', amt: 300, cat: 'cafe', date: '2026-12-10', acc: 'a1' });
    S.pet = { kind: 'bunny', visualStyle: 'flat', name: 'Новое' };
    const preview = backupRestorePreview(backup);
    const before = JSON.stringify(S.entries.map(e => ({ id: e.id, amt: e.amt })));
    await applyBackup(JSON.parse(JSON.stringify(backup)), { confirmed: true });
    return {
      preview,
      before: JSON.parse(before),
      after: S.entries.map(e => ({ id: e.id, amt: e.amt })),
      pet: S.pet && S.pet.visualStyle,
    };
  });
  expect(r.preview.changed).toBe(1);
  expect(r.preview.extra).toBe(1);
  expect(r.after).toEqual([
    { id: 'op100', amt: 100 },
    { id: 'op300', amt: 300 },
  ]);
  expect(r.pet).toBe('glossy');
});

test('backup confirm UI on 320 and 390 shows compact warning', async ({ page }) => {
  const shotDir = '/tmp/audit-stage3-schitalochka/screenshots';
  fs.mkdirSync(shotDir, { recursive: true });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 740 });
    // Seed via probe injection so globals are ready, then open confirm dialog
    await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
    await page.route(/\/index\.html(?:\?.*)?$/, async route => {
      const response = await route.fetch();
      const html = await response.text();
      const marker = '})();\n/* Новая версия на сайте:';
      if (!html.includes(marker)) throw new Error('probe marker missing');
      const boot = () => {
        window.T = '2026-12-14';
        window.S = migrate({
          cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
          accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 1000 }],
          entries: [
            { id: 'op100', type: 'e', amt: 250, cat: 'cafe', date: '2026-12-01', acc: 'a1' },
            { id: 'op300', type: 'e', amt: 300, cat: 'cafe', date: '2026-12-10', acc: 'a1' },
          ],
          incomes: [], recur: [], rules: [], tomb: {},
          pet: { kind: 'fluff', visualStyle: 'flat', name: 'UI' },
        });
        window.S.demo = false; saveLocal(); render();
        const backup = {
          cur: 'RUB', demo: false, simple: true,
          accounts: [{ id: 'a1', type: 'main', start: 1000 }],
          entries: [{ id: 'op100', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1' }],
          incomes: [], recur: [], rules: [],
        };
        applyBackup(backup); // opens confirm, returns Promise
      };
      await route.fulfill({
        response,
        body: html.replace(marker, 'window.__ydUiBoot=' + boot.toString() + ';\n' + marker),
      });
    });
    await page.goto('/index.html');
    await page.evaluate(() => window.__ydUiBoot());
    const dlg = page.locator('.dlg[role=dialog]');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Восстановить копию');
    await expect(dlg).toContainText('вернутся к копии');
    const box = await dlg.locator('.box').boundingBox();
    expect(box.width).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: path.join(shotDir, `restore-confirm-${width}.png`),
      fullPage: false,
    });
    await dlg.getByRole('button', { name: 'Отмена' }).click();
    await expect(dlg).toHaveCount(0);
    const amts = await page.evaluate(() => (window.S.entries || []).map(e => e.amt).sort((a, b) => a - b));
    expect(amts).toEqual([250, 300]);
  }
});

test('linked refund/transfer survive confirmed restore with extras', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-14';
    const backup = {
      cur: 'RUB', demo: false, simple: true,
      accounts: [
        { id: 'a1', type: 'main', start: 5000, name: 'Карта' },
        { id: 's1', type: 'save', start: 1000, name: 'Копилка' },
      ],
      entries: [
        { id: 'buy', type: 'e', amt: 500, cat: 'cafe', date: '2026-12-01', acc: 'a1' },
        { id: 'ref', type: 'i', amt: 100, cat: 'refund', date: '2026-12-02', acc: 'a1', for: 'buy' },
        { id: 'tr', type: 't', amt: 200, date: '2026-12-03', from: 'a1', to: 's1' },
      ],
      incomes: [{ id: 'inc', name: 'Зарплата', day: 10, amt: 20000 }],
      recur: [{ id: 'bill', name: 'Интернет', amt: 500, day: 5, cat: 'conn' }],
      rules: [{ id: 'rul', name: 'В копилку', amt: 1000, day: 10, acc: 's1' }],
      pet: { kind: 'fluff', visualStyle: 'flat', name: 'Тест' },
      tomb: {},
    };
    S = migrate(JSON.parse(JSON.stringify(backup)));
    S.demo = false;
    S.entries.push({ id: 'newE', type: 'e', amt: 30, cat: 'cafe', date: '2026-12-10', acc: 'a1' });
    await applyBackup(JSON.parse(JSON.stringify(backup)), { confirmed: true });
    return {
      ids: S.entries.map(e => e.id).sort(),
      refFor: S.entries.find(e => e.id === 'ref').for,
      trTo: S.entries.find(e => e.id === 'tr').to,
      pet: S.pet.visualStyle,
    };
  });
  expect(r.ids).toEqual(['buy', 'newE', 'ref', 'tr']);
  expect(r.refFor).toBe('buy');
  expect(r.trTo).toBe('s1');
  expect(r.pet).toBe('flat');
});

test('ydSync success toast requires coverage; error leaves dirty', async ({ page }) => {
  const r = await probe(page, async () => {
    const acc = [{ id: 'a1', type: 'main', start: 5000 }];
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: acc,
      entries: [{ id: 'x1', type: 'e', amt: 77, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    });
    S.demo = false;
    ydSet({ tok: 't', mod: 'm1', sent: 1, chg: Date.now() + 10, dev: 'd1' });
    ydDir = async () => {};
    ydMeta = async () => ({ modified: 'm1' });
    ydListDevPacks = async () => [];
    ydUpload = async () => { throw { code: 503 }; };
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(S)) });
    ydCloudUnion = async () => JSON.parse(JSON.stringify(S));
    await ydSync();
    const err = { st: YD.st, dirty: ydDirty(), id: (S.entries[0] || {}).id };

    // Cloud/LWW main потерял x1 (есть только other). Локально x1 есть.
    const peer = {
      accounts: acc,
      entries: [{ id: 'other', type: 'e', amt: 1, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      rules: [], incomes: [], recur: [], tomb: {}, gone: {},
    };
    let uploads = 0;
    ydUpload = async () => { uploads++; return { ok: true }; };
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(peer)) });
    ydCloudUnion = async (pack) => pack && pack.data ? pack.data : peer;
    // предок без other/x1 — иначе b===r вернёт только live и «потеряет» other из cloud
    ydBaseSet({ accounts: acc, entries: [], rules: [], incomes: [], recur: [], tomb: {}, gone: {} });
    const snap = JSON.parse(JSON.stringify(S));
    const push = await ydPushConfirmed(snap, ydGet().chg, ydBase());
    return {
      err,
      pushOk: push.ok,
      uploads,
      hasX1: S.entries.some(e => e.id === 'x1'),
      ids: S.entries.map(e => e.id).sort(),
    };
  });
  expect(r.err.st).toBe('err');
  expect(r.err.dirty).toBe(true);
  expect(r.err.id).toBe('x1');
  expect(r.pushOk).toBe(false);
  expect(r.hasX1).toBe(true);
  expect(r.ids).toEqual(['other', 'x1']);
});

test('REVIEW-P0: null-base LWW prefers newer upd/amt; covered checks content', async ({ page }) => {
  const r = await probe(page, () => {
    const main = {
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [{ id: 'e1', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      rules: [], tomb: {}, gone: {},
    };
    const shadow = {
      accounts: main.accounts,
      entries: [{ id: 'e1', type: 'e', amt: 250, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 20 }],
      rules: [], tomb: {}, gone: {},
    };
    const merged = merge3State(null, main, shadow);
    const e = (merged.entries || []).find(x => x.id === 'e1');
    const coveredStale = ydLocalCoveredByCloud(shadow, main); // main has same id but stale amt/upd
    const coveredOk = ydLocalCoveredByCloud(shadow, merged);
    return {
      amt: e && e.amt, upd: e && e.upd,
      coveredStale, coveredOk,
      ids: (merged.entries || []).map(x => x.id),
    };
  });
  expect(r.amt).toBe(250);
  expect(r.upd).toBe(20);
  expect(r.coveredStale).toBe(false);
  expect(r.coveredOk).toBe(true);
  expect(r.ids).toEqual(['e1']);
});

test('REVIEW-P0: ydPushConfirmed keeps post-send C333; no apply of stale snap', async ({ page }) => {
  const r = await probe(page, async () => {
    const sharedAcc = [{ id: 'a1', type: 'main', start: 5000, name: 'Карта' }];
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: sharedAcc,
      entries: [{ id: 'A111', type: 'e', amt: 111, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    });
    S.demo = false;
    ydSet({ tok: 't', mod: 'm0', sent: 1, chg: 100, dev: 'devA' });
    ydBaseSet({ accounts: sharedAcc, entries: [], tomb: {}, gone: {} });

    const store = { main: null, shadows: {}, mod: 'm0' };
    let midHook = null;
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {};
    ydListDevPacks = async () => Object.keys(store.shadows).map(name => ({ name, path: 'app:/Копии/' + name }));
    ydDownloadPath = async (p) => {
      const name = String(p).split('/').pop();
      const data = store.shadows[name];
      if (!data) throw { code: 404 };
      return { data, v: 1 };
    };
    ydUpload = async (path, body) => {
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.main = data;
        store.mod = 'm' + Date.now();
      }
      if (String(path).indexOf('dev-') >= 0) {
        const name = String(path).split('/').pop();
        store.shadows[name] = data;
      }
      if (midHook) { const h = midHook; midHook = null; await h(); }
      return { ok: true };
    };
    ydDownload = async () => {
      if (!store.main) throw { code: 404 };
      return { data: store.main, v: 1 };
    };

    // Snap A111 starts push; during await user adds C333; cloud main becomes B222 from peer
    midHook = async () => {
      S.entries.push({ id: 'C333', type: 'e', amt: 333, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 3 });
      ydSet({ chg: Date.now() });
      store.main = {
        accounts: sharedAcc,
        entries: [{ id: 'B222', type: 'e', amt: 222, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 2 }],
        tomb: {}, gone: {},
      };
      store.shadows['dev-peer.json'] = store.main;
      store.mod = 'm-peer';
    };

    const snapObj = JSON.parse(JSON.stringify(S));
    const chg = ydGet().chg;
    const push = await ydPushConfirmed(snapObj, chg, ydBase());
    const ids = (S.entries || []).map(e => e.id).sort();
    return {
      ok: push.ok,
      ids,
      hasA: ids.includes('A111'),
      hasB: ids.includes('B222'),
      hasC: ids.includes('C333'),
      dirty: ydDirty(),
      amts: Object.fromEntries((S.entries || []).map(e => [e.id, e.amt])),
    };
  });
  expect(r.hasA).toBe(true);
  expect(r.hasB).toBe(true);
  expect(r.hasC).toBe(true);
  expect(r.ok).toBe(false); // pending until C333 covered
  expect(r.dirty).toBe(true);
  expect(r.amts.A111).toBe(111);
  expect(r.amts.B222).toBe(222);
  expect(r.amts.C333).toBe(333);
});

test('REVIEW-P1: null-base fold does not resurrect deleted rule via stale shadow', async ({ page }) => {
  const r = await probe(page, () => {
    const main = {
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [], rules: [], tomb: {}, gone: { rules: { r: 90 } },
    };
    const staleShadow = {
      accounts: main.accounts,
      entries: [],
      rules: [{ id: 'r', name: 'Копилка', amt: 200, day: 10, acc: 'a1', upd: 5 }],
      tomb: {}, gone: {},
    };
    const folded = merge3State(null, main, staleShadow);
    const withBase = merge3State(staleShadow, main, staleShadow);
    return {
      foldedRules: (folded.rules || []).map(x => x.id),
      foldedGone: folded.gone && folded.gone.rules && folded.gone.rules.r,
      withBaseRules: (withBase.rules || []).map(x => x.id),
    };
  });
  expect(r.foldedRules).toEqual([]);
  expect(r.foldedGone).toBeGreaterThanOrEqual(90);
  expect(r.withBaseRules).toEqual([]);
});

test('REVIEW-P1: undo delete bumps upd so tomb shadow cannot re-delete', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-14';
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000, name: 'Карта' }],
      entries: [{ id: 'e1', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    });
    S.demo = false;
    const beforeUpd = S.entries[0].upd;
    delEntryUndo('e1');
    const afterDel = { ids: S.entries.map(e => e.id), tomb: S.tomb && S.tomb.e1 };
    // invoke undo callback stored on toast — call entryTouch path directly
    const removed = [{ id: 'e1', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }];
    removed.forEach(function(e){ entryTouch(e); S.entries.push(e); });
    const undoState = JSON.parse(JSON.stringify(S));
    const deletedShadow = {
      accounts: undoState.accounts,
      entries: [],
      tomb: { e1: 50 },
      rules: [], gone: {},
    };
    const merged = merge3State(null, undoState, deletedShadow);
    const e = (merged.entries || []).find(x => x.id === 'e1');
    return {
      afterDel,
      beforeUpd,
      undoUpd: undoState.entries[0].upd,
      mergedHas: !!e,
      mergedUpd: e && e.upd,
      mergedAmt: e && e.amt,
    };
  });
  expect(r.afterDel.ids).toEqual([]);
  expect(r.afterDel.tomb).toBeGreaterThan(0);
  expect(r.undoUpd).toBeGreaterThan(r.beforeUpd);
  expect(r.undoUpd).toBeGreaterThan(50);
  expect(r.mergedHas).toBe(true);
  expect(r.mergedAmt).toBe(50);
});

test('REVIEW: shadow read fail is not silent success; shadow write fail blocks confirm', async ({ page }) => {
  const r = await probe(page, async () => {
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 1000 }],
      entries: [{ id: 'x', type: 'e', amt: 1, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      tomb: {}, gone: {}, rules: [], incomes: [], recur: [],
    });
    S.demo = false;
    ydSet({ tok: 't', mod: 'm1', sent: 1, chg: 50, dev: 'd1' });

    // union throws on shadow read
    let unionErr = null;
    ydListDevPacks = async () => [{ name: 'dev-x.json', path: 'app:/Копии/dev-x.json' }];
    ydDownloadPath = async () => { throw { code: 500 }; };
    try { await ydCloudUnion({ data: JSON.parse(JSON.stringify(S)) }); }
    catch (e) { unionErr = e && e.code; }

    // push: main upload ok, shadow upload fails
    let pushErr = null, sentBefore = ydGet().sent;
    ydDir = async () => {};
    let n = 0;
    ydUpload = async (path) => {
      n++;
      if (String(path).indexOf('dev-') >= 0) throw { code: 503 };
      return { ok: true };
    };
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(S)) });
    try {
      await ydPushConfirmed(JSON.parse(JSON.stringify(S)), 50, ydBase());
    } catch (e) { pushErr = e && (e.code || e); }
    return { unionErr, pushErr, sentSame: ydGet().sent === sentBefore, uploads: n };
  });
  expect(r.unionErr).toBe('shadow');
  expect(r.pushErr).toBeTruthy();
  expect(r.sentSame).toBe(true);
});

test('REVIEW: UI two contexts — conflict 100→250 + delete rule vs stale shadow', async ({ page }) => {
  const r = await probe(page, async () => {
    const disk = {
      mod: 'm0',
      main: {
        cur: 'RUB', demo: false, simple: true,
        accounts: [{ id: 'a1', type: 'main', start: 10000, name: 'Карта' }],
        entries: [{ id: 'e1', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
        rules: [{ id: 'r1', name: 'В копилку', amt: 200, day: 10, acc: 'a1', upd: 5 }],
        incomes: [], recur: [], tomb: {}, gone: {},
      },
      shadows: {},
    };
    ydMeta = async () => (disk.main ? { modified: disk.mod } : null);
    ydDir = async () => {};
    ydListDevPacks = async () => Object.keys(disk.shadows).map(n => ({ name: n, path: 'app:/Копии/' + n }));
    ydDownloadPath = async (p) => {
      const name = String(p).split('/').pop();
      if (!disk.shadows[name]) throw { code: 404 };
      return { data: disk.shadows[name], v: 1 };
    };
    ydDownload = async () => {
      if (!disk.main) throw { code: 404 };
      return { data: disk.main, v: 1 };
    };
    ydUpload = async (path, body) => {
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        disk.main = data; disk.mod = 'm' + Date.now();
      }
      if (String(path).indexOf('dev-') >= 0) {
        disk.shadows[String(path).split('/').pop()] = data;
      }
      return { ok: true };
    };

    // Browser A: 100→250
    S = migrate(JSON.parse(JSON.stringify(disk.main)));
    S.demo = false;
    const e = S.entries.find(x => x.id === 'e1');
    e.amt = 250; entryTouch(e); saveLocal();
    ydSet({ tok: 't', mod: disk.mod, sent: 0, chg: Date.now(), dev: 'devA' });
    await ydSync();
    const afterA = { amt: S.entries.find(x => x.id === 'e1').amt, st: YD.st, dirty: ydDirty() };

    // Stale full shadow still has rule r1
    disk.shadows['dev-old.json'] = {
      accounts: disk.main.accounts,
      entries: JSON.parse(JSON.stringify(disk.main.entries)),
      rules: [{ id: 'r1', name: 'В копилку', amt: 200, day: 10, acc: 'a1', upd: 5 }],
      incomes: [], recur: [], tomb: {}, gone: {},
    };

    // Browser B: delete rule, sync against stale shadow
    S = migrate(JSON.parse(JSON.stringify(disk.main)));
    S.demo = false;
    S.rules = S.rules.filter(x => x.id !== 'r1');
    goneTouch('rules', ['r1']);
    saveLocal();
    ydSet({ tok: 't', mod: disk.mod, sent: 0, chg: Date.now(), dev: 'devB' });
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 400));
    return {
      afterA,
      rules: (S.rules || []).map(x => x.id),
      gone: S.gone && S.gone.rules && S.gone.rules.r1,
      e1amt: (S.entries.find(x => x.id === 'e1') || {}).amt,
      diskRules: (disk.main.rules || []).map(x => x.id),
      dirty: ydDirty(),
      st: YD.st,
    };
  });
  expect(r.afterA.amt).toBe(250);
  expect(r.rules).toEqual([]);
  expect(r.gone).toBeGreaterThan(0);
  expect(r.e1amt).toBe(250);
  expect(r.diskRules).toEqual([]);
});

test('REVIEW: UI reload — three device fold keeps A111+B222+C333, no dupes', async ({ page }) => {
  const r = await probe(page, async () => {
    const acc = [{ id: 'a1', type: 'main', start: 5000, name: 'Карта' }];
    const store = { mod: 'm0', main: null, shadows: {} };
    let revision=0;
    ydMeta = async () => (store.main ? { modified: store.mod } : null);
    ydDir = async () => {};
    ydListDevPacks = async () => Object.keys(store.shadows).map(n => ({ name: n, path: 'app:/Копии/' + n }));
    ydDownloadPath = async (p) => {
      const n = String(p).split('/').pop();
      if (!store.shadows[n]) throw { code: 404 };
      return { data: store.shadows[n], v: 1 };
    };
    ydDownload = async () => {
      if (!store.main) throw { code: 404 };
      return { data: JSON.parse(JSON.stringify(store.main)), v: 1 };
    };
    ydUpload = async (path, body) => {
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.main = JSON.parse(JSON.stringify(data));
        store.mod = 'm' + (++revision);
      }
      if (String(path).indexOf('dev-') >= 0) {
        store.shadows[String(path).split('/').pop()] = JSON.parse(JSON.stringify(data));
      }
      return { ok: true };
    };
    function mk(id, amt, upd) {
      return { id, type: 'e', amt, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd };
    }
    function boot(dev, entries) {
      S = migrate({ cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1, accounts: acc, entries, rules: [], incomes: [], recur: [], tomb: {}, gone: {} });
      S.demo = false;
      clearTimeout(YD.t);
      syncIdxReset();
      ydSet({ tok: 't', mod: store.mod, sent: 0, chg: Date.now(), dev });
      ydBaseSet(undefined);
      try { localStorage.removeItem(YDBASE); } catch (e) {}
      YD.busy = false; YD.again = false; YD.st = 'off';
    }

    boot('A', [mk('A111', 111, 1)]);
    await ydSync();
    await new Promise(r => setTimeout(r, 350));
    const afterA = { main: (store.main && store.main.entries || []).map(e => e.id).sort(), st: YD.st, shadows: Object.keys(store.shadows) };

    boot('B', [mk('B222', 222, 1)]);
    await ydSync();
    await new Promise(r => setTimeout(r, 350));
    const afterB = { main: (store.main && store.main.entries || []).map(e => e.id).sort(), local: (S.entries || []).map(e => e.id).sort(), st: YD.st };

    boot('C', []);
    S=seed(); syncIdxReset(); // a genuinely new device, not a configured account with a balance

    // simulate reload: empty local, same cloud mod — must still pull shadows
    ydSet({ tok: 't', mod: store.mod, sent: 0, chg: 0, dev: 'C' });
    await ydSync();
    await new Promise(r => setTimeout(r, 350));
    const afterPull = (S.entries || []).map(e => e.id).sort();
    S.entries.push(mk('C333', 333, 1));
    entryTouch(S.entries.find(e => e.id === 'C333'));
    ydSet({ chg: Date.now() });
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 350));
    const ids = (S.entries || []).map(e => e.id).sort();
    return {
      afterA, afterB, afterPull, ids,
      dup: ids.length !== new Set(ids).size,
      amts: Object.fromEntries((S.entries || []).map(e => [e.id, e.amt])),
      st: YD.st, dirty: ydDirty(),
    };
  });
  expect(r.afterA.main).toEqual(['A111']);
  expect(r.afterPull).toEqual(['A111', 'B222']);
  expect(r.ids).toEqual(['A111', 'B222', 'C333']);
  expect(r.dup).toBe(false);
  expect(r.amts.A111).toBe(111);
  expect(r.amts.B222).toBe(222);
  expect(r.amts.C333).toBe(333);
});

test('REVIEW: equal upd does not stack-overflow in merge3', async ({ page }) => {
  const r = await probe(page, () => {
    const a = { id: 'e1', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10, note: 'a' };
    const b = { id: 'e1', type: 'e', amt: 100, cat: 'food', date: '2026-12-01', acc: 'a1', upd: 10, note: 'b' };
    const base = { id: 'e1', type: 'e', amt: 50, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 };
    const s1 = merge3State(null, { entries: [a], accounts: [], tomb: {} }, { entries: [b], accounts: [], tomb: {} });
    const s2 = merge3State({ entries: [base], accounts: [], tomb: {} }, { entries: [a], accounts: [], tomb: {} }, { entries: [b], accounts: [], tomb: {} });
    return {
      nullAmt: s1.entries[0].amt,
      nullCat: s1.entries[0].cat,
      baseCat: s2.entries[0].cat,
      ok: true,
    };
  });
  expect(r.ok).toBe(true);
  expect(r.nullAmt).toBe(100);
  expect(r.nullCat).toBe('food'); // tie → r
});

/* —— Review #2 blockers (e86fbfa) —— */

function mockDisk(pageEvalStore) {
  // helper text only — real mocks live inside probe callbacks
}

test('REVIEW2-P0: push success applies union into S (B222 visible, not only base)', async ({ page }) => {
  const r = await probe(page, async () => {
    const acc = [{ id: 'a1', type: 'main', start: 5000, name: 'Карта' }];
    const store = { mod: 'm0', main: null, shadows: {} };
    ydMeta = async () => (store.main ? { modified: store.mod } : null);
    ydDir = async () => {};
    ydListDevPacks = async () => Object.keys(store.shadows).map(n => ({ name: n, path: 'app:/Копии/' + n }));
    ydDownloadPath = async (p) => {
      const n = String(p).split('/').pop();
      if (!store.shadows[n]) throw { code: 404 };
      return { data: store.shadows[n], v: 1 };
    };
    ydDownload = async () => {
      if (!store.main) throw { code: 404 };
      return { data: JSON.parse(JSON.stringify(store.main)), v: 1 };
    };
    ydUpload = async (path, body) => {
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.main = JSON.parse(JSON.stringify(data));
        store.mod = 'm' + Date.now();
      }
      if (String(path).indexOf('dev-') >= 0) {
        store.shadows[String(path).split('/').pop()] = JSON.parse(JSON.stringify(data));
      }
      return { ok: true };
    };

    // Peer already has B222 on main+shadow; A only has A111 locally
    store.main = {
      accounts: acc, tomb: {}, gone: {}, rules: [], incomes: [], recur: [],
      entries: [
        { id: 'A111', type: 'e', amt: 111, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 },
        { id: 'B222', type: 'e', amt: 222, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 },
      ],
    };
    store.shadows['dev-peer.json'] = JSON.parse(JSON.stringify(store.main));
    store.mod = 'mPeer';

    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: acc,
      entries: [{ id: 'A111', type: 'e', amt: 111, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      rules: [], incomes: [], recur: [], tomb: {}, gone: {},
    });
    S.demo = false;
    ydSet({ tok: 't', mod: store.mod, sent: 0, chg: Date.now(), dev: 'devA' });
    ydBaseSet({ accounts: acc, entries: [], tomb: {}, gone: {} });
    try { syncIdxReset(); } catch (e) {}

    const snap = JSON.parse(JSON.stringify(S));
    const push = await ydPushConfirmed(snap, ydGet().chg, ydBase());
    const idsAfterPush = (S.entries || []).map(e => e.id).sort();
    const baseIds = ((ydBase() || {}).entries || []).map(e => e.id).sort();

    // Next sync with unchanged main.modified must not drop B222
    YD.busy = false; YD.again = false;
    await ydSync();
    await new Promise(r => setTimeout(r, 50));
    return {
      ok: push.ok,
      dirty: ydDirty(),
      idsAfterPush,
      baseIds,
      idsAfterSync: (S.entries || []).map(e => e.id).sort(),
      st: YD.st,
      amts: Object.fromEntries((S.entries || []).map(e => [e.id, e.amt])),
    };
  });
  expect(r.ok).toBe(true);
  expect(r.idsAfterPush).toEqual(['A111', 'B222']);
  expect(r.baseIds).toEqual(['A111', 'B222']);
  expect(r.idsAfterSync).toEqual(['A111', 'B222']);
  expect(r.amts.B222).toBe(222);
  expect(r.dirty).toBe(false);
});

test('REVIEW2-P0: account edit bumps upd; coverage sees start; null-base keeps newer', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-14';
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 10000 }],
      entries: [{ id: 'e1', type: 'e', amt: 10, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      rules: [], incomes: [], recur: [], tomb: {}, gone: {},
    });
    S.demo = false;
    try { syncIdxReset(); } catch (e) {}
    const beforeUpd = itemUpd(S.accounts[0]);
    // simulate a_name handler: replace account object without manual touch, via save()
    const old = S.accounts[0];
    const o = { id: old.id, name: 'Карта', type: 'main', start: 3000 };
    S.accounts = [o];
    save();
    const after = S.accounts[0];
    const local = JSON.parse(JSON.stringify(S));
    const staleShadow = {
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 10000, upd: after.upd }],
      entries: local.entries, rules: [], tomb: {}, gone: {},
    };
    // same upd but different start — must NOT be covered
    const coveredLie = ydLocalCoveredByCloud(local, {
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 10000, upd: after.upd }],
      entries: local.entries, rules: [], incomes: [], recur: [], rare: [], tomb: {}, gone: {},
    });
    const folded = merge3State(null, local, staleShadow);
    const foldedStart = (folded.accounts.find(a => a.id === 'a1') || {}).start;
    // newer local upd must win over older shadow start
    const shadowOld = {
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 10000, upd: 5 }],
      entries: local.entries, rules: [], tomb: {}, gone: {},
    };
    const folded2 = merge3State(null, local, shadowOld);
    return {
      beforeUpd,
      afterUpd: itemUpd(after),
      afterStart: after.start,
      coveredLie,
      foldedStart,
      folded2Start: (folded2.accounts.find(a => a.id === 'a1') || {}).start,
    };
  });
  expect(r.afterUpd).toBeGreaterThan(r.beforeUpd);
  expect(r.afterStart).toBe(3000);
  expect(r.coveredLie).toBe(false);
  expect(r.folded2Start).toBe(3000);
});

test('REVIEW2-P1: confirmed restore keeps 100 vs cloud 250; peer-only id survives', async ({ page }) => {
  const r = await probe(page, async () => {
    const acc = [{ id: 'a1', type: 'main', start: 5000, name: 'Карта' }];
    const store = { mod: 'mCloud', main: null, shadows: {} };
    ydMeta = async () => ({ modified: store.mod });
    ydDir = async () => {};
    ydListDevPacks = async () => Object.keys(store.shadows).map(n => ({ name: n, path: 'app:/Копии/' + n }));
    ydDownloadPath = async (p) => {
      const n = String(p).split('/').pop();
      if (!store.shadows[n]) throw { code: 404 };
      return { data: store.shadows[n], v: 1 };
    };
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(store.main)), v: 1 });
    ydUpload = async (path, body) => {
      const pack = typeof body === 'string' ? JSON.parse(body) : body;
      const data = pack.data || pack;
      if (String(path).indexOf('schitalochka.json') >= 0 || path === YD.file) {
        store.main = JSON.parse(JSON.stringify(data));
        store.mod = 'm' + Date.now();
      }
      if (String(path).indexOf('dev-') >= 0) {
        store.shadows[String(path).split('/').pop()] = JSON.parse(JSON.stringify(data));
      }
      return { ok: true };
    };

    store.main = {
      accounts: acc, rules: [], incomes: [], recur: [], tomb: {}, gone: {},
      entries: [
        { id: 'x', type: 'e', amt: 250, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 20 },
        { id: 'peerOnly', type: 'e', amt: 40, cat: 'cafe', date: '2026-12-10', acc: 'a1', upd: 30 },
      ],
    };
    store.shadows['dev-peer.json'] = JSON.parse(JSON.stringify(store.main));

    // Local was synced earlier with cloud
    S = migrate(JSON.parse(JSON.stringify(store.main)));
    S.demo = false;
    ydSet({ tok: 't', mod: store.mod, sent: Date.now(), chg: 1, dev: 'devA' });
    ydBaseSet(JSON.parse(JSON.stringify(store.main)));
    try { syncIdxReset(); } catch (e) {}

    const backup = {
      cur: 'RUB', demo: false, simple: true,
      accounts: acc,
      entries: [{ id: 'x', type: 'e', amt: 100, cat: 'cafe', date: '2026-12-01', acc: 'a1', upd: 10 }],
      incomes: [], recur: [], rules: [], tomb: {}, gone: {},
    };
    await applyBackup(JSON.parse(JSON.stringify(backup)), { confirmed: true });
    const afterRestore = {
      amt: (S.entries.find(e => e.id === 'x') || {}).amt,
      upd: (S.entries.find(e => e.id === 'x') || {}).upd,
      hasPeer: S.entries.some(e => e.id === 'peerOnly'),
      baseIsRestore: ((ydBase() || {}).entries || []).some(e => e.id === 'x' && e.amt === 100 && e.upd === 10),
    };

    YD.busy = false; YD.again = false;
    ydSet({ chg: Date.now(), sent: 1 });
    await ydSync();
    await new Promise(r => setTimeout(r, 400));
    // force settle
    for (let i = 0; i < 5 && ydDirty(); i++) {
      YD.busy = false;
      await ydSync();
      await new Promise(r => setTimeout(r, 300));
    }
    return {
      afterRestore,
      finalAmt: (S.entries.find(e => e.id === 'x') || {}).amt,
      finalUpd: (S.entries.find(e => e.id === 'x') || {}).upd,
      hasPeer: S.entries.some(e => e.id === 'peerOnly'),
      ids: (S.entries || []).map(e => e.id).sort(),
      st: YD.st,
    };
  });
  expect(r.afterRestore.amt).toBe(100);
  expect(r.afterRestore.upd).toBeGreaterThan(10);
  expect(r.afterRestore.hasPeer).toBe(true); // extras from current kept
  expect(r.afterRestore.baseIsRestore).toBe(false);
  expect(r.finalAmt).toBe(100);
  expect(r.hasPeer).toBe(true);
  expect(r.ids).toEqual(['peerOnly', 'x']);
});

test('REVIEW2: last entry delete (ydEmpty path) + rule import + income source touch', async ({ page }) => {
  const r = await probe(page, async () => {
    T = '2026-12-14';
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 1000 }],
      entries: [{ id: 'last', type: 'e', amt: 5, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      rules: [{ id: 'r1', name: 'Старое', amt: 100, day: 1, acc: 'a1', upd: 1 }],
      incomes: [{ id: 'inc1', name: 'ЗП', day: 10, amt: 10000, upd: 1, source: { leaveYears: { 2027: 7 } } }],
      recur: [], tomb: {}, gone: {},
    });
    S.demo = false;
    try { syncIdxReset(); } catch (e) {}

    delEntryUndo('last');
    const empty = { count: realCount(), tomb: S.tomb && S.tomb.last, ydEmpty: ydEmpty() };

    // replace rules like import
    const oldRuleUpd = itemUpd(S.rules[0]);
    S.rules = [{ id: 'r2', name: 'Новое', amt: 200, day: 5, acc: 'a1' }];
    save();
    const rules = { ids: S.rules.map(r => r.id), upd: itemUpd(S.rules[0]), oldGone: !!(S.gone && S.gone.rules && S.gone.rules.r1) };

    // income source field change via save()
    const incBefore = itemUpd(S.incomes[0]);
    S.incomes[0].source = Object.assign({}, S.incomes[0].source, { leaveYears: { 2027: 0, 2028: 39 } });
    save();
    const income = { upd: itemUpd(S.incomes[0]), years: S.incomes[0].source.leaveYears, bumped: itemUpd(S.incomes[0]) > incBefore };

    // coverage: local account start change
    S.accounts[0].start = 777;
    save();
    const accUpd = itemUpd(S.accounts[0]);
    const cloudAcc = {
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 1000, upd: accUpd }],
      entries: S.entries, rules: S.rules, incomes: S.incomes, recur: [], rare: [], tomb: S.tomb, gone: S.gone,
    };
    const covered = ydLocalCoveredByCloud(S, cloudAcc);
    return { empty, rules, income, accUpd, covered, accStart: S.accounts[0].start };
  });
  expect(r.empty.count).toBe(0);
  expect(r.empty.tomb).toBeGreaterThan(0);
  expect(r.rules.ids).toEqual(['r2']);
  expect(r.rules.upd).toBeGreaterThan(0);
  expect(r.rules.oldGone).toBe(true);
  expect(r.income.bumped).toBe(true);
  expect(r.income.years[2028]).toBe(39);
  expect(r.covered).toBe(false);
  expect(r.accStart).toBe(777);
});


test('REVIEW3: save during final metadata read stays local, dirty, then reaches cloud', async ({ page }) => {
  const r = await probe(page, async () => {
    const clone = x => JSON.parse(JSON.stringify(x));
    const acc = [{ id: 'a1', type: 'main', name: 'Основная карта', start: 10000 }];
    const mk = (id, amt) => ({ id, amt, type: 'e', cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 });
    const data = entries => ({ cur:'RUB', demo:false, simple:true, accounts:acc, entries, rules:[], incomes:[], recur:[], tomb:{}, gone:{} });
    S = migrate(clone(data([mk('A111',111)])));
    syncIdxReset();
    const disk = { main: clone(data([mk('B222',222)])), mod:'m0', shadows:{peer:clone(data([mk('B222',222)]))} };
    let late = true, n = 0;
    ydDir = async () => {};
    ydDownload = async () => ({data:clone(disk.main)});
    ydListDevPacks = async () => Object.keys(disk.shadows).map(path => ({path}));
    ydDownloadPath = async path => ({data:clone(disk.shadows[path])});
    ydUpload = async (path, body) => {
      const d = JSON.parse(body).data;
      if (path === YD.file) { disk.main=d; disk.mod='m'+(++n); }
      else disk.shadows[path]=d;
    };
    ydMeta = async () => {
      if(late) {
        late=false;
        S.entries.push(mk('C333',333));
        save();
        clearTimeout(YD.t);
      }
      return {modified:disk.mod};
    };
    ydSet({tok:'test',mod:disk.mod,sent:0,chg:Date.now(),dev:'A',bk:iso(new Date())});
    ydBaseSet(data([]));
    const ids = s => s.entries.map(e=>e.id).sort();
    const first = await ydPushConfirmed(clone(S),ydGet().chg,ydBase());
    const after = {ok:first.ok, ids:ids(S), dirty:ydDirty(), stored:ids(JSON.parse(localStorage.getItem(KEY)))};
    await ydSync();
    clearTimeout(YD.t);
    const fresh = await ydCloudUnion(await ydDownload());
    return {after, local:ids(S), cloud:ids(fresh), dirty:ydDirty(), status:YD.st};
  });
  expect(r.after).toEqual({ok:false, ids:['A111','B222','C333'], dirty:true, stored:['A111','B222','C333']});
  expect(r.local).toEqual(['A111','B222','C333']);
  expect(r.cloud).toEqual(r.local);
  expect(r.dirty).toBe(false);
  expect(r.status).toBe('ok');
});

for (const changed of [false,true]) test('REVIEW3: delete last entry propagates to cloud, stale peer cannot resurrect ('+(changed?'changed':'unchanged')+' main)', async ({page}) => {
  const scenario = async changedMain => {
    const clone = x => JSON.parse(JSON.stringify(x));
    const initial = {cur:'RUB',demo:false,simple:true,accounts:[{id:'a1',type:'main',name:'Основная карта',start:1000}],entries:[{id:'last',type:'e',amt:5,cat:'cafe',date:'2026-12-14',acc:'a1',upd:1}],rules:[],incomes:[],recur:[],tomb:{},gone:{}};
    S = migrate(clone(initial)); syncIdxReset(); saveLocal();
    const store = {main:clone(S),mod:'m0',shadows:{stale:clone(S)}};
    let n=0;
    ydDir=async()=>{};
    ydMeta=async()=>({modified:store.mod});
    ydDownload=async()=>({data:clone(store.main)});
    ydListDevPacks=async()=>Object.keys(store.shadows).map(path=>({path}));
    ydDownloadPath=async path=>({data:clone(store.shadows[path])});
    ydUpload=async(path,body)=>{
      const d=JSON.parse(body).data;
      if(path===YD.file){store.main=d;store.mod='m'+(++n)}
      else store.shadows[path]=d;
    };
    ydSet({tok:'test',mod:store.mod,chg:0,sent:0,dev:'A',bk:iso(new Date())});
    ydBaseSet(clone(S));
    delEntryUndo('last'); clearTimeout(YD.t);
    const before={empty:ydEmpty(),count:realCount(),tomb:S.tomb.last};
    if(changedMain)store.mod='mPeer';
    await ydSync(); clearTimeout(YD.t);
    const a={count:realCount(),dirty:ydDirty(),status:YD.st,cloud:store.main.entries.length,tomb:store.main.tomb.last};
    const stored=clone(JSON.parse(localStorage.getItem(KEY)));
    S=migrate(clone(stored)); syncIdxReset();
    await ydSync(); clearTimeout(YD.t);
    const reloadCount=realCount();
    // A brand new third device reads union including stale peer shadow.
    S=seed(); syncIdxReset();
    localStorage.removeItem(YDBASE);
    ydSet({mod:undefined,sent:0,chg:0,dev:'third'});
    await ydSync(); clearTimeout(YD.t);
    return {before,a,reloadCount,third:{count:realCount(),tomb:S.tomb.last,dirty:ydDirty(),status:YD.st}};
  };
  const r = await probe(page, scenario, changed);
  expect(r.before.empty).toBe(false);
  expect(r.before.count).toBe(0);
  expect(r.a).toEqual({count:0,dirty:false,status:'ok',cloud:0,tomb:r.before.tomb});
  expect(r.reloadCount).toBe(0);
  expect(r.third).toEqual({count:0,tomb:r.before.tomb,dirty:false,status:'ok'});
});

test('REVIEW3: no transactions does not mean no financial data', async ({page}) => {
  const r = await probe(page, () => {
    const blank={demo:false,entries:[],accounts:[{id:'a1',type:'main',name:'Основная карта',start:0}],rules:[],incomes:[],recur:[],tomb:{},gone:{}};
    const states=[
      seed(), blank,
      {...blank,accounts:[{...blank.accounts[0],start:12000}]},
      {...blank,rules:[{id:'r',amt:300}]},
      {...blank,incomes:[{id:'i',amt:10000}]},
      {...blank,recur:[{id:'p',amt:700}]},
      {...blank,rare:[{id:'b',amt:700}]},
      {...blank,tomb:{last:12}},
      {...blank,gone:{rules:{r:12}}}
    ];
    return states.map(s=>ydEmpty(s));
  });
  expect(r).toEqual([true,true,false,false,false,false,false,false,false]);
});

test('REVIEW3: first account edit after real reload is versioned', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('podkopka-v1', JSON.stringify({
      cur:'RUB',demo:false,simple:true,setup:1,onb:1,
      accounts:[{id:'a1',type:'main',name:'Основная карта',start:10000,upd:10}],
      entries:[],rules:[],incomes:[],recur:[],tomb:{},gone:{}
    }));
  });
  const r=await probe(page, () => {
    const old=JSON.parse(JSON.stringify(S));
    S.accounts[0].start=3000;
    save();
    const local=JSON.parse(JSON.stringify(S));
    const cloud=merge3State(null,local,old);
    return {upd:local.accounts[0].upd,start:cloud.accounts[0].start,covered:ydLocalCoveredByCloud(local,old)};
  });
  expect(r.upd).toBeGreaterThan(10);
  expect(r.start).toBe(3000);
  expect(r.covered).toBe(false);
});

test('REVIEW3: absent item is not proof of durable deletion without its marker', async ({page}) => {
  const r = await probe(page, () => {
    const blank={entries:[],accounts:[],rules:[],tomb:{},gone:{}};
    const local={...blank,tomb:{last:20},gone:{rules:{r:30}}};
    return [
      ydLocalCoveredByCloud(local,blank),
      ydLocalCoveredByCloud(local,{...blank,tomb:{last:19},gone:{rules:{r:30}}}),
      ydLocalCoveredByCloud(local,{...blank,tomb:{last:20},gone:{rules:{r:29}}}),
      ydLocalCoveredByCloud(local,{...blank,tomb:{last:20},gone:{rules:{r:30}}})
    ];
  });
  expect(r).toEqual([false,false,false,true]);
});
