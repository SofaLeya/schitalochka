const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, nopet: true, g2L: 1,
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01',
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 8000 },
      { id: 'sav', name: 'Накопления', type: 'save', start: 3500, goal: 10000 },
      { id: 'vac', name: 'Отпуск', type: 'save', start: 12000, goal: 12000 },
      { id: 'nogoal', name: 'Подушка', type: 'save', start: 800 },
      { id: 'sub', name: 'Подписки', type: 'save', start: 400 },
      { id: 'vpn', name: 'VPN', type: 'save', start: 200, goal: 1500 }
    ],
    incomes: [{ id: 'pay', name: 'Зарплата', amt: 50000, day: 10 }],
    recur: [{ id: 'vpn-bill', name: 'VPN', amt: 900, day: 5, cat: 'sub', acc: 'vpn', every: 1 }],
    rules: [
      { id: 'r-sub', name: 'Подписки', amt: 300, day: 10, acc: 'sub' },
      { id: 'r-vpn', name: 'VPN', amt: 250, day: 10, acc: 'vpn' }
    ],
    entries: [], carry: [], skips: [], ruleZero: {},
    ...extra
  };
}

async function open(page, state, day = today) {
  const net = [];
  await page.clock.setFixedTime(new Date(day + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => { net.push(r.request().url()); return r.abort(); });
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__VP={read(){return VupsenHost.read()},ask(q){return Vupsen.ask(q)},money(n){return money(n)},mon(n,c){return mon(n,c)},pig(name){return (VupsenHost.read().piggies||[]).find(p=>p.name===name)},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
  await page.goto('/index.html?vupsen=1');
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  return net;
}

async function freeze(page) {
  return page.evaluate(({ key, yd }) => ({
    profile: localStorage.getItem(key), yd: localStorage.getItem(yd), keys: Object.keys(localStorage).sort()
  }), { key: KEY, yd: YDKEY });
}

async function askSafe(page, phrase) {
  const before = await freeze(page);
  const ans = await page.evaluate(q => window.__VP.ask(q), phrase);
  expect(await freeze(page)).toEqual(before);
  return ans;
}

test('копилки: баланс, цель, пополнение, отложить, без плана', async ({ page }) => {
  const net = await open(page, profile());
  const sav = await page.evaluate(() => window.__VP.pig('Накопления'));
  let ans = await askSafe(page, 'Сколько у меня в копилке Накопления?');
  expect(ans.ok).toBeTruthy();
  expect(ans.skill).toBe('piggies');
  expect(ans.intent).toBe('balance');
  expect(ans.amounts.balance).toBe(sav.balance);
  expect(ans.text).toContain(sav.balText);
  expect(ans.text).toContain(sav.goalText);

  ans = await askSafe(page, 'Сколько не хватает на отпуск?');
  expect(ans.reasons).toContain('goal-reached');
  expect(ans.amounts.goalLeft).toBe(0);

  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  const sub = await page.evaluate(() => window.__VP.pig('Подписки'));
  expect(sub.nextTopup).toBeTruthy();
  expect(ans.dates.next).toBe(sub.nextTopup.date);
  expect(ans.text).toContain(await page.evaluate(d => VupsenHost.dateLabel(d), sub.nextTopup.date));

  ans = await askSafe(page, 'Сколько нужно отложить в копилку VPN?');
  const vpn = await page.evaluate(() => window.__VP.pig('VPN'));
  expect(ans.amounts.monthly).toBe(vpn.monthly);
  expect(ans.text).toContain(vpn.monthlyText);
  ans = await askSafe(page, 'Сколько у меня в копилке VPN?');
  expect(ans.text).toMatch(/обязательство/);
  expect(vpn.bill).toBeTruthy();

  ans = await askSafe(page, 'Сколько нужно отложить в копилку Подушка?');
  expect(ans.reasons).toContain('no-plan');
  expect(ans.text).toMatch(/не выдумываю/);

  const afterLoad = net.length;
  await page.evaluate(() => window.__VP.ask('Сколько у меня в копилке Накопления?'));
  expect(net.slice(afterLoad)).toEqual([]);
});

test('копилки: неоднозначность, неизвестное имя, валюта и лимит не ломаются', async ({ page }) => {
  await open(page, profile({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 8000 },
      { id: 'a', name: 'Отпуск', type: 'save', start: 1000, goal: 5000 },
      { id: 'b', name: 'Отпуск море', type: 'save', start: 2000, goal: 8000 },
      { id: 'e', name: 'Еврокопилка', type: 'save', start: 10, cur: 'EUR', goal: 50 }
    ],
    mrate: { EUR: 100 }, rules: [], recur: [], incomes: []
  }));
  let ans = await askSafe(page, 'Сколько не хватает на отпуск?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();
  expect(ans.text).toMatch(/Отпуск/);
  expect(ans.text).toMatch(/Отпуск море/);

  ans = await askSafe(page, 'Сколько у меня в копилке Космос?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();

  ans = await askSafe(page, 'сколько денег в копилке?');
  expect(ans.needClarify).toBeTruthy();

  ans = await askSafe(page, 'Сколько у меня в копилке Еврокопилка?');
  const eur = await page.evaluate(() => window.__VP.pig('Еврокопилка'));
  expect(ans.ok).toBeTruthy();
  expect(ans.text).toContain(eur.balText);
  expect(eur.cur).toBe('EUR');
  expect(ans.amounts.balance).toBe(10);

  await page.evaluate(() => window.__VP.fxMiss());
  ans = await askSafe(page, 'Сколько у меня в копилке Еврокопилка?');
  expect(ans.ok).toBeTruthy();
  expect(ans.text).toMatch(/Курс валюты неизвестен/);
  expect(ans.text).not.toMatch(/≈/);

  ans = await askSafe(page, 'Почему у меня такой лимит?');
  expect(ans.skill).toBe('day-limit');
  ans = await askSafe(page, 'Могу купить кольцо за 5к?');
  expect(ans.skill).toBe('purchase');
  ans = await askSafe(page, 'Хватит ли 5000 на копилку?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.skill).toBeNull();
});
