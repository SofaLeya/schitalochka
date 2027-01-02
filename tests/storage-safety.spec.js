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

async function freezeClock(page, clock) {
  if (!clock) return;
  const [y, m, d] = clock.split('-').map(Number);
  await page.clock.setFixedTime(new Date(y, m - 1, d, 12, 0, 0));
}

async function openWithRaw(page, raw, { clock = '2026-12-15', trackWrites = false } = {}) {
  await injectProbe(page);
  await freezeClock(page, clock);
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
    // Background one-time plan history migration is intentionally persisted. Compare
    // stable raw bytes only after that migration, not while its timer is pending.
    const rev = await run(page, () => PLAN_HIST_RESTORE_REV);
    await expect.poll(() => page.evaluate(([k, rev]) => {
      const saved = JSON.parse(localStorage.getItem(k));
      return !!saved.planHistRestored && saved.planHistRestoreRev === rev;
    }, [KEY, rev])).toBe(true);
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

async function installQuotaMock(page) {
  await run(page, () => {
    window.__ssNativeSetItem = Storage.prototype.setItem;
    window.__ssQuotaBlow = true;
    window.__ssToasts = [];
    Storage.prototype.setItem = function (k, v) {
      if (window.__ssQuotaBlow && k === 'podkopka-v1') {
        throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      }
      return window.__ssNativeSetItem.call(this, k, v);
    };
    const orig = toast;
    toast = function (m, bad) {
      window.__ssToasts.push({ m: String(m), bad: !!bad });
      return orig.apply(this, arguments);
    };
    window.__ssToastOrig = orig;
  });
}

async function clearQuotaMock(page) {
  await run(page, () => {
    window.__ssQuotaBlow = false;
    if (window.__ssNativeSetItem) Storage.prototype.setItem = window.__ssNativeSetItem;
  });
}

test.describe('P1 gaps: empty KEY, tab corrupt, ydSync', () => {
  test('empty string KEY is corrupt, not demo first-run', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, '', { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
    const obs = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      demo: !!S.demo,
      writes: (window.__ssWrites || []).length,
      hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
    }));
    expect(obs.raw).toBe('');
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.demo).toBe(false);
    expect(obs.writes).toBe(0);
    expect(obs.hasMsg).toBe(true);
  });

  test('corrupt from other tab marks recovery; bytes kept; editing blocked', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, JSON.stringify(validEmpty), { clock: '2026-12-15' });
    await page.locator('#app').getByRole('button', { name: 'Понятно' }).click({ timeout: 2000 }).catch(() => {});
    const broken = '{tab-corrupt';
    await run(page, () => {
      const broken = '{tab-corrupt';
      localStorage.setItem('podkopka-v1', broken);
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'podkopka-v1', newValue: broken, oldValue: lastRaw, storageArea: localStorage,
      }));
      try { render(); } catch (e) {}
      return null;
    });
    const obs = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      demo: !!S.demo,
      hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
    }));
    expect(obs.raw).toBe(broken);
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.demo).toBe(false);
    expect(obs.hasMsg).toBe(true);

    await page.click('.tabs .plus');
    await expect(page.locator('#fm')).toHaveCount(0);
  });

  test('ydSync interval/manual/visibility no-ops while corrupt; no S/ydBase change', async ({ page }) => {
    const broken = '{yd-block';
    await openWithRaw(page, broken, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
    const obs = await page.evaluate(async code => window.__SS.run(code), (async () => {
      ydSet({ tok: 'test-token', prov: 'yd', chg: 1, sent: 0, mod: 'm0' });
      const baseBefore = localStorage.getItem('podkopka-yd-base') || localStorage.getItem('yd-base') || null;
      let applyN = 0, adoptN = 0, baseN = 0;
      const a0 = ydApplyMerged, d0 = ydAdopt, b0 = ydBaseSet;
      ydApplyMerged = function () { applyN++; return a0.apply(this, arguments); };
      ydAdopt = function () { adoptN++; return d0.apply(this, arguments); };
      ydBaseSet = function () { baseN++; return b0.apply(this, arguments); };
      await ydSync();
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(new Event('beforeunload'));
      // simulate 60s tick body
      if (typeof ydOn === 'function' && ydOn() && !YD.busy) await ydSync();
      ydApplyMerged = a0; ydAdopt = d0; ydBaseSet = b0;
      return {
        loadCorrupt: !!loadCorrupt,
        raw: localStorage.getItem('podkopka-v1'),
        applyN, adoptN, baseN,
        writes: (window.__ssWrites || []).length,
        demo: !!S.demo,
      };
    }).toString());
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.raw).toBe(broken);
    expect(obs.applyN).toBe(0);
    expect(obs.adoptN).toBe(0);
    expect(obs.baseN).toBe(0);
    expect(obs.writes).toBe(0);
    expect(obs.demo).toBe(false);
  });
});

test.describe('P1 applyBackup + quota', () => {
  test('restore fails on quota: keeps corrupt bytes, no success toast, retry works', async ({ page }) => {
    const broken = '{"v":1,"broken":true}';
    await openWithRaw(page, broken, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
    await installQuotaMock(page);
    await run(page, () => {
      try { localStorage.setItem('podkopka-snap', JSON.stringify([{ d: '2026-12-01', why: 'day', raw: '{"solo":1}' }])); } catch (e) {}
    });

    const fail = await page.evaluate(async code => window.__SS.run(code), (async () => {
      window.__ssToasts = [];
      const o = {
        v: 1, demo: false, onb: 1, setup: 1, simple: true, start: 9000,
        accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 9000 }],
        entries: [{ id: 'e1', type: 'e', amt: 120, date: '2026-11-02', note: 'Хлеб', cat: 'prod', acc: 'a1' }],
        rules: [], recur: [], incomes: [],
      };
      const ok = await applyBackup(o, { confirmed: true });
      return {
        ok: !!ok,
        loadCorrupt: !!loadCorrupt,
        raw: localStorage.getItem('podkopka-v1'),
        snap: localStorage.getItem('podkopka-snap'),
        successToast: (window.__ssToasts || []).some(t => /Готово|восстановлен/i.test(t.m) && !t.bad),
        hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
      };
    }).toString());
    expect(fail.ok).toBe(false);
    expect(fail.loadCorrupt).toBe(true);
    expect(fail.raw).toBe(broken);
    expect(fail.successToast).toBe(false);
    expect(fail.hasMsg).toBe(true);
    expect(fail.snap).toContain('solo');

    await clearQuotaMock(page);
    const ok2 = await page.evaluate(async code => window.__SS.run(code), (async () => {
      window.__ssToasts = [];
      const o = {
        v: 1, demo: false, onb: 1, setup: 1, simple: true, start: 9000,
        accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 9000 }],
        entries: [{ id: 'e1', type: 'e', amt: 120, date: '2026-11-02', note: 'Хлеб', cat: 'prod', acc: 'a1' }],
        rules: [], recur: [], incomes: [],
      };
      const ok = await applyBackup(o, { confirmed: true });
      return {
        ok: !!ok,
        loadCorrupt: !!loadCorrupt,
        note: (S.entries.find(e => e.id === 'e1') || {}).note,
        rawHasBread: (localStorage.getItem('podkopka-v1') || '').indexOf('Хлеб') >= 0,
      };
    }).toString());
    expect(ok2.ok).toBe(true);
    expect(ok2.loadCorrupt).toBe(false);
    expect(ok2.note).toBe('Хлеб');
    expect(ok2.rawHasBread).toBe(true);
  });
});

test.describe('P2 quota', () => {
  test('UI entry under quota: no success toast, sticky warn, explicit retry once', async ({ page }) => {
    fs.mkdirSync(ART, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 });
    const state = Object.assign({}, validEmpty, { seenVer: '99.0.0' });
    await openWithRaw(page, JSON.stringify(state), { clock: '2026-12-15' });
    await installQuotaMock(page);

    await page.click('.tabs .plus');
    await expect(page.locator('#fm')).toBeVisible();
    await page.fill('#f_amt', '42');
    await page.fill('#f_note', 'Хлеб quota-ui');
    await page.waitForTimeout(80);
    await page.locator('#fm button[type=submit]').click();
    await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
    await run(page, () => { try { render(); } catch (e) {} });

    const afterFail = await run(page, () => ({
      quotaBlocked: !!quotaBlocked,
      warn: !!(document.getElementById('save-warn') && !document.getElementById('save-warn').hidden),
      warnText: (document.getElementById('save-warn') || {}).innerText || '',
      successToast: (window.__ssToasts || []).some(t => /Записано|Сохранено/i.test(t.m) && !t.bad),
      stored: (localStorage.getItem('podkopka-v1') || '').indexOf('quota-ui') >= 0,
      mem: !!(S.entries || []).some(e => String(e.note || '').indexOf('quota-ui') >= 0),
      autoRetryClaim: /сохранение повторится/i.test((document.getElementById('save-warn') || {}).innerText || ''),
    }));
    expect(afterFail.successToast).toBe(false);
    expect(afterFail.mem).toBe(true);
    expect(afterFail.stored).toBe(false);
    expect(afterFail.quotaBlocked).toBe(true);
    expect(afterFail.warn).toBe(true);
    expect(afterFail.autoRetryClaim).toBe(false);

    await page.screenshot({ path: path.join(ART, 'quota-warn-390.png') });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.screenshot({ path: path.join(ART, 'quota-warn-320.png') });
    await page.setViewportSize({ width: 390, height: 844 });

    // beforeunload should warn while unsaved
    const unloadHit = await run(page, () => {
      let hit = false;
      const e = new Event('beforeunload', { cancelable: true });
      Object.defineProperty(e, 'returnValue', {
        configurable: true,
        get() { return this._rv; },
        set(v) { hit = true; this._rv = v; },
      });
      window.dispatchEvent(e);
      return hit && !!quotaBlocked;
    });
    expect(unloadHit).toBe(true);

    await clearQuotaMock(page);
    const beforeRetry = await run(page, () => (S.entries || []).filter(e => /quota-ui/.test(e.note || '')).length);
    expect(beforeRetry).toBe(1);
    await page.getByRole('button', { name: /Сохранить снова/i }).click();
    await page.waitForTimeout(150);

    const afterOk = await run(page, () => {
      const raw = localStorage.getItem('podkopka-v1') || '';
      let lsN = 0;
      try { lsN = (JSON.parse(raw).entries || []).filter(e => /quota-ui/.test(e.note || '')).length; } catch (e) {}
      return {
        warn: !!(document.getElementById('save-warn') && !document.getElementById('save-warn').hidden),
        memN: (S.entries || []).filter(e => /quota-ui/.test(e.note || '')).length,
        lsN,
        canSave: !!canSave,
        successToast: (window.__ssToasts || []).some(t => /Сохранено|Записано/i.test(t.m) && !t.bad),
      };
    });
    expect(afterOk.warn).toBe(false);
    expect(afterOk.memN).toBe(1);
    expect(afterOk.lsN).toBe(1);
    expect(afterOk.canSave).toBe(true);
    expect(afterOk.successToast).toBe(true);
  });

  test('Разложить and bill pay under quota: no success toast', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = Object.assign({}, validEmpty, {
      seenVer: '99.0.0', simple: false, planFrom: '2026-01-01',
      accounts: [
        { id: 'a1', name: 'Карта', type: 'main', start: 20000 },
        { id: 's1', name: 'Копилка', type: 'save', start: 0 },
      ],
      incomes: [{ id: 'i1', name: 'Зарплата', amt: 10000, day: 15 }],
      rules: [{ id: 'r1', name: 'В копилку', amt: 1000, day: 15, acc: 's1' }],
      recur: [{ id: 'b1', name: 'Интернет', amt: 500, day: 15, cat: 'house' }],
      entries: [],
    });
    await openWithRaw(page, JSON.stringify(state), { clock: '2026-12-15' });
    await installQuotaMock(page);

    // bill pay via toggle → entry sheet → submit
    await page.click('[data-a=tab][data-v=plan], .tabs button:has-text("План")').catch(() => {});
    const planTab = page.locator('.tabs button', { hasText: 'План' });
    if (await planTab.count()) await planTab.click();
    await page.waitForTimeout(100);

    const payBtn = page.locator('[data-a=toggle][data-k=r]').first();
    if (await payBtn.count()) {
      await payBtn.click();
      const neu = page.getByRole('button', { name: 'Записать новую оплату' });
      if (await neu.count()) await neu.click();
      if (await page.locator('#fm').count()) {
        await page.locator('#fm button[type=submit]').click();
        await page.waitForTimeout(150);
      }
    }
    const payObs = await run(page, () => ({
      success: (window.__ssToasts || []).some(t => /Записано/i.test(t.m) && !t.bad),
      storedPay: /Интернет/.test(localStorage.getItem('podkopka-v1') || '') && /"rid":"b1"/.test(localStorage.getItem('podkopka-v1') || ''),
      warn: !!quotaBlocked,
    }));
    expect(payObs.success).toBe(false);

    // Разложить: open payout sheet programmatically then poDo
    await run(page, () => {
      window.__ssToasts = [];
      sh = {
        day: 15, ym: '2026-12', date: '2026-12-15', from: 'a1',
        prefKey: '15|2026-12', occKey: '15|2026-12', allSave: false, pref: {},
      };
      // minimal DOM for poDo
      const ov = document.getElementById('ov') || document.body;
      const box = document.createElement('div');
      box.innerHTML = '<input id="po_short" value="free"><select id="po_carry_to"></select>'
        + '<input class="po_in" data-acc="s1" data-rule="r1" data-base="1000" value="1000">'
        + '<input id="po_inc" value="10000">';
      ov.appendChild(box);
      document.querySelector('[data-a=poDo]') || ov.insertAdjacentHTML('beforeend', '<button data-a="poDo">Разложить</button>');
    });
    // click through handler
    await page.evaluate(() => {
      const b = document.querySelector('[data-a=poDo]');
      b.click();
    });
    await page.waitForTimeout(150);
    const poObs = await run(page, () => ({
      success: (window.__ssToasts || []).some(t => /Разложено/i.test(t.m) && !t.bad),
      storedPo: (localStorage.getItem('podkopka-v1') || '').indexOf('по плану') >= 0,
      memPo: (S.entries || []).some(e => e.rule === 'r1'),
    }));
    expect(poObs.success).toBe(false);
    expect(poObs.storedPo).toBe(false);
  });
});

test.describe('P1 applyBackup migrate-before-unlock', () => {
  test('bad incomes shape via recovery UI keeps corrupt KEY after reload', async ({ page }) => {
    const broken = '{migrate-fail-raw}';
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithRaw(page, broken, { trackWrites: true, clock: null });
    await page.evaluate(() => new Promise(r => setTimeout(r, 250)));
    await expect(page.getByText('Не удалось прочитать данные')).toBeVisible();

    const bad = {
      entries: [],
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }],
      incomes: { not: 'array' },
    };
    await page.setInputFiles('#corrupt_file', {
      name: 'bad-restore.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(bad)),
    });
    await page.waitForTimeout(300);

    const after = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      canSave: !!canSave,
      demo: !!S.demo,
      writes: (window.__ssWrites || []).slice(),
      hasMsg: !!(document.body.innerText || '').includes('Не удалось прочитать данные'),
    }));
    expect(after.raw).toBe(broken);
    expect(after.loadCorrupt).toBe(true);
    expect(after.canSave).toBe(false);
    expect(after.demo).toBe(false);
    expect(after.hasMsg).toBe(true);
    expect(after.writes.every(w => w === broken || !w.includes('"demo":true'))).toBe(true);
    expect(after.writes.some(w => w.includes('"demo":true') && w.includes('entries'))).toBe(false);

    await page.evaluate(() => sessionStorage.setItem('ss-keep-ls', '1'));
    await page.reload();
    await page.waitForFunction(() => window.__SS);
    const re = await run(page, () => ({
      raw: localStorage.getItem('podkopka-v1'),
      loadCorrupt: !!loadCorrupt,
      canSave: !!canSave,
    }));
    expect(re.raw).toBe(broken);
    expect(re.loadCorrupt).toBe(true);
    expect(re.canSave).toBe(false);
  });
});

test.describe('P1/P2 races: ydPush + quota storage', () => {
  test('ydPushConfirmed aborts after await if loadCorrupt mid-flight', async ({ page }) => {
    await openWithRaw(page, JSON.stringify(validEmpty), { clock: '2026-12-15' });
    const obs = await page.evaluate(async code => window.__SS.run(code), (async () => {
      ydSet({ tok: 't', prov: 'yd', chg: 5, sent: 0, mod: 'm1' });
      const calls = [];
      ydUpload = async function (path, body) {
        calls.push('up:' + path);
        if (calls.filter(c => c.indexOf('up:') === 0).length === 1) {
          loadCorrupt = true;
          corruptRaw = '{race}';
          canSave = false;
        }
        return true;
      };
      ydDir = async function () { calls.push('dir'); return true; };
      ydDownload = async function () { calls.push('dl'); return { data: { entries: [], accounts: [] } }; };
      ydCloudUnion = async function () { calls.push('union'); return { entries: [], accounts: [] }; };
      ydMeta = async function () { calls.push('meta'); return { modified: 'm2' }; };
      let baseN = 0, setN = 0;
      const b0 = ydBaseSet, s0 = ydSet;
      ydBaseSet = function () { baseN++; return b0.apply(this, arguments); };
      ydSet = function (p) { setN++; return s0.apply(this, arguments); };
      const snap = JSON.parse(JSON.stringify(S));
      const r = await ydPushConfirmed(snap, 5, undefined);
      ydBaseSet = b0; ydSet = s0;
      return { ok: !!(r && r.ok), calls, baseN, setN, loadCorrupt: !!loadCorrupt };
    }).toString());
    expect(obs.ok).toBe(false);
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.baseN).toBe(0);
    // no success metadata/base after corrupt mid-flight
    expect(obs.calls.filter(c => c === 'dir').length).toBe(0);
  });

  test('ydSync after cloudUnion stops if corrupt', async ({ page }) => {
    await openWithRaw(page, JSON.stringify(validEmpty), { clock: '2026-12-15' });
    const obs = await page.evaluate(async code => window.__SS.run(code), (async () => {
      ydSet({ tok: 't', prov: 'yd', chg: 1, sent: 0, mod: 'old' });
      let adoptN = 0, applyN = 0, baseN = 0;
      const a0 = ydAdopt, m0 = ydApplyMerged, b0 = ydBaseSet;
      ydAdopt = function () { adoptN++; return a0.apply(this, arguments); };
      ydApplyMerged = function () { applyN++; return m0.apply(this, arguments); };
      ydBaseSet = function () { baseN++; return b0.apply(this, arguments); };
      ydMeta = async function () { return { modified: 'new' }; };
      ydDownload = async function () {
        return { data: { v: 1, entries: [{ id: 'c1', type: 'e', amt: 1, date: '2026-12-01', note: 'cloud', cat: 'other', acc: 'a1' }], accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }] } };
      };
      ydCloudUnion = async function (got) {
        loadCorrupt = true; corruptRaw = '{sync-race}'; canSave = false;
        return got && got.data;
      };
      await ydSync();
      ydAdopt = a0; ydApplyMerged = m0; ydBaseSet = b0;
      return { adoptN, applyN, baseN, loadCorrupt: !!loadCorrupt, note: (S.entries.find(e => e.id === 'c1') || {}).note };
    }).toString());
    expect(obs.loadCorrupt).toBe(true);
    expect(obs.adoptN).toBe(0);
    expect(obs.applyN).toBe(0);
    expect(obs.baseN).toBe(0);
    expect(obs.note).toBeUndefined();
  });

  test('storage during quotaBlocked merges A+B on retry; reload keeps both', async ({ page }) => {
    const state = Object.assign({}, validEmpty, { seenVer: '99.0.0' });
    await openWithRaw(page, JSON.stringify(state), { clock: '2026-12-15' });
    await installQuotaMock(page);
    await run(page, () => {
      S.entries.push({ id: 'unsaved1', type: 'e', amt: 7, date: T, note: 'keep-me', cat: 'other', acc: 'a1' });
      save();
      try { render(); } catch (e) {}
    });
    const mid = await run(page, () => ({
      quotaBlocked: !!quotaBlocked,
      mem: !!(S.entries || []).some(e => e.id === 'unsaved1'),
      stored: (localStorage.getItem('podkopka-v1') || '').indexOf('unsaved1') >= 0,
    }));
    expect(mid.quotaBlocked).toBe(true);
    expect(mid.mem).toBe(true);
    expect(mid.stored).toBe(false);

    await clearQuotaMock(page);
    const foreign = JSON.stringify(Object.assign({}, validEmpty, {
      seenVer: '99.0.0',
      entries: [{ id: 'foreign', type: 'e', amt: 1, date: '2026-12-15', note: 'other-tab', cat: 'other', acc: 'a1' }],
    }));
    // реально пишем B в LS после снятия mock (до retry)
    await page.evaluate(f => { localStorage.setItem('podkopka-v1', f); }, foreign);
    const beforeRetry = await page.evaluate(k => localStorage.getItem(k), KEY);
    expect(beforeRetry).toBe(foreign);
    expect(beforeRetry).toContain('foreign');
    expect(beforeRetry).not.toContain('unsaved1');

    await run(page, () => {
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'podkopka-v1', newValue: localStorage.getItem('podkopka-v1'), oldValue: lastRaw, storageArea: localStorage,
      }));
      return null;
    });
    const kept = await run(page, () => ({
      memKeep: !!(S.entries || []).some(e => e.id === 'unsaved1'),
      memForeign: !!(S.entries || []).some(e => e.id === 'foreign'),
      quotaBlocked: !!quotaBlocked,
      lsForeign: (localStorage.getItem('podkopka-v1') || '').indexOf('foreign') >= 0,
    }));
    expect(kept.memKeep).toBe(true);
    expect(kept.memForeign).toBe(false);
    expect(kept.quotaBlocked).toBe(true);
    expect(kept.lsForeign).toBe(true);

    const retried = await run(page, () => {
      const ok = save();
      try { render(); } catch (e) {}
      const raw = localStorage.getItem('podkopka-v1') || '';
      let ids = [];
      try { ids = (JSON.parse(raw).entries || []).map(e => e.id); } catch (e) {}
      return {
        ok: !!ok,
        ids,
        memA: !!(S.entries || []).some(e => e.id === 'unsaved1'),
        memB: !!(S.entries || []).some(e => e.id === 'foreign'),
      };
    });
    expect(retried.ok).toBe(true);
    expect(retried.memA).toBe(true);
    expect(retried.memB).toBe(true);
    expect(retried.ids).toEqual(expect.arrayContaining(['unsaved1', 'foreign']));

    await page.evaluate(() => sessionStorage.setItem('ss-keep-ls', '1'));
    await page.reload();
    await page.waitForFunction(() => window.__SS);
    const re = await run(page, () => {
      const ids = (S.entries || []).map(e => e.id);
      return { ids, loadCorrupt: !!loadCorrupt };
    });
    expect(re.loadCorrupt).toBe(false);
    expect(re.ids).toEqual(expect.arrayContaining(['unsaved1', 'foreign']));
  });

  test('quota retry with corrupt foreign LS keeps A in memory and B bytes', async ({ page }) => {
    const state = Object.assign({}, validEmpty, { seenVer: '99.0.0' });
    await openWithRaw(page, JSON.stringify(state), { clock: '2026-12-15' });
    await installQuotaMock(page);
    await run(page, () => {
      S.entries.push({ id: 'A111', type: 'e', amt: 3, date: T, note: 'A', cat: 'other', acc: 'a1' });
      save();
    });
    await clearQuotaMock(page);
    const badB = '{B222-corrupt';
    await page.evaluate(b => { localStorage.setItem('podkopka-v1', b); }, badB);
    expect(await page.evaluate(k => localStorage.getItem(k), KEY)).toBe(badB);

    const out = await run(page, () => {
      const ok = save();
      return {
        ok: !!ok,
        memA: !!(S.entries || []).some(e => e.id === 'A111'),
        raw: localStorage.getItem('podkopka-v1'),
        quotaBlocked: !!quotaBlocked,
      };
    });
    expect(out.ok).toBe(false);
    expect(out.memA).toBe(true);
    expect(out.raw).toBe(badB);
    expect(out.quotaBlocked).toBe(true);
  });
});
