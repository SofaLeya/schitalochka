const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, nopet: true, g2L: 1,
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 20000 }, { id: 'save', name: 'Копилка', type: 'save', start: 0 }],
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
    const probe = `window.__VP={ask(q){return Vupsen.ask(q)},spend(){return VupsenHost.spend()},canon(){var ym=T.slice(0,7),me=actualMonthEntries(ym),dnum=parseInt(T.slice(8),10);return {today:T,day:dayNet(T),yest:dayNet(iso(addDays(parse(T),-1))),monthLife:lifeNet(me),monthAll:sumNet(me,refLinks()),avg:lifeNet(me)/dnum,limit:dayLimitNow(),homeMonth:lifeNet(me),homeAvg:lifeNet(me)/dnum,pi:planInfo(),fxGap:!!(planInfo().fxGap||(planInfo().c&&planInfo().c.fxGap))}},split(){var me=actualMonthEntries(T.slice(0,7)),real=me.filter(function(x){return !x.demo}),demo=me.filter(function(x){return x.demo});return {life:lifeNet(me),real:lifeNet(real),demo:lifeNet(demo)}},money(n){return money(n)},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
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
  const after = await freeze(page);
  expect(after).toEqual(before);
  return ans;
}

test('месяц и год: вчера, этот месяц, прошлый месяц и среднее', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'nov', type: 'e', amt: 800, date: '2026-11-30', cat: 'food', acc: 'main' },
      { id: 'dec1', type: 'e', amt: 300, date: '2026-12-01', cat: 'food', acc: 'main' },
      { id: 'yest', type: 'e', amt: 450, date: '2026-12-24', cat: 'cafe', acc: 'main' },
      { id: 'tod', type: 'e', amt: 200, date: '2026-12-25', cat: 'food', acc: 'main' },
      { id: 'fut', type: 'e', amt: 999, date: '2026-12-26', cat: 'food', acc: 'main' }
    ]
  }));
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: Nov 800; Dec 300+450+200=950; future 999 excluded. Avg 950/25=38.
  expect(canon.monthLife).toBe(950);
  expect(canon.avg).toBe(38);
  expect(canon.yest.v).toBe(450);
  expect(canon.day.v).toBe(200);

  const y = await askSafe(page, 'Сколько я потратила вчера?');
  expect(y.skill).toBe('spend');
  expect(y.amounts.life).toBe(450);
  expect(y.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 450));

  const m = await askSafe(page, 'скока я патратила за этот месяц');
  expect(m.skill).toBe('spend');
  expect(m.amounts.life).toBe(950);
  expect(m.text).toContain('будущей датой');

  const p = await askSafe(page, 'Сколько я потратила за прошлый месяц?');
  expect(p.amounts.life).toBe(800);

  const a = await askSafe(page, 'Сколько в среднем трачу в день в этом месяце?');
  expect(a.amounts.avg).toBe(38);
  expect(a.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 38));

  await open(page, profile({
    planFrom: '2026-12-01',
    entries: [
      { id: 'dec31', type: 'e', amt: 700, date: '2026-12-31', cat: 'food', acc: 'main' },
      { id: 'jan1', type: 'e', amt: 120, date: '2027-01-01', cat: 'food', acc: 'main' }
    ]
  }), '2027-01-01');
  const y2 = await askSafe(page, 'Сколько я потратила вчера?');
  expect(y2.amounts.life).toBe(700);
  const prev = await askSafe(page, 'Сколько я потратила за прошлый месяц?');
  expect(prev.amounts.life).toBe(700);
  const cur = await askSafe(page, 'Сколько я потратила за этот месяц?');
  expect(cur.amounts.life).toBe(120);
});

test('возврат, перевод, skip/demo и все расходы отдельно от жизни', async ({ page }) => {
  await open(page, profile({
    recur: [{ id: 'rent', name: 'Аренда', amt: 1000, day: 5, cat: 'rent', acc: 'main' }],
    entries: [
      { id: 'food', type: 'e', amt: 1000, date: '2026-12-20', cat: 'food', acc: 'main' },
      { id: 'part', type: 'i', amt: 400, date: '2026-12-21', cat: 'refund', acc: 'main', for: 'food' },
      { id: 'full', type: 'e', amt: 500, date: '2026-12-22', cat: 'cafe', acc: 'main' },
      { id: 'fullr', type: 'i', amt: 500, date: '2026-12-23', cat: 'refund', acc: 'main', for: 'full' },
      { id: 'rentx', type: 'e', amt: 1000, date: '2026-12-05', cat: 'rent', acc: 'main', rid: 'rent' },
      { id: 'mv', type: 't', amt: 300, date: '2026-12-24', from: 'main', to: 'save' },
      { id: 'skip', type: 'e', amt: 250, date: '2026-12-24', cat: 'food', acc: 'main', skip: 1 },
      { id: 'demo', type: 'e', amt: 111, date: '2026-12-24', cat: 'food', acc: 'main', demo: 1 },
      { id: 'sal', type: 'i', amt: 5000, date: '2026-12-10', cat: 'salary', acc: 'main' }
    ]
  }));
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: life 1000-400+500-500=600; Wallet month also counts demo 111 → 711.
  // All expenses add rent 1000 → 1711. Transfer, skip and salary stay out.
  expect(canon.monthLife).toBe(711);
  expect(canon.monthAll).toBe(1711);
  const m = await askSafe(page, 'Сколько я потратила за этот месяц?');
  expect(m.amounts.life).toBe(711);
  expect(m.amounts.all).toBe(1711);
  expect(m.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 711));
  expect(m.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 1711));
  expect(m.text).toMatch(/демонстрац/i);
  expect(m.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 600));
  const y = await askSafe(page, 'Сколько я потратила вчера?');
  expect(y.amounts.life).toBe(0);
  expect(y.text).toMatch(/демонстрац/i);
});

test('перерасход, нулевой и временный лимит, пустая история и непонятный период', async ({ page }) => {
  await open(page, profile({
    dayLimit: 2000,
    entries: [{ id: 'e', type: 'e', amt: 2500, date: today, cat: 'food', acc: 'main' }]
  }));
  const over = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(over.skill).toBe('spend');
  expect(over.amounts.over).toBe(500);
  expect(over.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 500));

  await open(page, profile({
    dayLimit: 2000,
    dayLimitTemp: { v: 0, from: today, until: today, ordinary: 2000 },
    entries: [{ id: 'e', type: 'e', amt: 300, date: today, cat: 'food', acc: 'main' }]
  }));
  const zero = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(zero.amounts.limit).toBe(0);
  expect(zero.amounts.over).toBe(300);

  await open(page, profile({
    dayLimit: 2000,
    dayLimitTemp: { v: 800, from: today, until: '2026-12-31', ordinary: 2000 },
    entries: [{ id: 'e', type: 'e', amt: 900, date: today, cat: 'food', acc: 'main' }]
  }));
  const temp = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(temp.amounts.limit).toBe(800);
  expect(temp.amounts.over).toBe(100);

  await open(page, profile({ entries: [] }));
  const empty = await askSafe(page, 'Сколько я потратила вчера?');
  expect(empty.ok).toBeTruthy();
  expect(empty.amounts.life).toBe(0);
  expect(empty.reasons).toContain('empty');

  const unclear = await askSafe(page, 'Сколько я потратила?');
  expect(unclear.needClarify).toBeTruthy();
  expect(unclear.amounts).toBeNull();
  const future = await askSafe(page, 'Сколько я потратила завтра?');
  expect(future.needClarify).toBeTruthy();
  const both = await askSafe(page, 'Сколько я потратила вчера и сегодня?');
  expect(both.needClarify).toBeTruthy();
});

test('старые навыки не перехватываются, профиль не пишется, подсказка есть', async ({ page }) => {
  const net = await open(page, profile({
    nopet: false, pet: { name: 'Вупсень' },
    entries: [{ id: 'e1', type: 'e', amt: 400, date: today, cat: 'food', acc: 'main' }]
  }));
  expect((await askSafe(page, 'Почему у меня такой лимит?')).intent).toBe('why-limit');
  expect((await askSafe(page, 'Сколько могу потратить сегодня?')).intent).toBe('spend-today');
  const spent = await askSafe(page, 'Сколько я сегодня потратила?');
  expect(spent.intent).toBe('spent-today');
  expect(spent.amounts.spent).toBe(400);
  expect((await askSafe(page, 'Могу купить вещь за 1000?')).skill).toBe('purchase');
  expect((await askSafe(page, 'Сколько у меня в копилке?')).needClarify).toBeTruthy();
  const after = net.length;
  await askSafe(page, 'Сколько я потратила вчера?');
  expect(net.slice(after)).toEqual([]);
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await expect(page.getByRole('button', { name: 'Сколько я потратила вчера?' })).toBeVisible();
});

test('неподдерживаемые и смешанные периоды не дают общий месяц', async ({ page }) => {
  await open(page, profile({
    entries: [{ id: 'e', type: 'e', amt: 950, date: today, cat: 'food', acc: 'main' }]
  }));
  const monthMoney = await page.evaluate(v => window.VupsenHost.money(v), 950);
  for (const q of [
    'Сколько средняя зарплата за месяц?',
    'Сколько в среднем трачу в день за неделю?',
    'Сколько потратила на кофе за месяц?',
    'Сколько потратила на хобби за месяц?',
    'Сколько я потратила за этот и прошлый месяц?',
    'Сколько я потратила за январь и декабрь?',
    'Сколько я потратила за два месяца?',
    'Сколько я потратила за 3 дня в этом месяце?',
    'Сколько я потратила за квартал?',
    'Сколько доходов и расходов за месяц?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.text, q).not.toContain(monthMoney);
    expect(ans.intent, q).not.toBe('spent-month');
  }
  expect((await askSafe(page, 'скока я патратила за этот месяц')).amounts.life).toBe(950);
  expect((await askSafe(page, 'Сколько в среднем трачу в день в этом месяце?')).intent).toBe('avg-month');
  expect((await askSafe(page, 'Сколько потратила на жизнь за этот месяц?')).amounts.life).toBe(950);
  const prod = await askSafe(page, 'Сколько потратила на продукты за месяц?');
  expect(prod.skill).toBe('cats');
  expect(prod.intent).toBe('one');
  expect(prod.amounts.amt).toBe(0);
  expect(prod.text).not.toContain(monthMoney);
  expect((await askSafe(page, 'Сколько все расходы за этот месяц?')).amounts.life).toBe(950);
});

test('demo-only: месячный экран и чат различают демонстрационные суммы', async ({ page }) => {
  await open(page, profile({
    demo: true,
    entries: [
      { id: 'd1', type: 'e', amt: 500, date: '2026-12-20', cat: 'food', acc: 'main', demo: 1 },
      { id: 'd2', type: 'e', amt: 80, date: today, cat: 'cafe', acc: 'main', demo: 1 }
    ]
  }));
  const canon = await page.evaluate(() => window.__VP.canon());
  // Independent: demo 500+80=580 on the month screen; dayNet excludes demo → 0.
  expect(canon.monthLife).toBe(580);
  expect(canon.day.v).toBe(0);
  const host = await page.evaluate(() => window.__VP.spend());
  expect(host.hasHistory).toBeFalsy();
  expect(host.hasDemo).toBeTruthy();
  expect(host.month.life).toBe(580);

  const m = await askSafe(page, 'Сколько я потратила за этот месяц?');
  expect(m.amounts.life).toBe(580);
  expect(m.reasons).toContain('demo-only');
  expect(m.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 580));
  expect(m.text).toMatch(/демонстрац/i);
  expect(m.text).toMatch(/не реальные траты/);

  const y = await askSafe(page, 'Сколько я потратила вчера?');
  expect(y.amounts.life).toBe(0);
});

test('перекрёстный непривязанный возврат не даёт ложную разбивку из них', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'demo', type: 'e', amt: 500, date: '2026-12-20', cat: 'food', acc: 'main', demo: 1 },
      { id: 'back', type: 'i', amt: 400, date: '2026-12-21', cat: 'refund', acc: 'main' }
    ]
  }));
  const split = await page.evaluate(() => window.__VP.split());
  // Independent: demo 500 − unlinked refund 400 = 100; slices 0 and 500 do not add up.
  expect(split.life).toBe(100);
  expect(split.real).toBe(0);
  expect(split.demo).toBe(500);
  const m = await askSafe(page, 'Сколько я потратила за этот месяц?');
  expect(m.amounts.life).toBe(100);
  expect(m.reasons).toContain('demo-mixed-split');
  expect(m.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 100));
  expect(m.text).toMatch(/смешанн/i);
  expect(m.text).not.toMatch(/из них/i);
});

test('перерасход: нет курса, нулевой лимит без трат, активный временный лимит', async ({ page }) => {
  await open(page, profile({
    simple: false, cur: 'USD', dayLimit: 0, mrate: {},
    incomes: [{
      id: 'job', name: 'EUR job', amt: 1000, day: 25, cur: 'EUR', acc: 'main',
      source: { kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-11-01', dates: [25], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'EUR' }
    }],
    recur: [{ id: 'rent', name: 'EUR rent', amt: 400, day: 5, cat: 'rent', cur: 'EUR', acc: 'main' }],
    entries: [{ id: 'e', type: 'e', amt: 40, date: '2026-12-01', cat: 'food', acc: 'main' }]
  }), '2026-12-01');
  await page.evaluate(() => window.__VP.fxMiss());
  const fxCanon = await page.evaluate(() => window.__VP.canon());
  expect(fxCanon.fxGap).toBeTruthy();
  const fx = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(fx.reasons).toContain('fx-gap');
  expect(fx.amounts.over).toBeUndefined();
  expect(fx.amounts.limit).toBeNull();
  expect(fx.text).toMatch(/курс/i);
  expect(fx.text).not.toMatch(/выше плана/);

  await open(page, profile({
    dayLimit: 2000,
    dayLimitTemp: { v: 0, from: today, until: today, ordinary: 2000 },
    entries: []
  }));
  const zero = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(zero.amounts.limit).toBe(0);
  expect(zero.amounts.over).toBe(0);
  expect(zero.reasons).toContain('within');
  expect(zero.text).toMatch(/не превышен/);

  await open(page, profile({
    dayLimit: 2000,
    dayLimitTemp: { v: 800, from: today, until: '2026-12-31', ordinary: 2000 },
    entries: [{ id: 'e', type: 'e', amt: 500, date: today, cat: 'food', acc: 'main' }]
  }));
  const temp = await askSafe(page, 'На сколько я вышла за план сегодня?');
  expect(await page.evaluate(() => window.__VP.canon().limit)).toBe(800);
  expect(temp.amounts.limit).toBe(800);
  expect(temp.amounts.over).toBe(0);
  expect(temp.reasons).toContain('temp');
  expect(temp.text).toMatch(/не превышен/);
});

test('живой чат отвечает про траты и не пишет профиль', async ({ page }) => {
  await page.clock.install({ time: new Date(today + 'T12:00:00') });
  const net = [];
  await page.clock.setFixedTime(new Date(today + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => { net.push(r.request().url()); return r.abort(); });
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__VP={ask(q){return Vupsen.ask(q)},canon(){var ym=T.slice(0,7),me=actualMonthEntries(ym);return {monthLife:lifeNet(me),yest:dayNet(iso(addDays(parse(T),-1)))}},money(n){return money(n)}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { localStorage.setItem(key, JSON.stringify(state)); }, {
    key: KEY,
    state: profile({
      nopet: false, pet: { name: 'Вупсень' },
      entries: [
        { id: 'yest', type: 'e', amt: 450, date: '2026-12-24', cat: 'cafe', acc: 'main' },
        { id: 'tod', type: 'e', amt: 200, date: today, cat: 'food', acc: 'main' }
      ]
    })
  });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  await page.waitForFunction(() => (localStorage.getItem('podkopka-v1') || '').includes('planHistRestored'));
  let prev = '';
  for (let i = 0; i < 20; i++) {
    const cur = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
    if (cur === prev) break;
    prev = cur;
    await page.waitForTimeout(50);
  }
  const before = await freeze(page);
  const afterLoad = net.length;
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await page.getByRole('button', { name: 'Сколько я потратила вчера?' }).click();
  await page.clock.fastForward(3200);
  const y = await page.evaluate(() => window.__VP.ask('Сколько я потратила вчера?'));
  expect(y.amounts.life).toBe(450);
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(await page.evaluate(n => window.__VP.money(n), 450));
  await page.getByPlaceholder('Задай вопрос…').fill('Сколько потратила на продукты за месяц?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const cat = await page.evaluate(() => window.__VP.ask('Сколько потратила на продукты за месяц?'));
  expect(cat.skill).toBe('cats');
  expect(cat.intent).toBe('one');
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(cat.text);
  expect(await freeze(page)).toEqual(before);
  expect(net.slice(afterLoad)).toEqual([]);
});
