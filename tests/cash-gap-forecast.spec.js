const { test, expect } = require('@playwright/test');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';

async function openApp(page, state, { width = 390, clock = '2026-12-30' } = {}) {
  await page.setViewportSize({ width, height: width === 320 ? 640 : 740 });
  await page.clock.setFixedTime(new Date(clock + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__CG={
      forecast(){return cashGapForecast()},
      walk(){return cashGapWalk(null)},
      limit(){return dayLimit()},
      ordinary(){return cashGapOrdinaryLimit()},
      bal(){return balance()},
      items(){return plannedItems(T,61).filter(e=>e.kind==='in').map(e=>[e.date,e.id,e.amt])},
      snap(){return JSON.stringify({entries:S.entries,accounts:S.accounts,dayLimit:S.dayLimit,temp:S.dayLimitTemp||null,rules:S.rules,recur:S.recur,incomes:S.incomes})}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(state));
  }, { key: KEY, state });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__CG);
}

function baseState(extra) {
  return Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 2000 }],
    incomes: [
      { id: 'dec', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2026-12-10', sourceYM: '2026-12', acc: 'main' },
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    recur: [{ id: 'rent', name: 'Аренда', amt: 35000, day: 15, cat: 'rent' }],
    rules: [{ id: 'pot', name: 'Отпуск', acc: 'save', amt: 3000, day: 10 }],
    entries: [
      { id: 'decgot', type: 'i', amt: 40000, date: '2026-12-10', acc: 'main', iid: 'dec', payYm: '2026-12', cat: 'salary', note: 'Зарплата' },
      { id: 'got', type: 'i', amt: 40000, date: '2026-12-30', acc: 'main', iid: 'sal', payYm: '2027-01', cat: 'salary', note: 'Зарплата' },
      { id: 'rentNov', type: 'e', amt: 35000, date: '2026-11-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-11' },
      { id: 'rentDec', type: 'e', amt: 35000, date: '2026-12-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-12' },
    ],
    carry: [], skips: [], ruleZero: {},
  }, extra || {}, extra && extra.accounts ? {} : {});
}

async function openPlan(page) {
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  await expect(page.getByRole('region', { name: 'Хватит ли денег' })).toBeVisible();
}

test('зарплата 10 января пришла 30 декабря: разрыв до маленького аванса', async ({ page }) => {
  const state = baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 1500 },
    ],
  });
  await openApp(page, state);
  const before = await page.evaluate(() => window.__CG.snap());
  const f = await page.evaluate(() => window.__CG.forecast());
  const ins = await page.evaluate(() => window.__CG.items());
  expect(ins.some(([date, id]) => id === 'sal' && date === '2027-01-10')).toBeFalsy();
  expect(ins.some(([date, id]) => id === 'adv' && date === '2027-01-25')).toBeTruthy();
  expect(ins.some(([date, id]) => id === 'feb' && date === '2027-02-10')).toBeTruthy();
  expect(f.gap).toBeTruthy();
  expect(f.gapDate >= '2026-12-30' && f.gapDate <= '2027-01-25').toBeTruthy();
  expect(f.need).toBeGreaterThan(0);
  expect(f.near && f.near.date).toBe('2027-01-25');
  expect(f.leave).toBeGreaterThan(0);
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('не хватит');
  await expect(card).toContainText('Почему:');
  await expect(card).toContainText('Аренда');
  await expect(card).toContainText('С ближайшей выплаты');
  await expect(card).toContainText('Аванс');
  if (f.rec) {
    await expect(card).toContainText('Временно снизь дневной лимит до');
    await expect(card).toContainText('в день');
    await expect(card.getByRole('button', { name: 'Применить временный лимит' })).toBeVisible();
  } else {
    await expect(card).toContainText('нулевом дневном лимите');
  }
  await expect(card).toContainText('само ничего не списывает');
  expect(await page.evaluate(() => window.__CG.snap())).toBe(before);
});

test('если денег достаточно, предупреждения о разрыве нет', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 120000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  expect(f.gap).toBeFalsy();
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('свободных денег хватит');
  await expect(card.getByRole('button', { name: 'Применить временный лимит' })).toHaveCount(0);
});

test('уже оплаченный платёж не вычитается повторно', async ({ page }) => {
  const unpaid = baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 20000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  });
  await openApp(page, unpaid);
  const beforePay = await page.evaluate(() => window.__CG.forecast());
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.entries.push({ id: 'paid', type: 'e', amt: 35000, date: '2026-12-30', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2027-01' });
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  const afterPay = await page.evaluate(() => window.__CG.forecast());
  const bal = await page.evaluate(() => window.__CG.bal());
  expect(bal).toBe(20000 + 40000 + 40000 - 35000 - 35000 - 35000);
  const rentStillPlanned = afterPay.walk.events.some(e => e.kind === 'out' && e.id === 'rent' && e.date === '2027-01-15');
  expect(rentStillPlanned).toBeFalsy();
  expect(afterPay.walk.start).toBe(bal);
  expect(beforePay.walk.events.some(e => e.id === 'rent')).toBeTruthy();
});

test('несколько счетов и доходов, досрочный приход и частичная выплата', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 3000 },
      { id: 'otp', name: 'ОТП', type: 'other', live: true, start: 4000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 8000 },
    ],
    incomes: [
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'job', name: 'Подработка', amt: 12000, day: 20, scheduled: '2027-01-20', acc: 'otp' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    incomes: [
      { id: 'dec', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2026-12-10', sourceYM: '2026-12', acc: 'main' },
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'job', name: 'Подработка', amt: 12000, day: 20, scheduled: '2027-01-20', acc: 'otp' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    entries: [
      { id: 'decgot', type: 'i', amt: 40000, date: '2026-12-10', acc: 'main', iid: 'dec', payYm: '2026-12', cat: 'salary' },
      { id: 'got', type: 'i', amt: 40000, date: '2026-12-30', acc: 'main', iid: 'sal', payYm: '2027-01', cat: 'salary' },
      { id: 'part', type: 'i', amt: 5000, date: '2026-12-30', acc: 'otp', iid: 'job', payYm: '2027-01', cat: 'salary' },
      { id: 'rentNov', type: 'e', amt: 35000, date: '2026-11-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-11' },
      { id: 'rentDec', type: 'e', amt: 35000, date: '2026-12-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-12' },
    ],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  const bal = await page.evaluate(() => window.__CG.bal());
  expect(bal).toBe(3000 + 4000 + 40000 + 40000 + 5000 - 35000 - 35000);
  const job = f.walk.events.filter(e => e.kind === 'in' && e.id === 'job');
  expect(job).toHaveLength(1);
  expect(job[0].amt).toBe(7000);
  expect(f.walk.events.some(e => e.kind === 'in' && e.id === 'sal')).toBeFalsy();
  expect(f.walk.start).toBe(bal);
});

test('изменение плана пересчитывает прогноз, просмотр ничего не записывает', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }));
  const first = await page.evaluate(() => window.__CG.forecast());
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.accounts[0].start = 80000;
    raw.recur = raw.recur.map(r => r.id === 'rent' ? Object.assign({}, r, { amt: 10000 }) : r);
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  const second = await page.evaluate(() => window.__CG.forecast());
  expect(second.walk.min).toBeGreaterThan(first.walk.min);
  expect(second.gap).toBeFalsy();
  await openPlan(page);
  const snap = await page.evaluate(() => window.__CG.snap());
  await page.getByRole('region', { name: 'Хватит ли денег' }).click();
  expect(await page.evaluate(() => window.__CG.snap())).toBe(snap);
});

test('временный лимит только после подтверждения, reload/sync и восстановление', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 25000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    recur: [{ id: 'rent', name: 'Аренда', amt: 20000, day: 15, cat: 'rent' }],
    rules: [],
  }));
  const rec = await page.evaluate(() => window.__CG.forecast().rec);
  expect(rec && rec.limit >= 0 && rec.until).toBeTruthy();
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('Временно снизь дневной лимит до');
  await expect(card).toContainText(String(rec.limit));
  const apply = card.getByRole('button', { name: 'Применить временный лимит' });
  await expect(apply).toBeVisible();
  const before = await page.evaluate(() => window.__CG.snap());
  const ordinaryLive = await page.evaluate(() => window.__CG.limit());
  await apply.click();
  await expect(page.getByRole('button', { name: 'Отмена' })).toBeVisible();
  await page.getByRole('button', { name: 'Отмена' }).click();
  expect(await page.evaluate(() => window.__CG.snap())).toBe(before);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(ordinaryLive);
  await apply.click();
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  const temp = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp);
  expect(temp && temp.v === rec.limit && temp.until === rec.until).toBeTruthy();
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  const packed = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
  await page.evaluate(raw => localStorage.setItem('podkopka-v1', raw), packed);
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  await openPlan(page);
  await expect(page.getByRole('region', { name: 'Хватит ли денег' })).toContainText('временный лимит');
  await page.clock.setFixedTime(new Date(temp.until + 'T12:00:00'));
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  const next = new Date(temp.until + 'T12:00:00');
  next.setDate(next.getDate() + 1);
  await page.clock.setFixedTime(next);
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp || null)).toBeFalsy();
  expect(await page.evaluate(() => window.__CG.limit())).not.toBe(temp.v);
  expect(await page.evaluate(() => window.__CG.limit())).toBeGreaterThan(0);
});

test('мобильный экран 320: текст разрыва читается без горизонтальной прокрутки', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }), { width: 320 });
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toBeVisible();
  await expect(card).toContainText(/хватит|не хватит/);
  await expect(card).toContainText('Почему:');
  await expect(card).toContainText('само ничего не списывает');
  const box = await card.boundingBox();
  expect(box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const apply = card.getByRole('button', { name: 'Применить временный лимит' });
  if (await apply.count()) {
    const btn = await apply.boundingBox();
    expect(btn.height).toBeGreaterThanOrEqual(44);
  }
});
