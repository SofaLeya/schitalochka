/**
 * Явные суммы источников + remainder на основном; валидация; без двойного списания.
 */
const { test, expect } = require('@playwright/test');

const MARKER = '})();\n/* Новая версия на сайте:';

async function open(page, accounts) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const res = await route.fetch();
    const html = await res.text();
    if (!html.includes(MARKER)) throw new Error('probe marker missing');
    const probe = `window.__efa = {
      api: () => __schExpenseFunding,
      bal: () => ({ main: accBalN(accById('main')), beauty: accBalN(accById('beauty')), usd: accById('usd') ? accBalN(accById('usd')) : null }),
      life: () => ({ life: lifeNet(S.entries), cash: cashPlanSpent(T, T), gross: sum(S.entries, 'e') }),
      push(entry){S.entries.push(entry);saveLocal()},
      replace(entry){S.entries=S.entries.map(e=>e.id===entry.id?entry:e);saveLocal()},
      del(id){S.entries=S.entries.filter(e=>e.id!==id);saveLocal()},
      draft: entryDraft,
      valid: validFunding,
      pack(){return JSON.parse(ydPack()).data.entries[0]},
      restore(){return migrate(JSON.parse(ydPack()).data).entries[0]},
      merge3, rateOf, T: () => T
    };\n`;
    await route.fulfill({ response: res, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, accounts }) => {
    const t = new Date();
    const date = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
      cur: 'RUB', accounts, entries: [], dayLimit: 100, planFrom: date, incomes: [], rules: [], recur: []
    }));
  }, {
    key: 'podkopka-v1',
    accounts: accounts || [
      { id: 'main', name: 'Основная карта', type: 'main', start: 10000 },
      { id: 'beauty', name: 'Бьюти', type: 'save', start: 5000 },
      { id: 'usd', name: 'Dollar', type: 'other', start: 10, cur: 'USD', live: true, planSpend: true }
    ]
  });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__efa && window.__schExpenseFunding && window.__schOk);
}

test('явные суммы: 2000 карта + 3000 копилка = одна покупка 5000', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const d = { type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 3000 }, date: __efa.T(), nobal: false };
    const v = api.validate(d, 5000, null);
    const entry = {
      id: 'x1', type: 'e', amt: 5000, cat: 'beauty', date: __efa.T(), note: 'Салон',
      acc: v.plan.parts[0].acc, funding: v.plan.parts
    };
    __efa.push(entry);
    return {
      ok: v.ok, errors: v.errors, primaryRemainder: v.plan.primaryRemainder,
      parts: v.plan.parts.map(p => [p.acc, p.amt, p.nat]),
      valid: __efa.valid(entry), bal: __efa.bal(), life: __efa.life()
    };
  });
  expect(r.ok).toBe(true);
  expect(r.errors).toEqual([]);
  expect(r.primaryRemainder).toBe(2000);
  expect(r.parts).toEqual([['main', 2000, 2000], ['beauty', 3000, 3000]]);
  expect(r.valid).toBe(true);
  expect(r.bal).toMatchObject({ main: 8000, beauty: 2000 });
  expect(r.life).toMatchObject({ life: 2000, cash: 2000, gross: 5000 });
});

test('недостаток, дубль, нули/отрицательные; ручной режим не добирает молча', async ({ page }) => {
  await open(page, [
    { id: 'main', name: 'Основная карта', type: 'main', start: 5000 },
    { id: 'beauty', name: 'Бьюти', type: 'save', start: 100 },
    { id: 'gifts', name: 'Подарки', type: 'save', start: 2000 }
  ]);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const short = api.validate({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 3000 }, date: __efa.T()
    }, 5000, null);
    const dup = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['beauty', 'beauty'], date: __efa.T()
    }, 100, null);
    const neg = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: -5 }, date: __efa.T()
    }, 100, null);
    const zero = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 0 }, date: __efa.T()
    }, 100, null);
    const over = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 6000 }, date: __efa.T()
    }, 5000, null);
    /* ручной: gifts в списке без суммы — не должен попасть в parts */
    const manual = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['gifts', 'beauty'], fundingAmounts: { gifts: 1000 }, date: __efa.T()
    }, 5000, null);
    /* явная сумма больше остатка — ошибка, не обрезка */
    const noClip = api.plan({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 500 }, date: __efa.T()
    }, 5000, null);
    return {
      shortOk: short.ok, shortErr: short.errors, dupErrors: dup.errors,
      neg: neg.errors, zero: zero.errors, over: over.errors,
      manualParts: manual.parts.map(p => p.acc), manualRem: manual.primaryRemainder, manualCur: manual.primaryRemainderCur,
      noClipParts: noClip.parts.filter(p => p.acc === 'beauty').map(p => p.amt), noClipErr: noClip.errors
    };
  });
  expect(r.shortOk).toBe(false);
  expect(r.shortErr).toEqual(['На «Бьюти» не хватает 2 900 ₽']);
  expect(r.dupErrors.some(e => /дважды/i.test(e))).toBe(true);
  expect(r.neg.some(e => /отрицат/i.test(e))).toBe(true);
  expect(r.zero.some(e => /больше нуля/i.test(e))).toBe(true);
  expect(r.over.some(e => /больше покупки/i.test(e))).toBe(true);
  expect(r.manualParts).toEqual(['main', 'gifts']);
  expect(r.manualRem).toBe(4000);
  expect(r.manualCur).toBe('RUB');
  expect(r.noClipParts).toEqual([]);
  expect(r.noClipErr.some(e => /Не хватает/i.test(e))).toBe(true);
});

test('авто-добор без fundingAmounts сохраняется; три источника', async ({ page }) => {
  await open(page, [
    { id: 'main', name: 'Основная карта', type: 'main', start: 100 },
    { id: 'beauty', name: 'Бьюти', type: 'save', start: 40 },
    { id: 'gifts', name: 'Подарки', type: 'save', start: 30 }
  ]);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const auto = api.plan({
      type: 'e', acc: 'beauty', fundingAccounts: ['gifts', 'main'], date: __efa.T()
    }, 100, null);
    return { missing: auto.missing, parts: auto.parts.map(p => [p.acc, p.amt]), manual: auto.manual };
  });
  expect(r.manual).toBe(false);
  expect(r.missing).toBe(0);
  expect(r.parts).toEqual([['beauty', 40], ['gifts', 30], ['main', 30]]);
});

test('редактирование и удаление восстанавливают остатки', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const d0 = { type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 3000 }, date: __efa.T() };
    const plan = api.plan(d0, 5000, null);
    const entry = { id: 'x1', type: 'e', amt: 5000, cat: 'beauty', date: __efa.T(), note: 'Салон', acc: 'main', funding: plan.parts };
    __efa.push(entry);
    const mid = __efa.bal();

    const d1 = __efa.draft(entry);
    d1.fundingAmounts = { beauty: 1000, main: 2000 };
    d1.fundingAccounts = ['beauty'];
    const plan2 = api.plan(d1, 3000, entry);
    const editedEntry = Object.assign({}, entry, { amt: 3000, funding: plan2.parts, acc: plan2.parts[0].acc });
    __efa.replace(editedEntry);
    const edited = { bal: __efa.bal(), valid: __efa.valid(editedEntry) };

    __efa.del('x1');
    return { mid, edited, gone: __efa.bal() };
  });
  expect(r.mid).toMatchObject({ main: 8000, beauty: 2000 });
  expect(r.edited.valid).toBe(true);
  expect(r.edited.bal).toMatchObject({ main: 8000, beauty: 4000 });
  expect(r.gone).toMatchObject({ main: 10000, beauty: 5000 });
});

test('мультивалютность: nat в валюте счёта', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const rate = __efa.rateOf('USD');
    const d = {
      type: 'e', acc: 'main', cur: 'RUB', curSet: true,
      fundingAccounts: ['usd'],
      fundingAmounts: { usd: Math.round(5 * rate * 100) / 100 },
      date: __efa.T()
    };
    const plan = api.plan(d, 1000, null);
    const entry = { id: 'fx1', type: 'e', amt: 1000, cat: 'prod', date: __efa.T(), note: 'mix', acc: 'main', funding: plan.parts };
    return {
      missing: plan.missing,
      valid: plan.missing === 0 && __efa.valid(entry),
      usd: plan.parts.find(p => p.acc === 'usd')
    };
  });
  expect(r.missing).toBe(0);
  expect(r.valid).toBe(true);
  expect(r.usd.cur).toBe('USD');
  expect(r.usd.nat).toBeGreaterThan(0);
  expect(r.usd.nat).toBeLessThanOrEqual(10);
});

test('validate: Σ частей vs сумма покупки; явный primary не больше покупки', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const ok = api.validate({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 3000 }, date: __efa.T()
    }, 5000, null);
    const primaryOver = api.validate({
      type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { main: 6000, beauty: 100 }, date: __efa.T()
    }, 5000, null);
    /* Старый баг: probe.amt=Σparts всегда сходился сам с собой. Нужно сравнение с total покупки. */
    const parts = [
      { acc: 'main', amt: 100, nat: 100, cur: 'RUB' },
      { acc: 'beauty', amt: 100, nat: 100, cur: 'RUB' }
    ];
    const partsSum = Math.round(parts.reduce((s, p) => s + p.amt, 0) * 100) / 100;
    const selfConsistent = __efa.valid({ type: 'e', amt: partsSum, acc: 'main', funding: parts });
    const vsPurchase = __efa.valid({ type: 'e', amt: 5000, acc: 'main', funding: parts });
    return {
      ok: ok.ok, rem: ok.plan.primaryRemainder,
      primaryOverOk: primaryOver.ok,
      primaryOverErr: primaryOver.errors,
      selfConsistent, vsPurchase
    };
  });
  expect(r.ok).toBe(true);
  expect(r.rem).toBe(2000);
  expect(r.primaryOverOk).toBe(false);
  expect(r.primaryOverErr.some(e => /основного источника больше покупки/i.test(e))).toBe(true);
  expect(r.selfConsistent).toBe(true);
  expect(r.vsPurchase).toBe(false);
});

test('бэкап и merge сохраняют funding', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const api = __efa.api();
    const d = { type: 'e', acc: 'main', fundingAccounts: ['beauty'], fundingAmounts: { beauty: 3000 }, date: __efa.T() };
    const plan = api.plan(d, 5000, null);
    const entry = { id: 'x1', type: 'e', amt: 5000, cat: 'beauty', date: __efa.T(), note: 'Салон', acc: 'main', funding: plan.parts };
    __efa.push(entry);
    const packed = __efa.pack();
    const restored = __efa.restore();
    const remote = {
      ...entry, note: 'remote', amt: 5000,
      funding: entry.funding.map(p => ({ ...p, amt: 2500, nat: 2500 }))
    };
    const merged = __efa.merge3(entry, { ...entry, note: 'local' }, remote);
    return {
      packedOk: __efa.valid(packed),
      restoredOk: __efa.valid(restored),
      mergedNote: merged.note,
      mergedValid: __efa.valid(merged)
    };
  });
  expect(r.packedOk).toBe(true);
  expect(r.restoredOk).toBe(true);
  expect(r.mergedNote).toBe('local');
  expect(r.mergedValid).toBe(true);
});
