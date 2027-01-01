const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, nopet: true, g2L: 1,
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 8000 }],
    incomes: [], recur: [], rules: [], entries: [], carry: [], skips: [], ruleZero: {},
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
    const probe = `window.__VP={read(){return VupsenHost.read()},ask(q){return Vupsen.ask(q)},canon(){var pd=S.simple?null:perDay(),spent=Math.max(0,dayNet(T).v);return {lim:dayLimitNow(),left:homeTodayLeft(pd,spent),spent:spent,bal:balance(),pi:planInfo(),temp:cashGapTempActive()?S.dayLimitTemp:null,today:T}},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
  await page.goto('/index.html?vupsen=1');
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  return net;
}

async function freeze(page) {
  return page.evaluate(({ key, yd }) => ({
    profile: localStorage.getItem(key),
    yd: localStorage.getItem(yd),
    keys: Object.keys(localStorage).sort()
  }), { key: KEY, yd: YDKEY });
}

async function askCanon(page, phrase) {
  const before = await freeze(page);
  const canon = await page.evaluate(() => window.__VP.canon());
  const snap = await page.evaluate(() => window.__VP.read());
  const ans = await page.evaluate(q => window.__VP.ask(q), phrase);
  const after = await freeze(page);
  expect(after).toEqual(before);
  expect(snap.limit).toBe(canon.lim);
  expect(snap.left).toBe(canon.left);
  expect(snap.spent).toBe(canon.spent);
  expect(snap.balance).toBe(canon.bal);
  return { ans, canon, snap };
}

test('навык лимита: ручной план, регистр, опечатки и неизвестный вопрос', async ({ page }) => {
  const net = await open(page, profile());
  const a = await askCanon(page, 'Почему у меня такой лимит?');
  expect(a.ans.ok).toBeTruthy();
  expect(a.ans.intent).toBe('why-limit');
  expect(a.ans.amounts.limit).toBe(2000);
  expect(a.ans.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 2000));
  const b = await askCanon(page, 'СКОЛЬКО МОГУ ПОТРАТИТЬ СЕГОДНЯ');
  expect(b.ans.intent).toBe('spend-today');
  expect(b.ans.amounts.left).toBe(a.canon.left);
  const c = await askCanon(page, 'пачему такой лимит');
  expect(c.ans.ok).toBeTruthy();
  expect(c.ans.amounts.limit).toBe(2000);
  const d = await askCanon(page, 'какая погода на марсе');
  expect(d.ans.needClarify).toBeTruthy();
  expect(d.ans.amounts).toBeNull();
  const afterLoad = net.length;
  await page.evaluate(() => window.__VP.ask('Почему у меня такой лимит?'));
  expect(net.slice(afterLoad)).toEqual([]);
  await expect(page.getByRole('region', { name: 'Помощник, техническое демо' })).toBeVisible();
});

test('чужие и неоднозначные вопросы не получают суммы дневного лимита', async ({ page }) => {
  await open(page, profile());
  const unsupported = [
    'сколько денег в копилке?',
    'сколько осталось до зарплаты?',
    'сколько будет 2 плюс 2?'
  ];
  for (const q of unsupported) {
    const { ans } = await askCanon(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.ok, q).toBeFalsy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.intent, q).toBeNull();
  }
  const monthSpend = await askCanon(page, 'сколько денег я потратила за месяц?');
  expect(monthSpend.ans.skill).toBe('spend');
  expect(monthSpend.ans.intent).toBe('spent-month');
  const positives = [
    ['Почему у меня такой лимит?', 'why-limit'],
    ['Сколько могу потратить сегодня?', 'spend-today'],
    ['До какого числа временный лимит?', 'temp-until'],
    ['Почему сегодня доступно 0?', 'why-zero'],
    ['пачему такой лимит', 'why-limit'],
    ['скока могу потратить сегодня', 'spend-today'],
    ['СКОЛЬКО МОЖНО ПОТРАТИТЬ СЕГОДНЯ', 'spend-today'],
    ['Почему такой маленький бюджет на день?', 'why-limit']
  ];
  for (const [q, intent] of positives) {
    const { ans } = await askCanon(page, q);
    expect(ans.ok, q).toBeTruthy();
    expect(ans.needClarify, q).toBeFalsy();
    expect(ans.intent, q).toBe(intent);
    expect(ans.amounts, q).toBeTruthy();
  }
});

test('автоматический план совпадает с planInfo и главной', async ({ page }) => {
  await open(page, profile({
    simple: false, dayLimit: 0,
    incomes: [{ id: 'pay', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2026-12-10', sourceYM: '2026-12', acc: 'main' }],
    entries: [{ id: 'got', type: 'i', amt: 40000, date: '2026-12-10', acc: 'main', iid: 'pay', payYm: '2026-12', cat: 'salary' }],
    recur: [{ id: 'rent', name: 'Аренда', amt: 10000, day: 15, cat: 'rent', acc: 'main' }]
  }), '2026-12-20');
  const { ans, canon } = await askCanon(page, 'почему такой лимит');
  expect(canon.pi.src).toBe('full');
  expect(ans.amounts.limit).toBe(canon.pi.v);
  expect(ans.amounts.left).toBe(canon.left);
  await expect(page.getByRole('button', { name: /На сегодня/ })).toContainText(await page.evaluate(v => window.VupsenHost.money(v), canon.left));
});

test('временный лимит, срок и ноль как ограничение', async ({ page }) => {
  await open(page, profile({
    dayLimitTemp: { v: 500, from: today, until: '2026-12-28', ordinary: 2000 }
  }));
  const why = await askCanon(page, 'Почему у меня такой лимит?');
  expect(why.ans.amounts.limit).toBe(500);
  expect(why.ans.dates.tempUntil).toBe('2026-12-28');
  expect(why.ans.text).toMatch(/временн/i);
  const until = await askCanon(page, 'до какого числа временный лимит');
  expect(until.ans.intent).toBe('temp-until');
  expect(until.ans.text).toContain(await page.evaluate(() => window.VupsenHost.dateLabel('2026-12-28')));
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    s.dayLimitTemp = { v: 0, from: '2026-12-25', until: '2026-12-28', ordinary: 2000 };
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForFunction(() => window.__VP);
  const zero = await askCanon(page, 'Почему сегодня доступно 0?');
  expect(zero.canon.left).toBe(0);
  expect(zero.ans.amounts.left).toBe(0);
  expect(zero.ans.text).toMatch(/временный лимит равен 0/);
});

test('истёкший временный лимит возвращает обычный план и не выдумывает срок', async ({ page }) => {
  await open(page, profile({
    dayLimitTemp: { v: 400, from: '2026-12-20', until: '2026-12-24', ordinary: 2000 }
  }));
  const { ans, canon } = await askCanon(page, 'до какого числа временный лимит?');
  expect(canon.temp).toBeNull();
  expect(canon.lim).toBe(2000);
  expect(ans.reasons).toContain('no-temp');
  expect(ans.dates.tempUntil).toBeNull();
  expect(ans.text).not.toMatch(/24 декабря/);
});

test('недотрата, перерасход, возврат и отличие нуля от отсутствия плана', async ({ page }) => {
  await open(page, profile({
    entries: [{ id: 'e1', type: 'e', amt: 400, date: today, cat: 'food', acc: 'main' }]
  }));
  let r = await askCanon(page, 'сколько могу потратить сегодня?');
  expect(r.canon.spent).toBe(400);
  expect(r.canon.left).toBe(1600);
  expect(r.ans.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 1600));
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    s.entries = [{ id: 'e1', type: 'e', amt: 2500, date: '2026-12-25', cat: 'food', acc: 'main' }];
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askCanon(page, 'почему сегодня доступно 0');
  expect(r.canon.left).toBe(0);
  expect(r.ans.reasons.join(' ')).toMatch(/overspend|spent-all/);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    s.entries = [
      { id: 'e1', type: 'e', amt: 1000, date: '2026-12-25', cat: 'food', acc: 'main' },
      { id: 'r1', type: 'i', cat: 'refund', amt: 300, for: 'e1', date: '2026-12-25', acc: 'main' }
    ];
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askCanon(page, 'сколько можно потратить сегодня');
  expect(r.canon.spent).toBe(700);
  expect(r.canon.left).toBe(1300);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    delete s.dayLimit; s.entries = [];
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  const none = await askCanon(page, 'почему сегодня доступно 0?');
  expect(none.canon.left).toBeNull();
  expect(none.ans.reasons).toContain('no-plan');
  expect(none.ans.text).toMatch(/план не задан/);
  expect(none.ans.text).not.toMatch(/доступно 0/);
});

test('частичная ранняя выплата и несколько счетов не меняют канон', async ({ page }) => {
  await open(page, profile({
    simple: false, dayLimit: 500,
    accounts: [
      { id: 'a', type: 'main', name: 'Карта А', start: 5000 },
      { id: 'b', type: 'other', live: true, name: 'Карта Б', start: 2000 },
      { id: 'k', type: 'save', name: 'Копилка', start: 1000 }
    ],
    incomes: [{ id: 'early', name: 'Зарплата А', amt: 2400, day: 5, scheduled: '2026-12-30', sourceYM: '2027-01', acc: 'b' }],
    entries: [{ id: 'receipt', type: 'i', cat: 'salary', amt: 1500, date: today, acc: 'b', iid: 'early', payYm: '2027-01' }]
  }), '2026-12-29');
  const { ans, canon, snap } = await askCanon(page, 'Сколько могу потратить сегодня?');
  expect(snap.accounts.length).toBe(2);
  expect(canon.bal).toBe(8500);
  expect(ans.amounts.left).toBe(canon.left);
  expect(ans.amounts.balance).toBe(8500);
  await expect(page.getByRole('button', { name: /На сегодня/ })).toContainText(await page.evaluate(v => window.VupsenHost.money(v), canon.left));
});

test('неизвестный курс: лимит 0 и объяснение без выдуманной суммы', async ({ page }) => {
  await open(page, profile({
    simple: false, cur: 'USD', dayLimit: 0, mrate: {},
    incomes: [{
      id: 'job', name: 'EUR job', amt: 1000, day: 25, cur: 'EUR', acc: 'main',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
    }],
    recur: [{ id: 'rent', name: 'EUR rent', amt: 400, day: 5, cat: 'rent', cur: 'EUR', acc: 'main' }]
  }), '2026-12-01');
  await page.evaluate(() => window.__VP.fxMiss());
  const { ans, canon } = await askCanon(page, 'Почему у меня такой лимит?');
  expect(canon.pi.fxGap).toBeTruthy();
  expect(canon.lim).toBe(0);
  expect(ans.reasons).toContain('fx-gap');
  expect(ans.text).toMatch(/курса/);
});
