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
    const probe = `window.__VP={read(){return VupsenHost.read()},ask(q){return Vupsen.ask(q)},canon(){var pd=S.simple?null:perDay(),spent=Math.max(0,dayNet(T).v);return {lim:dayLimitNow(),left:homeTodayLeft(pd,spent),spent:spent,bal:balance(),pi:planInfo(),temp:cashGapTempActive()?S.dayLimitTemp:null}},outlook(a){return vupsenPurchaseOutlook(a)},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
  await page.goto('/index.html?vupsen=1');
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('podkopka-v1') || '';
    return raw.includes('planHistRestored') || raw.includes('"simple":true');
  });
  let prev = '';
  for (let i = 0; i < 10; i++) {
    const cur = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
    if (cur === prev) break;
    prev = cur;
    await page.waitForTimeout(50);
  }
  return net;
}

async function freeze(page) {
  return page.evaluate(({ key, yd }) => ({
    profile: localStorage.getItem(key), yd: localStorage.getItem(yd), keys: Object.keys(localStorage).sort()
  }), { key: KEY, yd: YDKEY });
}

async function askSafe(page, phrase) {
  const before = await freeze(page);
  const canon = await page.evaluate(() => window.__VP.canon());
  const ans = await page.evaluate(q => window.__VP.ask(q), phrase);
  expect(await freeze(page)).toEqual(before);
  return { ans, canon };
}

test('разбор суммы и формулировки покупки', async ({ page }) => {
  const net = await open(page, profile());
  const phrases = [
    'Могу купить кольцо за 5к?',
    'Хватит ли на покупку за 5 000 ₽?',
    'Могу купить кольцо за пять тысяч?',
    'Могу купить кольцо за 5000?',
    'Могу купить кольцо за 12 345 ₽?',
    'Могу купить кольцо за 5 тысяч рублей?',
    'Могу купить кольцо за 5 тыс. рублей?'
  ];
  for (const q of phrases) {
    const { ans, canon } = await askSafe(page, q);
    expect(ans.ok, q).toBeTruthy();
    expect(ans.skill, q).toBe('purchase');
    expect(ans.amounts.purchase, q).toBe(q.includes('12 345') ? 12345 : 5000);
    expect(ans.amounts.left, q).toBe(canon.left);
    expect(ans.text, q).toMatch(/пока не могу оценить/);
    expect(ans.text, q).toMatch(/нет даты следующей выплаты/);
  }
  let parsed = await askSafe(page, 'Могу купить кольцо за 500,50 ₽?');
  expect(parsed.ans.ok).toBeTruthy();
  expect(parsed.ans.amounts.purchase).toBe(500.5);
  parsed = await askSafe(page, 'Могу купить кольцо за 8000 ₸?');
  expect(parsed.ans.amounts && parsed.ans.amounts.purchase).not.toBe(8000);
  if (parsed.ans.ok) expect(parsed.ans.amounts.purchase).toBe(1280);
  else expect(parsed.ans.needClarify).toBeTruthy();
  for (const q of [
    'Могу купить кольцо за 1000 или 50 ₽?',
    'Могу купить кольцо за −500 ₽?',
    'Могу купить кольцо за -500 ₽?',
    'Могу купить кольцо за - пять тысяч?',
    'Могу купить кольцо за 5000 NOK?',
    '5000 NOK',
    'Могу купить кольцо через неделю за 5000?',
    'Могу купить кольцо за 5000 в пятницу?',
    'через неделю за 5000',
    'за 5000 в пятницу',
    'Хватит ли через неделю за 5000?',
    'Хватит ли за 5000 в пятницу?'
  ]) {
    const { ans } = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.ok, q).toBeFalsy();
  }
  for (const q of ['5 тысяч рублей', '5 тыс. рублей']) {
    const { ans } = await askSafe(page, q);
    if (ans.ok) expect(ans.amounts.purchase, q).toBe(5000);
    else {
      expect(ans.needClarify, q).toBeTruthy();
      expect(ans.amounts, q).toBeNull();
    }
  }
  const afterLoad = net.length;
  await page.evaluate(() => window.__VP.ask('Могу купить кольцо за 5к?'));
  expect(net.slice(afterLoad)).toEqual([]);
});

test('покупка ниже, ровно и выше доступного лимита; нехватка свободных денег', async ({ page }) => {
  await open(page, profile({ entries: [{ id: 'e1', type: 'e', amt: 400, date: today, cat: 'food', acc: 'main' }] }));
  let r = await askSafe(page, 'Хватит ли на покупку за 1000?');
  expect(r.canon.left).toBe(1600);
  expect(r.ans.amounts.afterLeft).toBe(600);
  expect(r.ans.reasons).not.toContain('over-available');
  r = await askSafe(page, 'Хватит ли на покупку за 1600?');
  expect(r.ans.amounts.afterLeft).toBe(0);
  r = await askSafe(page, 'Что будет, если я потрачу сегодня 10000?');
  expect(r.ans.skill).toBe('purchase');
  expect(r.ans.amounts.purchase).toBe(10000);
  expect(r.ans.reasons).toContain('over-limit');
  expect(r.ans.text).toMatch(/превышает дневной лимит/);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    s.accounts[0].start = 700; s.entries = [];
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askSafe(page, 'Могу купить кольцо за 1000?');
  expect(r.canon.bal).toBe(700);
  expect(r.ans.reasons).toContain('no-funds');
  expect(r.ans.text).toMatch(/не хватает/);
  expect(r.ans.text).not.toMatch(/денег хватит до выплаты/);
});

test('временный и ручной лимит, нулевой и отсутствующий план, возврат', async ({ page }) => {
  await open(page, profile({ dayLimitTemp: { v: 500, from: today, until: '2026-12-28', ordinary: 2000 } }));
  let r = await askSafe(page, 'Могу купить кольцо за 400?');
  expect(r.canon.lim).toBe(500);
  expect(r.ans.amounts.limit).toBe(500);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    delete s.dayLimitTemp; s.dayLimit = 0;
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askSafe(page, 'Хватит ли на покупку за 1000?');
  expect(r.canon.left).toBeNull();
  expect(r.ans.text).toMatch(/план не задан/);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    s.dayLimitTemp = { v: 0, from: '2026-12-25', until: '2026-12-28', ordinary: 2000 };
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askSafe(page, 'Могу купить кольцо за 100?');
  expect(r.canon.left).toBe(0);
  expect(r.canon.lim).toBe(0);
  expect(r.ans.reasons).toContain('over-available');
  expect(r.ans.reasons).toContain('over-limit');
  expect(r.ans.amounts.overLimit).toBe(100);
  expect(r.ans.text).toMatch(/превышает дневной лимит/);
  expect(r.ans.text).not.toMatch(/план не задан/);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('podkopka-v1'));
    delete s.dayLimitTemp; s.dayLimit = 2000;
    s.entries = [
      { id: 'e1', type: 'e', amt: 1000, date: '2026-12-25', cat: 'food', acc: 'main' },
      { id: 'r1', type: 'i', cat: 'refund', amt: 300, for: 'e1', date: '2026-12-25', acc: 'main' }
    ];
    localStorage.setItem('podkopka-v1', JSON.stringify(s));
  });
  await page.reload(); await page.waitForFunction(() => window.__VP);
  r = await askSafe(page, 'Могу купить кольцо за 500?');
  expect(r.canon.spent).toBe(700);
  expect(r.canon.left).toBe(1300);
  expect(r.ans.amounts.left).toBe(1300);
});

test('несколько счетов, частичная ранняя выплата, неизвестный курс, обязательный платёж', async ({ page }) => {
  await open(page, profile({
    simple: false, dayLimit: 500,
    accounts: [
      { id: 'a', type: 'main', name: 'Карта А', start: 5000 },
      { id: 'b', type: 'other', live: true, name: 'Карта Б', start: 2000 },
      { id: 'k', type: 'save', name: 'Копилка', start: 1000 }
    ],
    incomes: [{ id: 'early', name: 'Зарплата А', amt: 2400, day: 5, scheduled: '2026-12-30', sourceYM: '2027-01', acc: 'b' }],
    entries: [{ id: 'receipt', type: 'i', cat: 'salary', amt: 1500, date: today, acc: 'b', iid: 'early', payYm: '2027-01' }],
    recur: [{ id: 'rent', name: 'Аренда', amt: 3000, day: 26, cat: 'rent', acc: 'a' }]
  }), '2026-12-25');
  let r = await askSafe(page, 'Могу купить кольцо за 400?');
  expect(r.canon.bal).toBe(8500);
  expect(r.ans.amounts.left).toBe(r.canon.left);
  // Независимый расчёт: живые счета 8500, аренда 3000 на 26-е, остаток выплаты 900 на 30-е.
  const afterBuy = 8500 - 400;
  const afterRent = afterBuy - 3000;
  const afterRest = afterRent + (2400 - 1500);
  const expectedSafe = Math.max(0, Math.min(afterBuy, afterRent, afterRest));
  expect(afterRent).toBe(5100);
  expect(expectedSafe).toBe(5100);
  // Если ни одна выплата не оставляет денег на жизнь, используем ближайшее
  // подтверждённое расписание (остаток выплаты 30.12), а не условный T+30.
  expect(r.ans.dates.until).toBe('2026-12-29');
  expect(r.ans.amounts.safe).toBe(5100);
  expect(r.ans.amounts.need).toBe(0);
  expect(r.ans.reasons).toContain('forecast-ok');
  expect(r.ans.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 5100));
  expect(r.ans.text).toMatch(/не показывает дефицит/);
  r = await askSafe(page, 'Могу купить кольцо за 6000?');
  const gapAfterRent = 8500 - 6000 - 3000;
  expect(gapAfterRent).toBe(-500);
  expect(r.ans.reasons).toContain('forecast-gap');
  expect(r.ans.dates.gapDate).toBe('2026-12-26');
  expect(r.ans.amounts.need).toBe(500);
  expect(r.ans.amounts.safe).toBe(0);
  expect(r.ans.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 500));
  await open(page, profile({
    simple: false, cur: 'USD', dayLimit: 0, mrate: {},
    incomes: [{
      id: 'job', name: 'EUR job', amt: 1000, day: 25, cur: 'EUR', acc: 'main',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
    }],
    recur: [{ id: 'rent', name: 'EUR rent', amt: 400, day: 5, cat: 'rent', cur: 'EUR', acc: 'main' }]
  }), '2026-12-01');
  await page.evaluate(() => window.__VP.fxMiss());
  r = await askSafe(page, 'Хватит ли на покупку за 50 евро?');
  expect(r.ans.needClarify).toBeTruthy();
  expect(r.ans.amounts).toBeNull();
});

test('неоднозначная сумма, чужая дата и правки первого навыка', async ({ page }) => {
  await open(page, profile({ entries: [{ id: 'e1', type: 'e', amt: 250, date: today, cat: 'food', acc: 'main' }] }));
  for (const q of ['Могу купить кольцо за 1000 или 2000?', 'Могу купить кольцо завтра за 1000?', 'Могу купить кольцо?']) {
    const { ans } = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
  }
  let r = await askSafe(page, 'Почему такой маленький бюджет на день?');
  expect(r.ans.ok).toBeTruthy();
  expect(r.ans.intent).toBe('why-limit');
  r = await askSafe(page, 'Сколько могу потратить?');
  expect(r.ans.needClarify).toBeTruthy();
  expect(r.ans.amounts).toBeNull();
  r = await askSafe(page, 'Сколько я сегодня потратила?');
  expect(r.ans.ok).toBeTruthy();
  expect(r.ans.intent).toBe('spent-today');
  expect(r.ans.amounts.spent).toBe(250);
  expect(r.ans.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 250));
  expect(r.ans.text).not.toMatch(/ещё можно потратить/);
  r = await askSafe(page, 'Что будет, если я потрачу сегодня 10000?');
  expect(r.ans.skill).toBe('purchase');
  r = await askSafe(page, 'Почему я потратила больше лимита вчера?');
  expect(r.ans.needClarify).toBeTruthy();
  expect(r.ans.amounts).toBeNull();
  r = await askSafe(page, 'сколько денег в копилке?');
  expect(r.ans.needClarify).toBeTruthy();
  r = await askSafe(page, 'Хватит ли 5000 на копилку?');
  expect(r.ans.needClarify).toBeTruthy();
  expect(r.ans.skill).toBeNull();
  expect(r.ans.amounts).toBeNull();
});

test('неполный разбор суммы, валюты или даты не выдаёт выдуманный бюджет',async({page})=>{
  await open(page,profile({mrate:{EUR:100}}));
  for(const q of [
    'Могу купить за двадцать тысяч рублей?',
    'Могу купить за одиннадцать тысяч рублей?',
    'Могу купить за двадцать пять тысяч?',
    'Могу купить за двести тысяч ₽?',
    'Могу купить за 2 миллиона рублей?',
    'Могу купить за 1 млн ₽?',
    'Могу купить за 500 белорусских рублей?',
    'Могу купить за 500 турецких лир?',
    'Могу купить за 500 шведских крон?',
    'Могу купить в лирах за 500?',
    'Могу купить в следующем месяце за 5000?',
    'Могу купить за 5000 в мае?',
    'Могу купить за 5000 позже?',
    'Могу купить за 5000 NOK?',
    'Могу купить за 1000 или 1000 ₽?',
    'Могу купить за - пять тысяч?',
    'Могу купить за 500,123 ₽?',
  ]){
    const {ans}=await askSafe(page,q);
    expect(ans.needClarify,q).toBe(true);
    expect(ans.amounts,q).toBeNull();
  }
  for(const [q,n] of [
    ['Могу купить за пять тысяч рублей?',5000],
    ['Могу купить за 1,5 тыс. рублей?',1500],
    ['Могу купить за 5к?',5000],
    ['Могу купить за 500,50 ₽?',500.5],
    ['Могу купить за 12 345 ₽?',12345],
    ['Могу купить за 50 евро?',5000],
    ['Что будет, если я потрачу сегодня 10000?',10000],
  ]){
    const {ans}=await askSafe(page,q);
    expect(ans.ok,q).toBe(true);
    expect(ans.amounts.purchase,q).toBe(n);
  }
});
test('полный режим без расписания не выдаёт T+30 за срок до выплаты',async({page})=>{
  await open(page,profile({simple:false,incomes:[],planHistRestored:1}));
  const {ans}=await askSafe(page,'Могу купить за 400?');
  expect(ans.ok).toBe(true);
  expect(ans.reasons).toContain('no-outlook');
  expect(ans.dates.until).toBeNull();
  expect(ans.text).toContain('нет даты следующей выплаты');
});
