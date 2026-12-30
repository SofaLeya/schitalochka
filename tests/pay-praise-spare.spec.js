/**
 * День зарплаты: безопасный излишек; факт поступления; prefs occ/src/day.
 */
const { test, expect } = require('@playwright/test');

const MARKER = '})();\n/* Новая версия на сайте:';
const PAYDAY = '2026-12-08'; // Рабочий день, выплата не переносится по календарю.

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(PAYDAY + 'T12:00:00'));
});

async function open(page, data) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const res = await route.fetch();
    const html = await res.text();
    if (!html.includes(MARKER)) throw new Error('probe marker missing');
    const probe = `window.__pps = {
      snap(){return {T:T, free:Math.floor(balance()), before:Math.floor(balanceBefore(T)), spare:payPraiseSpare(), tip:payPraise(), earm:payDayEarmarkedLive(T), isPay:isPayDay(T), got:payDayIncomeReceived(T)}},
      setNote(st){S.payNote={d:T,st:st};saveLocal()},
      burn(n){S.entries.push({id:'burn'+Date.now(),type:'e',amt:n,cat:'prod',date:T,note:'burn',acc:'main'});saveLocal()},
      addIncome(e){S.entries.push(e);saveLocal()},
      addTransfer(e){S.entries.push(e);saveLocal()},
      update(data){Object.assign(S,data);saveLocal();render()},
      merge3(b,l,r){return merge3(b,l,r)},
      payKeyToday(){var rec=payDayReceipts(T)[0];return rec?payKey(rec.row):''},
      payKeysToday(){return payDayReceipts(T).map(function(r){return payKey(r.row)}).filter(Boolean)}
    };\n`;
    await route.fulfill({ response: res, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, { key: 'podkopka-v1', data });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__pps && window.__schOk);
}

function baseState(T, extra) {
  const day = +T.slice(8);
  return Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    cur: 'RUB', dayLimit: 5000, planFrom: T.slice(0, 7) + '-01',
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 12649 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    payDays: [day, 10],
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 50000, day, acc: 'main' }],
    rules: [{ id: 'r1', name: 'В подушку', amt: 50000, day, acc: 'pig' }],
    entries: [],
    recur: []
  }, extra);
}

test('график доходов: без «Пришло» tip нет; после факта — считается', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  await open(page, baseState(T, {
    payAllSave: { [day]: 'rules' },
    entries: [{ id: 'e0', type: 'e', amt: 10, cat: 'prod', date: T, note: 'x', acc: 'main' }]
  }));
  let s = await page.evaluate(() => window.__pps.snap());
  expect(s.isPay).toBe(true);
  expect(s.got).toBe(false);
  expect(s.tip).toBeNull();

  await page.evaluate(({ T, day }) => window.__pps.addIncome({
    id: 'inc1', type: 'i', amt: 50000, cat: 'salary', date: T, note: 'Зарплата', acc: 'main', iid: 'sal', payYm: T.slice(0, 7)
  }), { T, day });
  s = await page.evaluate(() => window.__pps.snap());
  expect(s.got).toBe(true);
  expect(s.earm).toBeGreaterThan(0);
  expect(s.spare == null || s.spare <= 0).toBe(true);
  expect(s.tip).toBeNull();
});

test('allSave + уже разложено: не резервируем повторно', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  const ym = T.slice(0, 7);
  await open(page, baseState(T, {
    dayLimit: 2000,
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 20000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    payAllSave: { [day]: 'rules' },
    payoutPrefs: { ['day:' + day]: { mode: 'all', allRest: 'rules' } },
    entries: [
      { id: 'inc1', type: 'i', amt: 40000, cat: 'salary', date: T, note: 'Зарплата', acc: 'main', iid: 'sal', payYm: ym },
      { id: 'tr1', type: 't', amt: 40000, cat: '', date: T, note: 'по плану', from: 'main', to: 'pig', rule: 'r1', payYm: ym }
    ],
    rules: [{ id: 'r1', name: 'В подушку', amt: 40000, day, acc: 'pig' }]
  }));
  const s = await page.evaluate(() => window.__pps.snap());
  expect(s.got).toBe(true);
  expect(s.earm).toBe(0);
});

test('два работодателя: prefs источника/выплаты, earmark только allSave', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  const ym = T.slice(0, 7);
  await open(page, baseState(T, {
    dayLimit: 100,
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 50000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Работа А', amt: 30000, day, acc: 'main' },
      { id: 'jobB', name: 'Работа Б', amt: 20000, day, acc: 'main' }
    ],
    rules: [{ id: 'r1', name: 'В подушку', amt: 5000, day, acc: 'pig' }],
    payoutPrefs: {
      ['src:jobA']: { mode: 'all', allRest: 'rules' },
      ['src:jobB']: { mode: 'part' }
    },
    entries: [
      { id: 'ia', type: 'i', amt: 30000, cat: 'salary', date: T, note: 'А', acc: 'main', iid: 'jobA', payYm: ym },
      { id: 'ib', type: 'i', amt: 20000, cat: 'salary', date: T, note: 'Б', acc: 'main', iid: 'jobB', payYm: ym }
    ]
  }));
  const s = await page.evaluate(() => window.__pps.snap());
  expect(s.got).toBe(true);
  // jobA allSave 30000 still on live + jobB pending rules min(20000,5000)=5000
  expect(s.earm).toBe(35000);
});

test('payAllSave(day) не перебивает mode=part у источника', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  const ym = T.slice(0, 7);
  await open(page, baseState(T, {
    dayLimit: 100,
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 40000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    payAllSave: { [day]: 'rules' },
    incomes: [{ id: 'jobPart', name: 'Подработка', amt: 20000, day, acc: 'main' }],
    rules: [{ id: 'r1', name: 'В подушку', amt: 3000, day, acc: 'pig' }],
    payoutPrefs: { ['src:jobPart']: { mode: 'part' } },
    entries: [
      { id: 'ip', type: 'i', amt: 20000, cat: 'salary', date: T, note: 'Подработка', acc: 'main', iid: 'jobPart', payYm: ym }
    ]
  }));
  const s = await page.evaluate(() => window.__pps.snap());
  expect(s.got).toBe(true);
  // Источник part при day allSave: earmark только pending rules 3000, не вся выплата
  expect(s.earm).toBe(3000);
});

test('без дневного плана — не предлагаем', async ({ page }) => {
  const T = PAYDAY;
  await open(page, baseState(T, {
    simple: true,
    dayLimit: 0,
    incomes: [],
    rules: [],
    entries: [{ id: 'e0', type: 'e', amt: 10, cat: 'prod', date: T, note: 'x', acc: 'main' }]
  }));
  const s = await page.evaluate(() => window.__pps.snap());
  expect(s.spare).toBeNull();
  expect(s.tip).toBeNull();
});

test('изменение баланса между показом и подтверждением', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  await open(page, baseState(T, {
    simple: true,
    dayLimit: 200,
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 30000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 100 }
    ],
    incomes: [{ id: 'sal', name: 'Зарплата', amt: 10000, day, acc: 'main' }],
    rules: [],
    entries: [
      { id: 'inc1', type: 'i', amt: 10000, cat: 'salary', date: T, note: 'З', acc: 'main', iid: 'sal', payYm: T.slice(0, 7) }
    ],
    payAllSave: {},
    payDays: [day, ((day % 28) + 1)]
  }));
  const first = await page.evaluate(() => window.__pps.snap());
  expect(first.spare).toBeGreaterThan(40);
  expect(first.tip).not.toBeNull();
  expect(first.tip.left).toBe(first.spare);

  await page.evaluate(n => window.__pps.burn(n), first.spare - 40);
  const after = await page.evaluate(() => window.__pps.snap());
  expect(after.spare).toBeLessThanOrEqual(40);
  if (after.spare == null || after.spare < 1) expect(after.tip).toBeNull();
  else expect(after.tip.left).toBe(after.spare);
});

test('после Пропустить повторно не предлагаем', async ({ page }) => {
  const T = PAYDAY;
  const day = +T.slice(8);
  const other = day >= 28 ? 1 : day + 1;
  await open(page, baseState(T, {
    dayLimit: 50,
    accounts: [
      { id: 'main', name: 'Основная', type: 'main', start: 20000 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [],
    rules: [],
    simple: true,
    payDays: [day, other],
    entries: [{ id: 'e1', type: 'e', amt: 10, cat: 'prod', date: T, note: 'x', acc: 'main' }]
  }));
  expect((await page.evaluate(() => window.__pps.snap())).tip).not.toBeNull();
  await page.evaluate(() => window.__pps.setNote('skip'));
  expect((await page.evaluate(() => window.__pps.snap())).tip).toBeNull();
});

test('монстрик показывает факт зарплаты, раскладку и излишек, подтверждение проверяет новый остаток', async ({ page }) => {
  const T = '2026-11-25';
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12));
  const entries = [{ id: 'expense', type: 'e', amt: 10, cat: 'prod', date: T, acc: 'main' }];
  const receipts = [...entries, { id: 'receipt', type: 'i', amt: 50000, cat: 'salary', date: T, acc: 'main', iid: 'sal', payYm: T.slice(0, 7) }];
  const update = data => page.evaluate(data => window.__pps.update(data), data);
  await open(page, baseState(T, {
    simple: true, dayLimit: 2000, pet: { name: 'Пуш' }, rules: [],
    accounts: [{ id: 'main', type: 'main', start: 0 }, { id: 'pig', type: 'save', name: 'Подушка', start: 0 }],
    incomes: [
      { id: 'sal', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' },
      { id: 'next', name: 'Зарплата', amt: 50000, day: 10, acc: 'main' },
    ],
    entries,
  }));
  const card = page.locator('.card.monster');
  const offer = card.getByRole('button', { name: 'Отложить', exact: true });
  await expect(card).toContainText('Сегодня день зарплаты! Ждём пополнения');
  await expect(card.locator('[data-mood]')).toHaveAttribute('data-mood','joy');
  await expect(card.locator('image.gl-sprite')).toHaveAttribute('data-gl-frame','react');
  await expect(card).toContainText('Пуш');
  await expect(card.getByRole('button', { name: 'Сменить', exact: true })).toBeVisible();
  await expect(offer).toHaveCount(0);

  await update({ entries: receipts, planCalc: { inc: 50000, fixed: 50000 } });
  await expect(card).toContainText('Ура-а-а! Зарплатка пришла!');
  await update({ payoutPrefs: { 'src:sal': { mode: 'all', allRest: 'rules' } } });
  await expect(card).toContainText('Сегодня кормим копилки! А денежки на жизнь бережём до следующей зарплаты');
  await expect(offer).toHaveCount(0);

  await update({ payoutPrefs: {}, rules: [{ id: 'r1', name: 'В подушку', amt: 10000, day: 25, acc: 'pig' }] });
  await expect(card).toContainText('Часть зарплатки — копилкам, остальное оставим на жизнь');
  await update({ rules: [], planCalc: null, dayLimit: 4000 });
  await expect(card).toContainText('Зарплатка пришла! Пока оставим денежки на жизнь');
  await update({ dayLimit: 2000 });
  await expect(card).toContainText(/Ух ты! Можно отложить до 19\s990 ₽, и на жизнь по плану хватит. Отложим\?/);
  await offer.click();
  await expect(page.locator('#f_amt')).toHaveValue('19990');
  await page.evaluate(() => window.__pps.burn(10000));
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#f_err')).toHaveText(/Сейчас можно безопасно отложить не больше 9\s990 ₽/);
  await page.evaluate(() => window.__pps.burn(10000));
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#f_err')).toContainText('Безопасного излишка уже нет');
  await page.locator('#fm [data-a=close]').click();

  await update({ entries: receipts });
  await card.getByRole('button', { name: 'Пропустить', exact: true }).click();
  await expect(offer).toHaveCount(0);

  await update({ payNote: null });
  await offer.click();
  await page.fill('#f_amt', '5000');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov')).toBeHidden();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(saved.entries.filter(e => e.type === 't')).toEqual([
    expect.objectContaining({ amt: 5000, from: 'main', to: 'pig' }),
  ]);
});

test('явный «По плану» (occ): spare считается, tip нет, обычная реплика дня; следующая выплата без suppress', async ({ page }) => {
  const T = '2026-11-25';
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12));
  await open(page, baseState(T, {
    simple: true, dayLimit: 2000, pet: { name: 'Пуш' },
    accounts: [
      { id: 'main', type: 'main', start: 0 },
      { id: 'pig', type: 'save', name: 'Подушка', start: 0 }
    ],
    incomes: [
      { id: 'sal', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' },
      { id: 'next', name: 'Зарплата', amt: 50000, day: 10, acc: 'main' }
    ],
    rules: [{ id: 'r1', name: 'В подушку', amt: 10000, day: 25, acc: 'pig' }],
    entries: [
      { id: 'expense', type: 'e', amt: 10, cat: 'prod', date: T, acc: 'main' },
      { id: 'receipt', type: 'i', amt: 50000, cat: 'salary', date: T, acc: 'main', iid: 'sal', payYm: '2026-11' }
    ],
    payoutPrefs: {}
  }));

  const occ = await page.evaluate(() => {
    const T = window.__pps.snap().T;
    const key = window.__pps.payKeyToday();
    window.__pps.addTransfer({
      id: 't1', type: 't', amt: 10000, date: T, payYm: T.slice(0, 7), rule: 'r1', from: 'main', to: 'pig', payKey: key
    });
    window.__pps.update({});
    return key;
  });
  expect(occ).toBeTruthy();

  let r = await page.evaluate(() => ({
    spare: __schPayPraise.spare(),
    tip: __schPayPraise.check(),
    pet: __schPayPraise.pet(),
    life: __schPayPraise.lifeChosen()
  }));
  expect(r.life).toBe(false);
  expect(r.spare).toBeGreaterThan(0);
  expect(r.tip).not.toBeNull();
  const spareBefore = r.spare;

  await page.evaluate((occ) => {
    window.__pps.update({
      payoutPrefs: { ['occ:' + occ]: { mode: 'part', surplusPolicy: 'life' } }
    });
  }, occ);

  r = await page.evaluate(() => ({
    spare: __schPayPraise.spare(),
    tip: __schPayPraise.check(),
    pet: __schPayPraise.pet(),
    life: __schPayPraise.lifeChosen()
  }));
  expect(r.life).toBe(true);
  expect(r.spare).toBe(spareBefore);
  expect(r.tip).toBeNull();
  expect(r.pet).toBeNull();
  await expect(page.locator('.card.monster')).not.toContainText('Часть зарплатки');
  await expect(page.locator('.card.monster').getByRole('button', { name: 'Отложить', exact: true })).toHaveCount(0);

  await page.reload();
  await page.waitForFunction(() => window.__pps && window.__schOk);
  r = await page.evaluate(() => ({
    tip: __schPayPraise.check(),
    pet: __schPayPraise.pet(),
    life: __schPayPraise.lifeChosen(),
    spare: __schPayPraise.spare()
  }));
  expect(r.life).toBe(true);
  expect(r.spare).toBe(spareBefore);
  expect(r.tip).toBeNull();
  expect(r.pet).toBeNull();

  /* day part без occ — tip снова */
  await page.evaluate(() => {
    window.__pps.update({ payoutPrefs: { 'day:25': { mode: 'part', surplusPolicy: 'life' } } });
  });
  r = await page.evaluate(() => ({ tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen() }));
  expect(r.life).toBe(false);
  expect(r.tip).not.toBeNull();

  const merged = await page.evaluate((occ) => window.__pps.merge3(
    { payoutPrefs: {} },
    { payoutPrefs: { ['occ:' + occ]: { mode: 'part', surplusPolicy: 'life' } } },
    { payoutPrefs: { 'day:5': { mode: 'all', allRest: 'rules' } } }
  ).payoutPrefs, occ);
  expect(merged['occ:' + occ].mode).toBe('part');
  expect(merged['day:5'].mode).toBe('all');

  /* prefs другого occ не глушат tip текущей выплаты */
  await page.evaluate(() => {
    window.__pps.update({
      payoutPrefs: { 'occ:other@2099-01#1': { mode: 'part', surplusPolicy: 'life' } }
    });
  });
  r = await page.evaluate(() => ({ tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen() }));
  expect(r.life).toBe(false);
  expect(r.tip).not.toBeNull();

  /* голый occ mode:part без surplusPolicy:life — не явный «на жизнь», tip остаётся */
  await page.evaluate((occ) => {
    window.__pps.update({ payoutPrefs: { ['occ:' + occ]: { mode: 'part' } } });
  }, occ);
  r = await page.evaluate(() => ({ tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen(), spare: __schPayPraise.spare() }));
  expect(r.life).toBe(false);
  expect(r.spare).toBe(spareBefore);
  expect(r.tip).not.toBeNull();

  await page.evaluate((occ) => {
    window.__pps.update({ payoutPrefs: { ['occ:' + occ]: { mode: 'part', surplusPolicy: 'rules' } } });
  }, occ);
  r = await page.evaluate(() => ({ tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen() }));
  expect(r.life).toBe(false);
  expect(r.tip).not.toBeNull();
});

test('два работодателя в один день и следующая дата выплаты: life только у явного occ', async ({ page }) => {
  const T = '2026-11-25';
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12));
  await open(page, baseState(T, {
    simple: true, dayLimit: 2000, pet: { name: 'Пуш' },
    accounts: [
      { id: 'main', type: 'main', start: 0 },
      { id: 'pig', type: 'save', name: 'Подушка', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Работа А', amt: 30000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'Работа Б', amt: 20000, day: 25, acc: 'main' },
      { id: 'next', name: 'Аванс', amt: 40000, day: 10, acc: 'main' }
    ],
    rules: [{ id: 'r1', name: 'В подушку', amt: 5000, day: 25, acc: 'pig' }],
    entries: [
      { id: 'expense', type: 'e', amt: 10, cat: 'prod', date: T, acc: 'main' },
      { id: 'ia', type: 'i', amt: 30000, cat: 'salary', date: T, acc: 'main', iid: 'jobA', payYm: '2026-11' },
      { id: 'ib', type: 'i', amt: 20000, cat: 'salary', date: T, acc: 'main', iid: 'jobB', payYm: '2026-11' }
    ],
    payoutPrefs: {}
  }));

  const keys = await page.evaluate(() => window.__pps.payKeysToday());
  expect(keys.length).toBe(2);
  const [occA, occB] = keys;
  expect(occA).not.toBe(occB);

  let r = await page.evaluate(() => ({
    spare: __schPayPraise.spare(), tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen()
  }));
  expect(r.life).toBe(false);
  expect(r.spare).toBeGreaterThan(0);
  expect(r.tip).not.toBeNull();
  const spareSameDay = r.spare;

  /* явный life только у A — глушит tip дня (spare общий), B без life не спасает */
  await page.evaluate((occA) => {
    window.__pps.update({
      payoutPrefs: { ['occ:' + occA]: { mode: 'part', surplusPolicy: 'life' } }
    });
  }, occA);
  r = await page.evaluate(() => ({
    tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen(), spare: __schPayPraise.spare()
  }));
  expect(r.life).toBe(true);
  expect(r.spare).toBe(spareSameDay);
  expect(r.tip).toBeNull();

  /* у A только mode:part, у B life нет — tip снова */
  await page.evaluate((occA) => {
    window.__pps.update({ payoutPrefs: { ['occ:' + occA]: { mode: 'part' } } });
  }, occA);
  r = await page.evaluate(() => ({ tip: __schPayPraise.check(), life: __schPayPraise.lifeChosen() }));
  expect(r.life).toBe(false);
  expect(r.tip).not.toBeNull();

  /* сохраняем life за ноябрьскую A и переходим на 10 декабря — новая выплата */
  await page.evaluate(({ occA, T }) => {
    const data = JSON.parse(localStorage.getItem('podkopka-v1'));
    data.payoutPrefs = { ['occ:' + occA]: { mode: 'part', surplusPolicy: 'life' } };
    data.payNote = null;
    data.entries = data.entries.concat([{
      id: 'inext', type: 'i', amt: 40000, cat: 'salary', date: '2026-12-10', acc: 'main', iid: 'next', payYm: '2026-12'
    }]);
    data.entries.push({
      id: 'tprev', type: 't', amt: 5000, date: T, payYm: '2026-11', rule: 'r1', from: 'main', to: 'pig', payKey: occA
    });
    localStorage.setItem('podkopka-v1', JSON.stringify(data));
  }, { occA, T });

  await page.clock.setFixedTime(new Date(2026, 11, 10, 12));
  await page.reload();
  await page.waitForFunction(() => window.__pps && window.__schOk);

  r = await page.evaluate(() => ({
    T: window.__pps.snap().T,
    keys: window.__pps.payKeysToday(),
    tip: __schPayPraise.check(),
    life: __schPayPraise.lifeChosen(),
    spare: __schPayPraise.spare(),
    prefs: JSON.parse(localStorage.getItem('podkopka-v1')).payoutPrefs
  }));
  expect(r.T).toBe('2026-12-10');
  expect(r.keys.length).toBe(1);
  expect(r.keys[0]).not.toBe(occA);
  expect(r.prefs['occ:' + occA].surplusPolicy).toBe('life');
  expect(r.life).toBe(false);
  expect(r.spare).toBeGreaterThan(0);
  expect(r.tip).not.toBeNull();
});

test('в ожидании зарплаты каждый из 20 монстриков показывает свой кадр радости', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page,baseState(PAYDAY,{}));
  const card=page.locator('.card.monster'), frame=card.locator('image.gl-sprite');
  const kinds=['fluff','puff','slime','rat','mouse','frog','duck','cat','skel','skelf',
    'straw','cher','rozhastik','octopus','one_eye','tonguey','puhlik','rozhok','ushastik','listik'];
  await expect(card).toContainText('Сегодня день зарплаты! Ждём пополнения');
  await expect(card.getByRole('button',{name:'Отложить',exact:true})).toHaveCount(0);
  for(const kind of kinds){
    await page.evaluate(kind=>window.__pps.update({pet:{kind}}),kind);
    await expect(frame).toHaveAttribute('href','assets/glossy/frames/'+kind+'/react.png');
    const res=await page.request.get('/assets/glossy/frames/'+kind+'/react.png');
    expect(res.ok(),kind).toBe(true);
  }
  expect((await page.evaluate(()=>window.__pps.snap())).got).toBe(false);
});

test('раннюю выплату не предлагают раскладывать снова в плановый день, незакрытые строки и второй приход не теряются', async ({page}) => {
  const T=PAYDAY, ym=T.slice(0,7), day=+T.slice(8), early=ym+'-07';
  const receipts=[{id:'early',type:'i',cat:'salary',iid:'sal',date:early,payYm:ym,acc:'main',amt:1000}];
  await open(page,baseState(T,{dayLimit:50,
    incomes:[{id:'sal',name:'А',amt:1000,day,acc:'main'},{id:'second',name:'Б',amt:500,day,acc:'main'}],
    rules:[{id:'r',name:'Запас',amt:300,day,acc:'pig'}], entries:receipts
  }));
  const key=await page.evaluate(()=>__pps.payKeyToday());
  const first={id:'first',type:'t',amt:100,from:'main',to:'pig',rule:'r',date:early,payYm:ym,payKey:key};
  const second={id:'second-got',type:'i',cat:'salary',iid:'second',amt:500,date:T,payYm:ym,acc:'main'};
  await page.evaluate(({key,entries})=>__pps.update({payoutPrefs:{['occ:'+key]:{mode:'part',surplusPolicy:'life'}},entries}),{key,entries:[...receipts,first]});
  expect((await page.evaluate(()=>__schPayPraise.pet())).pending).toBe(true);
  await page.evaluate(entries=>__pps.update({entries}),[...receipts,first,second]);
  expect(await page.evaluate(()=>__schPayPraise.pet())).not.toBeNull();
  const finished=[...receipts,first,second,{...first,id:'rest',amt:200,date:T}];
  await page.evaluate(entries=>__pps.update({entries}),finished);
  expect(await page.evaluate(()=>__schPayPraise.pet())).toBeNull();
  const before=await page.evaluate(()=>localStorage.getItem('podkopka-v1'));
  await page.reload();await page.waitForFunction(()=>window.__pps&&window.__schOk);
  expect(await page.evaluate(()=>__schPayPraise.pet())).toBeNull();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).entries)).toEqual(JSON.parse(before).entries);
});
