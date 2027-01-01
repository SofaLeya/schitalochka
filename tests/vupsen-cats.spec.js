const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, nopet: true, g2L: 1,
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 20000 }, { id: 'save', name: 'Копилка', type: 'save', start: 3000 }],
    incomes: [], recur: [], rules: [], entries: [], carry: [], skips: [], ruleZero: {},
    ccats: [{ id: 'c_food', name: 'Корм коту', color: 'hsl(10 70% 45%)' }, { id: 'c_cafe', name: 'Кафе', color: 'hsl(20 70% 45%)' }],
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
    const probe = `window.__VP={catsCalls:0,analysisCalls:0,ask(q,prev){return Vupsen.ask(q,prev)},cats(need){return VupsenHost.cats(need)},canon(ym,upto){var list=actualMonthEntries(ym).filter(function(x){return !upto||parseInt(x.date.slice(8),10)<=upto});return categoryAnalysis(list)},money(n){return money(n)},fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};var _cats=VupsenHost.cats;VupsenHost.cats=function(){window.__VP.catsCalls++;return _cats.apply(this,arguments)};var _ca=categoryAnalysis;categoryAnalysis=function(list){window.__VP.analysisCalls++;return _ca(list)};\n`;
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

async function askSafe(page, phrase, prev) {
  const before = await freeze(page);
  const ans = await page.evaluate(([q, p]) => window.__VP.ask(q, p), [phrase, prev || null]);
  expect(await freeze(page)).toEqual(before);
  return ans;
}

test('топ категорий, своя категория и похожие имена', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'p', type: 'e', amt: 1700, date: '2026-12-02', cat: 'prod', acc: 'main' },
      { id: 'c', type: 'e', amt: 900, date: '2026-12-03', cat: 'cafe', acc: 'main' },
      { id: 't', type: 'e', amt: 400, date: '2026-12-04', cat: 'trans', acc: 'main' },
      { id: 'h', type: 'e', amt: 100, date: '2026-12-05', cat: 'home', acc: 'main' },
      { id: 'k', type: 'e', amt: 350, date: '2026-12-06', cat: 'c_food', acc: 'main' },
      { id: 'sal', type: 'i', amt: 5000, date: '2026-12-10', cat: 'salary', acc: 'main' },
      { id: 'mv', type: 't', amt: 300, date: '2026-12-11', from: 'main', to: 'save' }
    ]
  }));
  const canon = await page.evaluate(() => window.__VP.canon('2026-12'));
  // Independent: prod 1700, cafe 900, trans 400, custom 350; income and transfer stay out.
  expect(canon.prod).toBe(1700);
  expect(canon.cafe).toBe(900);
  expect(canon.c_food).toBe(350);
  expect(canon.salary).toBeUndefined();

  const top = await askSafe(page, 'На что я больше всего потратила в этом месяце?');
  expect(top.skill).toBe('cats');
  expect(top.intent).toBe('top');
  expect(top.amounts.rows.map(r => r.id)).toEqual(['prod', 'cafe', 'trans']);
  expect(top.amounts.rows[0].amt).toBe(1700);
  expect(top.text).toContain(await page.evaluate(v => window.VupsenHost.money(v), 1700));
  expect(top.text).toMatch(/этом месяце/);
  expect(top.text.split(';').length).toBeLessThanOrEqual(3);

  const food = await askSafe(page, 'Сколько ушло на продукты?');
  expect(food.intent).toBe('one');
  expect(food.amounts.amt).toBe(canon.prod);
  expect(food.text).toMatch(/этом месяце|Текущий месяц/);

  const custom = await askSafe(page, 'Сколько ушло на Корм коту за этот месяц?');
  expect(custom.amounts.amt).toBe(350);

  const similar = await askSafe(page, 'Сколько ушло на Кафе за этот месяц?');
  expect(similar.needClarify).toBeTruthy();
  expect(similar.amounts).toBeNull();
  const full = await askSafe(page, 'Сколько ушло на Кафе и доставка за этот месяц?');
  expect(full.amounts.amt).toBe(900);

  const unknown = await askSafe(page, 'Сколько ушло на яхты за этот месяц?');
  expect(unknown.needClarify).toBeTruthy();
  expect(unknown.amounts).toBeNull();
});

test('возвраты, пустая история, будущее, demo и чужие навыки', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'food', type: 'e', amt: 2000, date: '2026-12-01', cat: 'prod', acc: 'main' },
      { id: 'part', type: 'i', amt: 300, date: '2026-12-02', cat: 'refund', acc: 'main', for: 'food' },
      { id: 'cafe', type: 'e', amt: 500, date: '2026-11-30', cat: 'cafe', acc: 'main' },
      { id: 'full', type: 'i', amt: 500, date: '2026-12-03', cat: 'refund', acc: 'main', for: 'cafe' },
      { id: 'free', type: 'i', amt: 400, date: '2026-12-04', cat: 'refund', acc: 'main', for: 'none' },
      { id: 'fut', type: 'e', amt: 999, date: '2026-12-26', cat: 'prod', acc: 'main' }
    ]
  }));
  const dec = await page.evaluate(() => window.__VP.canon('2026-12'));
  const nov = await page.evaluate(() => window.__VP.canon('2026-11'));
  // Independent: linked partial 2000-300=1700; unlinked 400 does not cut prod; future 999 out; full refund hits Nov cafe.
  expect(dec.prod).toBe(1700);
  expect(nov.cafe || 0).toBe(0);
  const prod = await askSafe(page, 'Сколько ушло на продукты за этот месяц?');
  expect(prod.amounts.amt).toBe(1700);
  expect(prod.text).toMatch(/будущ/);
  expect(prod.text).toMatch(/без покупки/);
  const cafe = await askSafe(page, 'Сколько ушло на Кафе и доставка за прошлый месяц?');
  expect(cafe.amounts.amt).toBe(0);

  await open(page, profile({ entries: [] }));
  const empty = await askSafe(page, 'На что я больше всего потратила в этом месяце?');
  expect(empty.amounts.rows).toEqual([]);
  expect(empty.text).toMatch(/нет/);

  await open(page, profile({
    demo: true,
    entries: [{ id: 'd', type: 'e', amt: 580, date: '2026-12-10', cat: 'prod', acc: 'main', demo: 1 }]
  }));
  const demo = await askSafe(page, 'Сколько ушло на продукты за этот месяц?');
  expect(demo.amounts.amt).toBe(580);
  expect(demo.text).toMatch(/демонстрац/i);

  const before = await page.evaluate(() => window.__VP.catsCalls);
  expect((await askSafe(page, 'Почему у меня такой лимит?')).intent).toBe('why-limit');
  expect((await askSafe(page, 'Сколько я потратила вчера?')).skill).toBe('spend');
  expect((await askSafe(page, 'Могу купить вещь за 1000?')).skill).toBe('purchase');
  expect((await askSafe(page, 'Когда следующая выплата?')).skill).toBe('ahead');
  expect((await askSafe(page, 'Сколько у меня в копилке?')).needClarify).toBeTruthy();
  expect(await page.evaluate(() => window.__VP.catsCalls)).toBe(before);
});

test('1 января, короткий февраль, сопоставимый рост и отсутствие роста', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'd1', type: 'e', amt: 100, date: '2026-12-01', cat: 'prod', acc: 'main' },
      { id: 'd2', type: 'e', amt: 800, date: '2026-12-02', cat: 'cafe', acc: 'main' },
      { id: 'j1', type: 'e', amt: 250, date: '2027-01-01', cat: 'prod', acc: 'main' }
    ]
  }), '2027-01-01');
  const jan = await askSafe(page, 'На чём я стала тратить больше, чем в прошлом месяце?');
  expect(jan.intent).toBe('growth');
  expect(jan.dates.span).toBe(1);
  expect(jan.text).toMatch(/1/);
  expect(jan.amounts.rows[0].id).toBe('prod');
  expect(jan.amounts.rows[0].delta).toBe(150);
  expect(jan.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 800));

  await open(page, profile({
    entries: [
      { id: 'f10', type: 'e', amt: 200, date: '2027-02-10', cat: 'prod', acc: 'main' },
      { id: 'm10', type: 'e', amt: 500, date: '2027-03-10', cat: 'prod', acc: 'main' },
      { id: 'm30', type: 'e', amt: 900, date: '2027-03-30', cat: 'cafe', acc: 'main' }
    ]
  }), '2027-03-31');
  const mar = await askSafe(page, 'На чём я стала тратить больше, чем в прошлом месяце?');
  expect(mar.dates.span).toBe(28);
  expect(mar.amounts.rows.map(r => r.id)).toEqual(['prod']);
  expect(mar.amounts.rows[0].delta).toBe(300);
  expect(mar.text).toMatch(/28/);
  expect(mar.text).not.toMatch(/Кафе/);

  await open(page, profile({
    entries: [
      { id: 'a', type: 'e', amt: 400, date: '2026-11-10', cat: 'prod', acc: 'main' },
      { id: 'b', type: 'e', amt: 400, date: '2026-12-10', cat: 'prod', acc: 'main' }
    ]
  }));
  const flat = await askSafe(page, 'На чём я стала тратить больше, чем в прошлом месяце?');
  expect(flat.reasons).toContain('no-growth');
  expect(flat.amounts.rows).toEqual([]);
});

test('нет курса, подсказка, follow-up и профиль не пишется', async ({ page }) => {
  await open(page, profile({
    nopet: false, pet: { name: 'Вупсень' },
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 20000 }, { id: 'eur', name: 'EUR', type: 'other', start: 100, cur: 'EUR', live: true }],
    mrate: {},
    entries: [{ id: 'e', type: 'e', amt: 2790, oa: 30, oc: 'EUR', date: '2026-12-10', cat: 'prod', acc: 'eur' }]
  }));
  await page.evaluate(() => window.__VP.fxMiss());
  const fx = await askSafe(page, 'Сколько ушло на продукты за этот месяц?');
  expect(fx.reasons).toContain('fx-gap');
  expect(fx.amounts).toBeNull();
  expect(fx.text).toMatch(/курс/i);

  await open(page, profile({
    nopet: false, pet: { name: 'Вупсень' },
    entries: [
      { id: 'n', type: 'e', amt: 800, date: '2026-11-30', cat: 'prod', acc: 'main' },
      { id: 'd', type: 'e', amt: 300, date: '2026-12-01', cat: 'prod', acc: 'main' }
    ]
  }));
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await expect(page.getByRole('button', { name: 'На что я больше всего потратила в этом месяце?' })).toBeVisible();
  const month = await askSafe(page, 'Сколько я потратила за этот месяц?');
  expect(month.skill).toBe('spend');
  const prev = await askSafe(page, 'А за прошлый?', { question: 'Сколько я потратила за этот месяц?', answer: month });
  expect(prev.intent).toBe('spent-prev-month');
});

test('сегодня с категорией, остаток фразы, demo/возвраты роста и курс выбранного периода', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'p', type: 'e', amt: 80, date: today, cat: 'prod', acc: 'main' },
      { id: 'c', type: 'e', amt: 450, date: today, cat: 'cafe', acc: 'main' },
      { id: 'm', type: 'e', amt: 200, date: '2026-12-10', cat: 'prod', acc: 'main' }
    ]
  }));
  const dayCat = await askSafe(page, 'Сколько я сегодня потратила на продукты?');
  expect(dayCat.needClarify).toBeTruthy();
  expect(dayCat.amounts).toBeNull();
  expect(dayCat.text).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 530));
  const dayAll = await askSafe(page, 'Сколько я сегодня потратила?');
  expect(dayAll.intent).toBe('spent-today');
  expect(dayAll.amounts.spent).toBe(530);

  const food = await askSafe(page, 'Сколько ушло на продукты?');
  expect(food.intent).toBe('one');
  expect(food.amounts.amt).toBe(280);
  const custom = await askSafe(page, 'Сколько ушло на Корм коту за этот месяц?');
  expect(custom.intent).toBe('one');
  expect(custom.amounts.amt).toBe(0);

  for (const q of [
    'Сколько ушло на продукты за этот и прошлый месяц?',
    'Сколько ушло на продукты за 3 дня в этом месяце?',
    'Сколько ушло на продукты за два месяца?',
    'Сколько ушло на продукты в январе месяце?',
    'Сколько ушло на продукты в следующем месяце?',
    'Сколько ушло на продукты и неизвестная категория?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.text, q).not.toContain(await page.evaluate(v => window.VupsenHost.money(v), 280));
  }

  await open(page, profile({
    demo: true,
    entries: [
      { id: 'n', type: 'e', amt: 100, date: '2026-11-10', cat: 'prod', acc: 'main', demo: 1 },
      { id: 'd', type: 'e', amt: 400, date: '2026-12-10', cat: 'prod', acc: 'main', demo: 1 },
      { id: 'u', type: 'i', amt: 50, date: '2026-12-11', cat: 'refund', acc: 'main', for: 'none', demo: 1 }
    ]
  }));
  await page.evaluate(() => { window.__VP.analysisCalls = 0; });
  const growth = await askSafe(page, 'На чём я стала тратить больше, чем в прошлом месяце?');
  expect(growth.intent).toBe('growth');
  expect(growth.amounts.rows[0].delta).toBe(300);
  expect(growth.text).toMatch(/демонстрац/i);
  expect(growth.text).toMatch(/без покупки/);
  expect(await page.evaluate(() => window.__VP.analysisCalls)).toBe(2);

  await open(page, profile({
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 20000 }, { id: 'eur', name: 'EUR', type: 'other', start: 100, cur: 'EUR', live: true }],
    mrate: {},
    entries: [
      { id: 'd', type: 'e', amt: 300, date: '2026-12-10', cat: 'prod', acc: 'main' },
      { id: 'e', type: 'e', amt: 2790, oa: 30, oc: 'EUR', date: '2026-11-10', cat: 'cafe', acc: 'eur' }
    ]
  }));
  await page.evaluate(() => { window.__VP.fxMiss(); window.__VP.analysisCalls = 0; });
  const curMonth = await askSafe(page, 'Сколько ушло на продукты за этот месяц?');
  expect(curMonth.intent).toBe('one');
  expect(curMonth.amounts.amt).toBe(300);
  expect(curMonth.reasons).not.toContain('fx-gap');
  expect(await page.evaluate(() => window.__VP.analysisCalls)).toBe(1);
  const prevFx = await askSafe(page, 'Сколько ушло на Кафе и доставка за прошлый месяц?');
  expect(prevFx.reasons).toContain('fx-gap');
  expect(prevFx.amounts).toBeNull();

  const before = await page.evaluate(() => window.__VP.catsCalls);
  expect((await askSafe(page, 'Сколько я потратила вчера?')).skill).toBe('spend');
  expect((await askSafe(page, 'Почему у меня такой лимит?')).intent).toBe('why-limit');
  expect(await page.evaluate(() => window.__VP.catsCalls)).toBe(before);
});

test('топ прошлого месяца, рост без сравнения и категорийный лимит не путаются', async ({ page }) => {
  await open(page, profile({
    entries: [
      { id: 'n1', type: 'e', amt: 100, date: '2026-11-10', cat: 'prod', acc: 'main' },
      { id: 'n2', type: 'e', amt: 800, date: '2026-11-12', cat: 'cafe', acc: 'main' },
      { id: 'd1', type: 'e', amt: 400, date: '2026-12-10', cat: 'prod', acc: 'main' },
      { id: 'd2', type: 'e', amt: 200, date: '2026-12-11', cat: 'cafe', acc: 'main' },
      { id: 't', type: 'e', amt: 80, date: today, cat: 'prod', acc: 'main' }
    ]
  }));
  const money = v => page.evaluate(n => window.VupsenHost.money(n), v);
  const left = await page.evaluate(() => window.VupsenHost.read().left);

  const topPrev = await askSafe(page, 'На что я больше всего потратила в прошлом месяце?');
  expect(topPrev.intent).toBe('top');
  expect(topPrev.amounts.rows.map(r => r.id)).toEqual(['cafe', 'prod']);
  expect(topPrev.amounts.rows[0].amt).toBe(800);
  expect(topPrev.text).toMatch(/прошлом месяце/);
  expect(topPrev.text).not.toMatch(/выросли|Сравниваю/);

  for (const q of [
    'На что я больше всего потратила в этом месяце?',
    'На что больше всего потратила в прошлом месяце?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.intent, q).toBe('top');
    expect(ans.needClarify, q).toBeFalsy();
  }

  for (const q of [
    'На чём я стала тратить больше, чем в прошлом месяце?',
    'На чём я стала тратить больше?',
    'На чём тратить больше чем в прошлом месяце?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.intent, q).toBe('growth');
    expect(ans.text, q).toMatch(/Сравниваю/);
  }

  for (const q of [
    'Сколько больше потратила на продукты чем в прошлом месяце?',
    'На продукты стала тратить больше?',
    'На сколько больше ушло на продукты чем в прошлом месяце?',
    'Сколько больше потратила на Корм коту чем в прошлом месяце?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.intent, q).not.toBe('growth');
    expect(ans.text, q).not.toContain(await money(380));
  }

  for (const q of [
    'Сколько можно потратить сегодня на продукты?',
    'Сколько могу потратить сегодня на продукты?',
    'Сколько ещё можно потратить сегодня на кафе?',
    'Можно ли сегодня потратить на продукты 500?'
  ]) {
    const ans = await askSafe(page, q);
    expect(ans.needClarify, q).toBeTruthy();
    expect(ans.amounts, q).toBeNull();
    expect(ans.text, q).not.toContain(await money(left));
    expect(ans.intent, q).not.toBe('spend-today');
  }

  expect((await askSafe(page, 'Сколько ушло на продукты за прошлый месяц?')).amounts.amt).toBe(100);
  expect((await askSafe(page, 'Сколько можно потратить сегодня?')).intent).toBe('spend-today');
  expect((await askSafe(page, 'Сколько могу потратить сегодня?')).intent).toBe('spend-today');
  expect((await askSafe(page, 'Сколько я сегодня потратила?')).amounts.spent).toBe(80);
  expect((await askSafe(page, 'Почему у меня такой лимит?')).intent).toBe('why-limit');
});
