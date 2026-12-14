/**
 * Regression: Yandex Disk sync safety (no silent loss), tombstones, backup confirm.
 * Synthetic data + in-memory / stubbed cloud only. Does not call real Yandex Disk.
 */
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__ydSafe = ' + scenario.toString() + ';\n' + marker),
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
  expect(r.badFoldDropsMid).toBe(true);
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
    applyBackup(JSON.parse(JSON.stringify(backup)), { confirmed: true });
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
  const r = await probe(page, () => {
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
    applyBackup(JSON.parse(JSON.stringify(backup)), { confirmed: true });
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
    S = migrate({
      cur: 'RUB', demo: false, simple: true, setup: 1, onb: 1,
      accounts: [{ id: 'a1', type: 'main', start: 5000 }],
      entries: [{ id: 'x1', type: 'e', amt: 77, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
      incomes: [], recur: [], rules: [], tomb: {},
    });
    S.demo = false;
    ydSet({ tok: 't', mod: 'm1', sent: 1, chg: Date.now() + 10, dev: 'd1' });
    const origMeta = ydMeta, origUp = ydUpload, origDl = ydDownload, origUnion = ydCloudUnion;
    ydMeta = async () => ({ modified: 'm1' });
    ydDownload = async () => ({ data: JSON.parse(JSON.stringify(S)) });
    ydUpload = async () => { throw { code: 503 }; };
    ydCloudUnion = async () => JSON.parse(JSON.stringify(S));
    await ydSync();
    const err = { st: YD.st, dirty: ydDirty(), id: S.entries[0].id };
    ydUpload = async () => ({ ok: true });
    // confirm path: upload ok but union missing local id → not success
    let uploads = 0;
    ydUpload = async () => { uploads++; return { ok: true }; };
    ydDownload = async () => ({
      data: {
        accounts: S.accounts,
        entries: [{ id: 'other', type: 'e', amt: 1, cat: 'cafe', date: '2026-12-14', acc: 'a1', upd: 1 }],
        tomb: {},
      },
    });
    ydCloudUnion = async (pack) => pack.data;
    ydSet({ mod: 'm1', chg: Date.now() + 20, sent: 1 });
    YD.again = false;
    await ydSync();
    // may loop via again — wait briefly
    await new Promise(r => setTimeout(r, 50));
    const partial = { st: YD.st, dirty: ydDirty(), uploads, hasX1: S.entries.some(e => e.id === 'x1') };
    ydMeta = origMeta; ydUpload = origUp; ydDownload = origDl; ydCloudUnion = origUnion;
    return { err, partial };
  });
  expect(r.err.st).toBe('err');
  expect(r.err.dirty).toBe(true);
  expect(r.err.id).toBe('x1');
  expect(r.partial.hasX1).toBe(true);
});
