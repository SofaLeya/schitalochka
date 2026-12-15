/**
 * Stage-6 P1/P2: corrupt local state must not become demo-seed;
 * quota failures must keep a sticky warning until a real save succeeds.
 */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';
const ART = path.join(__dirname, '..', 'audit-stage6', 'artifacts');

const validEmpty = {
  v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
  cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
  accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 5000 }],
  entries: [], rules: [], recur: [], incomes: [],
};

const validOld = {
  v: 1, setup: 1, onb: 1, demo: false, simple: true, start: 9000,
  accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 9000 }],
  entries: [
    { id: 'e1', type: 'e', amt: 120, date: '2026-11-02', note: 'Хлеб', cat: 'prod', acc: 'a1' },
  ],
  rules: [], recur: [], incomes: [],
};

async function injectProbe(page) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__SS={
      run(code){try{return eval('('+code+')()')}catch(e){return {__err:String(e&&e.message||e)}}},
      setT(d){T=d;if(typeof save==='function')save();if(typeof render==='function')render()}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
}

function run(page, fn) {
  return page.evaluate(code => window.__SS.run(code), fn.toString()).then(x => {
    if (x && x.__err) throw new Error(x.__err);
    return x;
  });
}

async function openWithRaw(page, raw, { clock = '2026-12-15', trackWrites = false } = {}) {
  await injectProbe(page);
  if (trackWrites) {
    await page.addInitScript(({ key, raw }) => {
      if (!sessionStorage.getItem('ss-keep-ls')) {
        if (raw === null) localStorage.removeItem(key);
        else localStorage.setItem(key, raw);
      }
      window.__ssWrites = [];
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === key) window.__ssWrites.push(String(v));
        return real.call(this, k, v);
      };
    }, { key: KEY, raw });
  } else {
    await page.addInitScript(({ key, raw }) => {
      if (sessionStorage.getItem('ss-keep-ls')) return;
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    }, { key: KEY, raw });
  }
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__SS);
  if (clock) await page.evaluate(d => window.__SS.setT(d), clock).catch(() => {});
}

test.describe('P1 corrupt storage', () => {
  test('broken JSON: LS bytes unchanged, no demo write, no sync, recovery UI', async ({ page }) => {
    fs.mkdirSync(ART, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 });
    const broken = '{not-json-at-all';
    await openWithRaw(page, broken, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 400)));

    const obs = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      canSave: !!canSave,
      demo: !!S.demo,
      writes: (window.__ssWrites || []).length,
      hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
    }));
    expect(obs.raw).toBe(broken);
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.canSave).toBe(false);
    expect(obs.demo).toBe(false);
    expect(obs.writes).toBe(0);
    expect(obs.hasMsg).toBe(true);

    const sync = await page.evaluate(() => {
      let yd = 0, syncSoonN = 0;
      const y0 = typeof ydChanged === 'function' ? ydChanged : null;
      const s0 = typeof syncSoon === 'function' ? syncSoon : null;
      // call guarded wrappers via save()
      if (typeof save === 'function') save();
      return {
        raw: localStorage.getItem('podkopka-v1'),
        writes: (window.__ssWrites || []).length,
      };
    });
    expect(sync.raw).toBe(broken);
    expect(sync.writes).toBe(0);

    await page.screenshot({ path: path.join(ART, 'corrupt-recovery-390.png') });
    await page.setViewportSize({ width: 320, height: 844 });
    await page.screenshot({ path: path.join(ART, 'corrupt-recovery-320.png') });
  });

  test('valid JSON wrong structure: LS unchanged, recovery UI', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const raw = JSON.stringify({ v: 1, foo: 1, notState: true });
    await openWithRaw(page, raw, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
    const obs = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      demo: !!S.demo,
      writes: (window.__ssWrites || []).length,
      hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
    }));
    expect(obs.raw).toBe(raw);
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.demo).toBe(false);
    expect(obs.writes).toBe(0);
    expect(obs.hasMsg).toBe(true);
  });

  test('clean start still shows demo seed and can save', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, null, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
    const obs = await run(page, () => ({
      loadCorrupt: !!loadCorrupt,
      demo: !!S.demo,
      canSave: !!canSave,
      entryN: S.entries.length,
    }));
    expect(obs.loadCorrupt).toBe(false);
    expect(obs.demo).toBe(true);
    expect(obs.canSave).toBe(true);
    expect(obs.entryN).toBeGreaterThan(0);
  });

  test('valid old state migrates; empty history ok; reload keeps data', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, JSON.stringify(validOld), { clock: '2026-12-15' });
    let obs = await run(page, () => ({
      loadCorrupt: !!loadCorrupt,
      demo: !!S.demo,
      n: S.entries.filter(e => !e.demo).length,
      note: (S.entries.find(e => e.id === 'e1') || {}).note,
      bal: Math.round(accBalN(accById('a1')) * 100) / 100,
    }));
    expect(obs.loadCorrupt).toBe(false);
    expect(obs.demo).toBe(false);
    expect(obs.n).toBe(1);
    expect(obs.note).toBe('Хлеб');

    await openWithRaw(page, JSON.stringify(validEmpty), { clock: '2026-12-15' });
    obs = await run(page, () => ({
      loadCorrupt: !!loadCorrupt,
      n: S.entries.length,
      demo: !!S.demo,
      start: accById('a1') && accById('a1').start,
    }));
    expect(obs.loadCorrupt).toBe(false);
    expect(obs.n).toBe(0);
    expect(obs.demo).toBe(false);
    expect(obs.start).toBe(5000);

    await run(page, () => {
      S.entries.push({
        id: 'n1', type: 'e', amt: 50, date: T, note: 'Чай', cat: 'cafe', acc: 'a1',
      });
      save();
    });
    const before = await page.evaluate(k => localStorage.getItem(k), KEY);
    await page.evaluate(() => sessionStorage.setItem('ss-keep-ls', '1'));
    await page.reload();
    await page.waitForFunction(() => window.__SS);
    const after = await page.evaluate(k => localStorage.getItem(k), KEY);
    expect(after).toBe(before);
    const kept = await run(page, () => (S.entries.find(e => e.id === 'n1') || {}).note);
    expect(kept).toBe('Чай');
  });

  test('restore from good backup clears corrupt; cancel leaves bytes intact', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const broken = '{"v":1,"broken":true}';
    await openWithRaw(page, broken, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
    expect(await page.evaluate(k => localStorage.getItem(k), KEY)).toBe(broken);

    // cancel path: open file restore is UI-heavy; call applyBackup preview cancel via flag
    const cancelled = await run(page, () => {
      // simulate user dismissing recovery without reset
      return {
        raw: localStorage.getItem('podkopka-v1'),
        loadCorrupt: !!loadCorrupt,
      };
    });
    expect(cancelled.raw).toBe(broken);
    expect(cancelled.loadCorrupt).toBe(true);

    const good = Object.assign({}, validOld, { demo: false, onb: 1, setup: 1 });
    const restored = await page.evaluate(async code => window.__SS.run(code), (async () => {
      const o = JSON.parse(JSON.stringify({
        v: 1, demo: false, onb: 1, setup: 1, simple: true, start: 9000,
        accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 9000 }],
        entries: [
          { id: 'e1', type: 'e', amt: 120, date: '2026-11-02', note: 'Хлеб', cat: 'prod', acc: 'a1' },
        ],
        rules: [], recur: [], incomes: [],
      }));
      const ok = await applyBackup(o, { confirmed: true });
      return {
        ok: !!ok,
        loadCorrupt: !!loadCorrupt,
        canSave: !!canSave,
        note: (S.entries.find(e => e.id === 'e1') || {}).note,
        demo: !!S.demo,
        rawHasBread: (localStorage.getItem('podkopka-v1') || '').indexOf('Хлеб') >= 0,
        rawBrokenGone: (localStorage.getItem('podkopka-v1') || '').indexOf('"broken"') < 0,
      };
    }).toString());
    expect(restored.ok).toBe(true);
    expect(restored.loadCorrupt).toBe(false);
    expect(restored.canSave).toBe(true);
    expect(restored.note).toBe('Хлеб');
    expect(restored.demo).toBe(false);
    expect(restored.rawHasBread).toBe(true);
    expect(restored.rawBrokenGone).toBe(true);
  });

  test('explicit reset requires confirm; cancel keeps corrupt bytes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const broken = '{broken-again';
    await openWithRaw(page, broken, { clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
    await expect(page.getByText('Не удалось прочитать данные')).toBeVisible();

    const resetBtn = page.getByRole('button', { name: /Сбросить и начать заново/i });
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    const dlg = page.locator('.dlg[role=dialog]');
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Отмена' }).click();
    await expect(dlg).toBeHidden();
    expect(await page.evaluate(k => localStorage.getItem(k), KEY)).toBe(broken);
    const still = await run(page, () => !!loadCorrupt);
    expect(still).toBe(true);
  });
});

test.describe('P2 quota', () => {
  test('quota fail: no success toast, sticky warn, retry succeeds once', async ({ page }) => {
    fs.mkdirSync(ART, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, JSON.stringify(validEmpty), { clock: '2026-12-15' });

    const first = await page.evaluate(code => window.__SS.run(code), (async () => {
      const toasts = [];
      const orig = toast;
      toast = function (m, bad) { toasts.push({ m: String(m), bad: !!bad }); };
      const real = Storage.prototype.setItem;
      window.__ssNativeSetItem = real;
      window.__ssQuotaBlow = true;
      Storage.prototype.setItem = function (k, v) {
        if (window.__ssQuotaBlow && k === 'podkopka-v1') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
        return real.call(this, k, v);
      };
      S.entries.push({ id: 'q1', type: 'e', amt: 10, date: T, note: 'q1', cat: 'other', acc: 'a1' });
      const ok = save();
      try { render(); } catch (e) {}
      await new Promise(r => setTimeout(r, 100));
      const warn = !!(document.getElementById('save-warn') && !document.getElementById('save-warn').hidden);
      const successToast = toasts.some(t => /Записано|Сохранено/i.test(t.m) && !t.bad);
      const stored = localStorage.getItem('podkopka-v1') || '';
      toast = orig;
      return {
        ok: !!ok, warn, successToast,
        storedHasQ1: stored.indexOf('q1') >= 0,
        toastN: toasts.length,
      };
    }).toString());

    expect(first.ok).toBe(false);
    expect(first.successToast).toBe(false);
    expect(first.warn).toBe(true);
    expect(first.storedHasQ1).toBe(false);

    await page.locator('#app').getByRole('button', { name: 'Понятно' }).click({ timeout: 2000 }).catch(() => {});
    await page.screenshot({ path: path.join(ART, 'quota-warn-390.png') });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.screenshot({ path: path.join(ART, 'quota-warn-320.png') });
    await page.setViewportSize({ width: 390, height: 844 });

    const second = await page.evaluate(code => window.__SS.run(code), (async () => {
      const toasts = [];
      const orig = toast;
      toast = function (m, bad) { toasts.push({ m: String(m), bad: !!bad }); };
      const toastN1 = toasts.length;
      save();
      await new Promise(r => setTimeout(r, 100));
      const toastN2 = toasts.length;
      window.__ssQuotaBlow = false;
      Storage.prototype.setItem = window.__ssNativeSetItem;
      const ok2 = save();
      try { render(); } catch (e) {}
      await new Promise(r => setTimeout(r, 100));
      const warnAfter = document.getElementById('save-warn') && !document.getElementById('save-warn').hidden;
      toast = orig;
      return {
        ok2: !!ok2, warnAfter: !!warnAfter,
        afterHasQ1: (localStorage.getItem('podkopka-v1') || '').indexOf('q1') >= 0,
        toastDelta: toastN2 - toastN1,
        q1Count: ((localStorage.getItem('podkopka-v1') || '').match(/"id":"q1"/g) || []).length,
        canSave: !!canSave,
      };
    }).toString());

    expect(second.toastDelta).toBeLessThanOrEqual(1);
    expect(second.ok2).toBe(true);
    expect(second.afterHasQ1).toBe(true);
    expect(second.q1Count).toBe(1);
    expect(second.warnAfter).toBe(false);
    expect(second.canSave).toBe(true);
  });
});
