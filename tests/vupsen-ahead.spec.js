const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false, nopet: true, g2L: 1,
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01', planHistRestored: 1, planHistRestoreRev: 5,
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 20000 },
      { id: 'save', name: 'Копилка', type: 'save', start: 3000 }
    ],
    incomes: [{ id: 'job', name: 'Зарплата', amt: 2400, day: 30, acc: 'main' }],
    recur: [
      { id: 'rent', name: 'Аренда', amt: 1000, day: 28, cat: 'rent', acc: 'main' },
      { id: 'phone', name: 'Связь', amt: 200, day: 27, cat: 'conn', acc: 'save' }
    ],
    rules: [{ id: 'pot', name: 'Отложить', amt: 300, day: 30, acc: 'save' }],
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
    const probe = `window.__VP={aheadCalls:0,ask(q){return Vupsen.ask(q)},ahead(){return VupsenHost.ahead()},canon(){var pack=cashGapCollect(sourceForecastDays()),ev=pack.ev,next=null;ev.forEach(function(e){if(e.kind!=='in'||e.date<T||offMain(e)||e.uncertain)return;if(!(+e.amt>0)&&!e.fxGap)return;if(!next||e.date<next)next=e.date});var exp=0;ev.forEach(function(e){if(e.kind==='in'&&e.date===next&&!offMain(e)&&!e.fxGap)exp+=+e.amt||0});var ym=T.slice(0,7),mend=ym+'-'+String(dim(+ym.slice(0,4),+ym.slice(5,7)-1)).padStart(2,'0'),free=0,pot=0;planBillList(ym+'-01',mend,false).forEach(function(o){var a=o.r.acc&&accById(o.r.acc),base=recurBase(o.r);if(a&&!isLive(a))pot+=base;else free+=base});return {next:next,expected:exp,monthFree:free,monthPot:pot,packFx:!!pack.fxGap}},money(n){return money(n)},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};var _ahead=VupsenHost.ahead;VupsenHost.ahead=function(){window.__VP.aheadCalls++;return _ahead()};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
  await page.goto('/index.html?vupsen=1');
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('podkopka-v1') || '';
    return raw.includes('planHistRestored') || raw.includes('"simple":true');
  });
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

test('следующая выплата, платежи до неё и остаток месяца', async ({ page }) => {
  await open(page, profile());
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: salary 2400 on 30.12; free rent 1000; piggy phone 200; rule 300 on payday is not before payout.
  expect(canon.next).toBe('2026-12-30');
  expect(canon.expected).toBe(2400);
  expect(canon.monthFree).toBe(1000);
  expect(canon.monthPot).toBe(200);

  const pay = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(pay.skill).toBe('ahead');
  expect(pay.intent).toBe('next-payout');
  expect(pay.amounts.expected).toBe(2400);
  expect(pay.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 2400));
  expect(pay.text).toMatch(/ожидается/);

  const until = await askSafe(page, 'Какие обязательные платежи до следующей выплаты?');
  expect(until.intent).toBe('bills-until');
  expect(until.amounts.free).toBe(1000);
  expect(until.amounts.pot).toBe(200);
  expect(until.text).toMatch(/свободных денег/);
  expect(until.text).toMatch(/копил/);

  const month = await askSafe(page, 'Сколько осталось оплатить в этом месяце?');
  expect(month.intent).toBe('month-left');
  expect(month.amounts.free).toBe(1000);
  expect(month.amounts.pot).toBe(200);
  expect((await askSafe(page, 'Когда следующая выплата?')).intent).toBe('next-payout');
  expect((await askSafe(page, 'Что меня ждёт по деньгам?')).intent).toBe('overview');
});

test('частичная выплата, оплаченный и пропущенный платёж, перенос даты', async ({ page }) => {
  await open(page, profile({
    incomes: [{ id: 'job', name: 'Зарплата', amt: 2400, day: 5, scheduled: '2026-12-30', sourceYM: '2027-01', acc: 'main' }],
    entries: [
      { id: 'part', type: 'i', cat: 'salary', amt: 1500, date: today, acc: 'main', iid: 'job', payYm: '2027-01' },
      { id: 'paid', type: 'e', cat: 'rent', amt: 1000, date: '2026-12-20', acc: 'main', rid: 'rent' }
    ],
    markSkip: ['r:phone:2026-12']
  }));
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: remaining payout 2400-1500=900; rent paid and phone skipped → month left 0.
  expect(canon.expected).toBe(900);
  expect(canon.monthFree).toBe(0);
  expect(canon.monthPot).toBe(0);

  const pay = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(pay.amounts.expected).toBe(900);
  expect(pay.amounts.received).toBe(1500);
  expect(pay.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 900));
  expect(pay.text).toMatch(/уже получено/);
  expect(pay.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 2400));

  const month = await askSafe(page, 'Сколько осталось оплатить в этом месяце?');
  expect(month.amounts.free).toBe(0);
  expect(month.text).toMatch(/нет/);
});

test('нет курса, нет графика, неоднозначный вопрос и чужие навыки', async ({ page }) => {
  await open(page, profile({
    cur: 'USD', mrate: {},
    incomes: [{
      id: 'job', name: 'EUR job', amt: 1000, day: 30, cur: 'EUR', acc: 'main',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [30], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
    }],
    recur: [{ id: 'rent', name: 'EUR rent', amt: 400, day: 28, cat: 'rent', cur: 'EUR', acc: 'main' }]
  }));
  await page.evaluate(() => window.__VP.fxMiss());
  const fx = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(fx.skill).toBe('ahead');
  expect(fx.reasons).toContain('fx-gap');
  expect(fx.amounts.expected).toBeUndefined();
  expect(fx.text).toMatch(/курс/i);

  await open(page, profile({ simple: true, incomes: [], recur: [] }));
  const none = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(none.reasons).toContain('no-income');
  expect(none.amounts.expected).toBeUndefined();

  await open(page, profile());
  const mix = await askSafe(page, 'Сколько следующая выплата и сколько осталось оплатить в этом месяце?');
  expect(mix.needClarify).toBeTruthy();
  expect(mix.amounts).toBeNull();
  const callsAfterMix = await page.evaluate(() => window.__VP.aheadCalls);
  for (const q of [
    'Сколько осталось оплатить в прошлом месяце?',
    'Сколько осталось оплатить через неделю?',
    'Когда следующая зарплата конкретного работодателя?',
    'Когда следующая зарплата ОТП?',
    'Когда зарплата Эклефт?',
    'Сколько осталось оплатить в следующем месяце?',
    'Какие платежи до пятницы?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.text, q).not.toMatch(/ожидается ещё|осталось оплатить \d|Следующая выплата|До \d/);
  }
  expect(await page.evaluate(() => window.__VP.aheadCalls)).toBe(callsAfterMix);

  expect((await askSafe(page, 'Почему у меня такой лимит?')).intent).toBe('why-limit');
  expect((await askSafe(page, 'Сколько я потратила вчера?')).skill).toBe('spend');
  expect((await askSafe(page, 'Могу купить вещь за 1000?')).skill).toBe('purchase');
  expect((await askSafe(page, 'Сколько у меня в копилке?')).needClarify).toBeTruthy();
});

test('подсказка в чате и профиль не пишется', async ({ page }) => {
  const net = await open(page, profile({ nopet: false, pet: { name: 'Вупсень' } }));
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await expect(page.getByRole('button', { name: 'Когда следующая выплата?' })).toBeVisible();
  const before = await freeze(page);
  const after = net.length;
  await askSafe(page, 'Когда следующая выплата?');
  expect(net.slice(after)).toEqual([]);
  expect(await freeze(page)).toEqual(before);
});

test('ближайшая allSave-выплата не пропускается, неизвестный курс не перескакивает', async ({ page }) => {
  await open(page, profile({
    incomes: [
      { id: 'adv', name: 'Аванс', amt: 1000, day: 5, scheduled: '2027-01-05', sourceYM: '2027-01', acc: 'main' },
      { id: 'job', name: 'Зарплата', amt: 2000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' }
    ],
    payoutPrefs: { 'day:5': { mode: 'all', allRest: 'save' } },
    recur: [], rules: []
  }));
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: 5 Jan allSave 1000, then 10 Jan life 2000 → next receipt is 5 Jan / 1000.
  expect(canon.next).toBe('2027-01-05');
  expect(canon.expected).toBe(1000);
  const pay = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(pay.amounts.expected).toBe(1000);
  expect(pay.dates.next).toBe('2027-01-05');
  expect(pay.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 1000));
  expect(pay.text).toMatch(/копил/);
  expect(pay.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 2000));

  await open(page, profile({
    cur: 'RUB', mrate: {},
    incomes: [
      {
        id: 'eur', name: 'EUR job', amt: 1000, day: 5, cur: 'EUR', acc: 'main',
        source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [5], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
      },
      { id: 'job', name: 'Зарплата', amt: 2000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' }
    ],
    recur: [], rules: []
  }));
  await page.evaluate(() => window.__VP.fxMiss());
  const fxCanon = await page.evaluate(() => window.__VP.canon());
  expect(fxCanon.next).toBe('2027-01-05');
  const fx = await askSafe(page, 'Когда следующая выплата и сколько ожидается?');
  expect(fx.reasons).toContain('fx-gap');
  expect(fx.dates.next).toBe('2027-01-05');
  expect(fx.amounts.expected).toBeUndefined();
  expect(fx.text).toMatch(/курс/i);
  expect(fx.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 2000));
});

test('пополнение копилки не смешивается с оплатой из копилки', async ({ page }) => {
  await open(page, profile({
    rules: [{ id: 'pot', name: 'Отложить', amt: 300, day: 28, acc: 'save' }]
  }));
  const host = await page.evaluate(() => window.__VP.ahead());
  // Independent: free rent 1000; piggy bill 200; top-up 300 is not a piggy payment of 500.
  expect(host.freeSum).toBe(1000);
  expect(host.potSum).toBe(200);
  expect(host.topSum).toBe(300);
  const until = await askSafe(page, 'Какие обязательные платежи до следующей выплаты?');
  expect(until.amounts.free).toBe(1000);
  expect(until.amounts.pot).toBe(200);
  expect(until.amounts.top).toBe(300);
  expect(until.text).toMatch(/из копилок/i);
  expect(until.text).toMatch(/пополнен/i);
  expect(until.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 500));
});
