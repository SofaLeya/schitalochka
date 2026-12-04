/**
 * День зарплаты: безопасный излишек для «Отложить», а не весь balanceBefore.
 */
const { test, expect } = require('@playwright/test');

const MARKER = '})();\n/* Новая версия на сайте:';

async function open(page, data) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const res = await route.fetch();
    const html = await res.text();
    if (!html.includes(MARKER)) throw new Error('probe marker missing');
    const probe = `window.__pps = {
      snap(){return {T:T, free:Math.floor(balance()), before:Math.floor(balanceBefore(T)), spare:payPraiseSpare(), tip:payPraise(), earm:payDayEarmarkedLive(T), isPay:isPayDay(T)}},
      setNote(st){S.payNote={d:T,st:st};saveLocal()},
      burn(n){S.entries.push({id:'burn',type:'e',amt:n,cat:'prod',date:T,note:'burn',acc:'main'});saveLocal()}
    };\n`;
    await route.fulfill({ response: res, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, { key: 'podkopka-v1', data });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__pps && window.__schOk);
}

function todayIso() {
  const t = new Date();
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}

test('allSave-зарплата: излишек ≤ 0, tip скрыт (не balanceBefore)', async ({ page }) => {
  const T = todayIso();
  const day = +T.slice(8);
  await open(page, {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    cur: 'RUB', dayLimit: 5000, planFrom: T.slice(0, 7) + '-01',
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 12649 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    payDays: [day, 10],
    payAllSave: { [day]: 'rules' },
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 50000, day, acc: 'main' }],
    rules: [{ id: 'r1', name: 'В подушку', amt: 50000, day, acc: 'pig' }],
    entries: [
      { id: 'e1', type: 'i', amt: 50000, cat: 'salary', date: T, note: 'Зарплата', acc: 'main', iid: 'sal', payYm: T.slice(0, 7) }
    ],
    recur: []
  });

  const probe = await page.evaluate(() => window.__pps.snap());
  expect(probe.isPay).toBe(true);
  expect(probe.earm).toBeGreaterThan(0);
  // Старый баг: balanceBefore предлагали целиком (часто > свободных после жизни).
  expect(probe.spare).toBeLessThanOrEqual(0);
  expect(probe.tip).toBeNull();
  expect(probe.spare).toBeLessThan(probe.before);
  await expect(page.locator('[data-a=payPut]')).toHaveCount(0);
});

test('есть запас — tip равен свежему spare; после сжигания пересчёт', async ({ page }) => {
  const T = todayIso();
  const day = +T.slice(8);
  await open(page, {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    cur: 'RUB', dayLimit: 200, planFrom: T.slice(0, 7) + '-01',
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 30000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 100 }
    ],
    payDays: [day],
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 10000, day, acc: 'main' }],
    rules: [{ id: 'r1', name: 'В подушку', amt: 2000, day, acc: 'pig' }],
    entries: [
      { id: 'e1', type: 'e', amt: 100, cat: 'prod', date: T, note: 'хлеб', acc: 'main' }
    ],
    recur: []
  });

  const first = await page.evaluate(() => window.__pps.snap());
  expect(first.spare).toBeGreaterThan(0);
  expect(first.tip.left).toBe(first.spare);

  await page.evaluate(n => window.__pps.burn(n), Math.max(0, first.spare - 40));
  const after = await page.evaluate(() => window.__pps.snap());
  expect(after.spare).toBeLessThanOrEqual(40);
  if (after.spare < 1) expect(after.tip).toBeNull();
  else expect(after.tip.left).toBe(after.spare);
});

test('после Пропустить / Отложить повторно не предлагаем', async ({ page }) => {
  const T = todayIso();
  const day = +T.slice(8);
  await open(page, {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
    cur: 'RUB', dayLimit: 50, planFrom: T.slice(0, 7) + '-01',
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 20000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    payDays: [day],
    entries: [{ id: 'e1', type: 'e', amt: 10, cat: 'prod', date: T, note: 'x', acc: 'main' }],
    incomes: [], rules: [], recur: []
  });

  expect((await page.evaluate(() => window.__pps.snap())).tip).not.toBeNull();
  await page.evaluate(() => window.__pps.setNote('skip'));
  expect((await page.evaluate(() => window.__pps.snap())).tip).toBeNull();
  await page.evaluate(() => window.__pps.setNote('put'));
  expect((await page.evaluate(() => window.__pps.snap())).tip).toBeNull();
});

test('ожидаемый доход не раздувает излишек', async ({ page }) => {
  const T = todayIso();
  const day = +T.slice(8);
  await open(page, {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    cur: 'RUB', dayLimit: 1000, planFrom: T.slice(0, 7) + '-01',
    accounts: [{ id: 'main', name: 'Основная', type: 'main', start: 3000 }],
    payDays: [day],
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 80000, day, acc: 'main' }],
    entries: [{ id: 'e1', type: 'e', amt: 50, cat: 'prod', date: T, note: 'x', acc: 'main' }],
    rules: [], recur: []
  });

  const r = await page.evaluate(() => window.__pps.snap());
  expect(r.spare).toBeLessThanOrEqual(r.free);
  expect(r.spare).toBeLessThan(80000);
});
