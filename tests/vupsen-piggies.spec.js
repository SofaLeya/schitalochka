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
    const probe = `window.__VP={read(){return VupsenHost.read()},ask(q){return Vupsen.ask(q)},money(n){return money(n)},mon(n,c){return mon(n,c)},pig(name){return (VupsenHost.piggies()||[]).find(p=>p.name===name)},pay(ym,day){return payDate(ym,day)},remaining(id,ym){return ruleRemaining(S.rules.find(r=>r.id===id),ym)},pending(id,ym){return pendingPayouts().filter(p=>p.ym===ym).flatMap(p=>p.rules.filter(r=>r.id===id).map(r=>[p.occ,r.amt]))},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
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
  let ans = await askSafe(page, 'Сколько у меня в копилке Накопления?');
  expect(ans.ok).toBeTruthy();
  expect(ans.skill).toBe('piggies');
  expect(ans.intent).toBe('balance');
  expect(ans.amounts.balance).toBe(3500);
  expect(ans.text).toContain(await page.evaluate(() => window.__VP.mon(3500, 'RUB')));
  expect(ans.text).toContain(await page.evaluate(() => window.__VP.mon(10000, 'RUB')));

  ans = await askSafe(page, 'Сколько не хватает на отпуск?');
  expect(ans.reasons).toContain('goal-reached');
  expect(ans.amounts.goalLeft).toBe(0);

  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  const shifted = await page.evaluate(() => window.__VP.pay('2027-01', 10));
  expect(shifted).toBe('2026-12-30');
  expect(ans.dates.next).toBe(shifted);
  expect(ans.amounts.nextAmt).toBe(300);
  expect(ans.text).toContain(await page.evaluate(d => VupsenHost.dateLabel(d), shifted));
  expect(ans.dates.next).not.toBe('2027-01-10');

  ans = await askSafe(page, 'Сколько нужно отложить в копилку VPN?');
  expect(ans.amounts.monthly).toBe(250);
  expect(ans.text).toContain(await page.evaluate(() => window.__VP.money(250)));
  ans = await askSafe(page, 'Сколько у меня в копилке VPN?');
  expect(ans.text).toMatch(/обязательство/);
  expect(ans.text).toMatch(/RUB/);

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

  ans = await askSafe(page, 'Сколько у меня в копилке Отпуск море?');
  expect(ans.ok).toBeTruthy();
  expect(ans.amounts.balance).toBe(2000);
  expect(ans.piggy.name).toBe('Отпуск море');

  ans = await askSafe(page, 'Сколько у меня в копилке Отпуск?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();
  expect(ans.text).toMatch(/Отпуск/);
  expect(ans.text).toMatch(/Отпуск море/);

  ans = await askSafe(page, 'Сколько у меня в копилках Отпуск и Отпуск море?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();

  ans = await askSafe(page, 'Сколько у меня в копилках Отпуск море и Отпуск?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();

  ans = await askSafe(page, 'Сколько у меня в копилке Космос?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();

  ans = await askSafe(page, 'сколько денег в копилке?');
  expect(ans.needClarify).toBeTruthy();

  ans = await askSafe(page, 'Сколько у меня в копилке Еврокопилка?');
  expect(ans.ok).toBeTruthy();
  expect(ans.text).toContain(await page.evaluate(() => window.__VP.mon(10, 'EUR')));
  expect(ans.piggy.cur).toBe('EUR');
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

test('копилки: границы имени, валютный дефицит, раскладка и ленивое чтение', async ({ page }) => {
  const net = await open(page, profile({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 8000 },
      { id: 'ii', name: 'ИИ', type: 'save', start: 700 },
      { id: 'fee', name: 'Комиссии', type: 'save', start: 1500 },
      { id: 'eur', name: 'Еврокопилка', type: 'save', start: 10, cur: 'EUR' },
      { id: 'near', name: 'Близко', type: 'save', start: 9800, goal: 10000 },
      { id: 'sub', name: 'Подписки', type: 'save', start: 400 }
    ],
    mrate: { EUR: 100 },
    incomes: [{ id: 'pay', name: 'Зарплата', amt: 50000, day: 10 }],
    recur: [{ id: 'eur-bill', name: 'Отель', amt: 900, day: 5, cat: 'sub', acc: 'eur', every: 1 }],
    rules: [
      { id: 'r-a', name: 'Подписки А', amt: 100, day: 10, acc: 'sub' },
      { id: 'r-b', name: 'Подписки Б', amt: 150, day: 10, acc: 'sub' },
      { id: 'r-near', name: 'Близко', amt: 500, day: 10, acc: 'near', stop: true }
    ]
  }));

  let ans = await askSafe(page, 'Сколько у меня в копилке Комиссии?');
  expect(ans.ok).toBeTruthy();
  expect(ans.amounts.balance).toBe(1500);
  expect(ans.piggy.name).toBe('Комиссии');
  expect(ans.text).not.toMatch(/700/);

  ans = await askSafe(page, 'Сколько у меня в копилке ИИ?');
  expect(ans.amounts.balance).toBe(700);
  expect(ans.piggy.name).toBe('ИИ');

  ans = await askSafe(page, 'Сколько у меня в копилке Нет такой?');
  expect(ans.needClarify).toBeTruthy();
  expect(ans.amounts).toBeNull();

  ans = await askSafe(page, 'Сколько у меня в копилке Еврокопилка?');
  expect(ans.ok).toBeTruthy();
  expect(ans.text).toMatch(/900/);
  expect(ans.text).toMatch(/RUB/);
  expect(ans.text).toMatch(/EUR/);
  expect(ans.text).toMatch(/хватает/);
  expect(ans.text).not.toMatch(/890/);
  expect(ans.amounts.bill).toBe(900);

  const shifted = await page.evaluate(() => window.__VP.pay('2027-01', 10));
  expect(shifted).toBe('2026-12-30');
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  expect(ans.dates.next).toBe(shifted);
  expect(ans.amounts.nextAmt).toBe(250);

  ans = await askSafe(page, 'Когда следующее пополнение копилки Близко?');
  expect(ans.dates.next).toBe(shifted);
  expect(ans.amounts.nextAmt).toBe(200);

  await page.evaluate(() => window.__VP.fxMiss());
  ans = await askSafe(page, 'Сколько нужно отложить в копилку Еврокопилка?');
  expect(ans.ok).toBeTruthy();
  expect(ans.text).toMatch(/курс неизвестен/i);
  expect(ans.text).not.toMatch(/не хватает/);
  expect(ans.amounts.nextAmt == null || ans.amounts.bill === 900).toBeTruthy();

  await page.evaluate(() => {
    window.__pig = 0; window.__reads = 0;
    const op = VupsenHost.piggies, or = VupsenHost.read;
    VupsenHost.piggies = function () { window.__pig++; return op(); };
    VupsenHost.read = function () { window.__reads++; return or(); };
  });
  ans = await askSafe(page, 'Почему у меня такой лимит?');
  expect(ans.skill).toBe('day-limit');
  ans = await askSafe(page, 'Могу купить кольцо за 5к?');
  expect(ans.skill).toBe('purchase');
  expect(await page.evaluate(() => ({ pig: window.__pig, reads: window.__reads }))).toEqual({ pig: 0, reads: 2 });

  ans = await askSafe(page, 'Сколько у меня в копилке Подписки?');
  expect(ans.skill).toBe('piggies');
  const lazy = await page.evaluate(() => ({ pig: window.__pig, reads: window.__reads }));
  expect(lazy.pig).toBe(1);
  expect(lazy.reads).toBe(3);

  const afterLoad = net.length;
  await page.evaluate(() => window.__VP.ask('Сколько у меня в копилке Комиссии?'));
  expect(net.slice(afterLoad)).toEqual([]);
});

test('копилки: пропуск, раннее получение, выполненная раскладка, нет выплаты', async ({ page }) => {
  await open(page, profile({
    skips: ['10|2027-01']
  }));
  let ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  const feb = await page.evaluate(() => window.__VP.pay('2027-02', 10));
  expect(feb).toBe('2027-02-10');
  expect(ans.dates.next).toBe(feb);
  expect(ans.amounts.nextAmt).toBe(300);

  await open(page, profile({
    entries: [{ id: 'inc-early', type: 'i', amt: 50000, date: today, cat: 'salary', acc: 'main', iid: 'pay', payYm: '2027-01' }]
  }));
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  expect(ans.dates.next).toBe(today);
  expect(ans.amounts.nextAmt).toBe(300);

  await open(page, profile({
    entries: [{ id: 'tr-sub', type: 't', amt: 300, date: today, from: 'main', to: 'sub', rule: 'r-sub', payYm: '2027-01' }]
  }));
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  expect(ans.dates.next).toBe(feb);
  expect(ans.amounts.nextAmt).toBe(300);

  await open(page, profile({
    entries: [{ id: 'tr-part', type: 't', amt: 100, date: today, from: 'main', to: 'sub', rule: 'r-sub', payYm: '2027-01' }]
  }));
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  // Частичный ручной взнос не закрывает январское правило: остаток 200
  // привязан к перенесённой выплате 30 декабря, полная 300 — в феврале.
  expect(ans.dates.next).toBe('2026-12-30');
  expect(ans.amounts.nextAmt).toBe(200);
  expect(await page.evaluate(()=>window.__VP.remaining('r-sub','2027-01'))).toBe(200);

  // With the corresponding January salary received early, the remaining
  // contribution becomes actionable today and exactly matches «Разложить».
  await open(page, profile({ entries: [
    { id: 'tr-part', type: 't', amt: 100, date: today, from: 'main', to: 'sub', rule: 'r-sub', payYm: '2027-01' },
    { id: 'inc-early', type: 'i', amt: 50000, date: today, cat: 'salary', acc: 'main', iid: 'pay', payYm: '2027-01' }
  ] }));
  expect(await page.evaluate(()=>window.__VP.pending('r-sub','2027-01'))).toEqual([['pay@2027-01#10',200]]);
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  expect(ans.dates.next).toBe(today);
  expect(ans.amounts.nextAmt).toBe(200);

  await open(page, profile({ incomes: [] }));
  ans = await askSafe(page, 'Когда следующее пополнение копилки Подписки?');
  expect(ans.ok).toBeTruthy();
  expect(ans.dates.next).toBeNull();
  expect(ans.reasons).toContain('no-plan');
  expect(ans.text).toMatch(/достоверного следующего пополнения/);
});

test('чат: подсказка про копилки', async ({ page }) => {
  await open(page, profile({ nopet: false, pet: { name: 'Вупсень' } }));
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await expect(page.getByRole('button', { name: 'Сколько у меня в копилке?' })).toBeVisible();
  await expect(page.getByText('ответить про копилки')).toBeVisible();
});
