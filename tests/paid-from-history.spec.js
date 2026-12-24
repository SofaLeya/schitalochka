/**
 * UX «Оплачено»: выбрать расход из истории или записать новую оплату.
 * Без автопривязки; один расход закрывает один экземпляр платежа.
 */
const { test, expect } = require('@playwright/test');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';

async function openApp(page, payload, clock = '2026-12-22') {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__PH={
      setT(d){T=d;save();render()},
      run(code){try{return eval('('+code+')()')}catch(e){return {__err:String(e&&e.message||e)}}}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  const base = Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
    mrate: {}, incomes: [], rules: [], rare: [], entries: [], periods: [],
    potPlans: {}, carry: [], skips: [], markSkip: [], payoutPrefs: {}, ruleZero: {},
    accounts: [
      { id: 'm', name: 'Карта', type: 'main', start: 100000 },
      { id: 's', name: 'Резерв', type: 'save', start: 20000 },
    ],
    recur: [],
  }, payload);
  await page.goto('/index.html');
  await page.evaluate(({ key, payload }) => {
    localStorage.setItem(key, JSON.stringify(payload));
  }, { key: KEY, payload: base });
  await page.reload();
  await page.waitForFunction(() => window.__PH);
  await page.evaluate(d => window.__PH.setT(d), clock);
}

function run(page, fn) {
  return page.evaluate(code => window.__PH.run(code), fn.toString()).then(x => {
    if (x && x.__err) throw new Error(x.__err);
    return x;
  });
}

async function goPayments(page) {
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  const menu = page.getByRole('group', { name: 'Разделы плана' });
  if (await menu.count()) await menu.getByRole('button', { name: 'Платежи', exact: true }).click();
  else await page.getByRole('button', { name: 'Платежи', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'К оплате' })).toBeVisible();
}

function bill(page, id, date) {
  return page.locator('[data-plan-date="' + date + '"][data-bill-occurrence="' + id + '"]');
}

async function openPaid(page, id, date) {
  const row = bill(page, id, date);
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Оплачено', exact: true }).click();
  const sheet = page.locator('#ov .sheet');
  await expect(sheet.getByRole('button', { name: 'Выбрать из истории' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Записать новую оплату' })).toBeVisible();
  return sheet;
}

async function setCashDate(page, iso) {
  await page.locator('#f_date').evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, iso);
}

async function unmark(page, id, date) {
  const fold = page.locator('[data-a=fold][data-v=planBillsMarked]');
  await expect(fold).toBeVisible();
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
  }
  const row = bill(page, id, date);
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Отменить оплату', exact: true }).click();
}

const chatgpt = { id: 'gpt', name: 'ChatGPT', amt: 2300, day: 20, cat: 'subs' };
const zhpt = { id: 'zh', name: 'ЖПТ', amt: 2399, day: 21, cat: 'subs' };

test('два действия без автопривязки; список показывает дату, имя, сумму и счёт', async ({ page }) => {
  await openApp(page, {
    recur: [chatgpt],
    entries: [{ id: 'e1', type: 'e', amt: 2300, date: '2026-12-18', note: 'ChatGPT Plus', cat: 'subs', acc: 'm' }],
  });
  await goPayments(page);
  const before = await run(page, () => ({ n: S.entries.length, done: doneFor('rid', 'gpt', '2026-12'), bal: accBalN(accById('m')) }));
  const sheet = await openPaid(page, 'gpt', '2026-12-20');
  await expect(sheet).toContainText('ChatGPT');
  await expect(sheet).toContainText('20 декабря');
  expect(await run(page, () => S.entries[0].rid || null)).toBeNull();
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  const row = sheet.getByRole('button', { name: /ChatGPT Plus/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText('18 дек 2026');
  await expect(row).toContainText('2 300');
  await expect(row).toContainText('Свободные деньги');
  expect(await run(page, () => ({ n: S.entries.length, done: doneFor('rid', 'gpt', '2026-12'), rid: S.entries[0].rid || null }))).toEqual({ n: 1, done: false, rid: null });
  expect(before.bal).toBe(await run(page, () => accBalN(accById('m'))));
});

test('ChatGPT и ЖПТ не объединяются; один расход закрывает один платёж', async ({ page }) => {
  await openApp(page, {
    recur: [chatgpt, zhpt],
    entries: [{ id: 'e1', type: 'e', amt: 2300, date: '2026-12-20', note: 'ChatGPT', cat: 'subs', acc: 'm' }],
  });
  await goPayments(page);
  let sheet = await openPaid(page, 'zh', '2026-12-21');
  await expect(sheet).toContainText('ЖПТ');
  await expect(sheet).toContainText('21 декабря');
  await expect(sheet).not.toContainText('Закрываем платёж со сроком 20 декабря');
  await sheet.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
  expect(await run(page, () => [doneFor('rid', 'gpt', '2026-12'), doneFor('rid', 'zh', '2026-12')])).toEqual([false, false]);

  sheet = await openPaid(page, 'gpt', '2026-12-20');
  await expect(sheet).toContainText('ChatGPT');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /ChatGPT/ }).click();
  expect(await run(page, () => ({
    n: S.entries.length,
    gpt: doneFor('rid', 'gpt', '2026-12'),
    zh: doneFor('rid', 'zh', '2026-12'),
    rid: S.entries[0].rid,
    payYm: S.entries[0].payYm,
  }))).toEqual({ n: 1, gpt: true, zh: false, rid: 'gpt', payYm: '2026-12' });

  sheet = await openPaid(page, 'zh', '2026-12-21');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet.getByRole('button', { name: /ChatGPT/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Назад' }).click();
  await sheet.getByRole('button', { name: 'Записать новую оплату' }).click();
  await page.locator('#fm button[type=submit]').click();
  expect(await run(page, () => ({
    n: S.entries.length,
    gpt: doneFor('rid', 'gpt', '2026-12'),
    zh: doneFor('rid', 'zh', '2026-12'),
    rids: S.entries.map(e => e.rid).sort(),
  }))).toEqual({ n: 2, gpt: true, zh: true, rids: ['gpt', 'zh'] });
});

test('оплата за 5 дней раньше и позже, граница месяца и года', async ({ page }) => {
  await openApp(page, {
    recur: [
      { id: 'early', name: 'Ранний', amt: 800, day: 20, cat: 'other' },
      { id: 'late', name: 'Поздний', amt: 810, day: 20, cat: 'other' },
      { id: 'mon', name: 'Месяц', amt: 820, day: 2, cat: 'other' },
      { id: 'yr', name: 'Год', amt: 830, day: 3, cat: 'other' },
    ],
    entries: [
      { id: 'eEarly', type: 'e', amt: 800, date: '2026-12-15', note: 'Ранний', cat: 'other', acc: 'm' },
      { id: 'eLate', type: 'e', amt: 810, date: '2026-12-25', note: 'Поздний', cat: 'other', acc: 'm' },
      { id: 'eMon', type: 'e', amt: 820, date: '2026-11-28', note: 'Месяц', cat: 'other', acc: 'm' },
      { id: 'eYr', type: 'e', amt: 830, date: '2026-12-29', note: 'Год', cat: 'other', acc: 's' },
    ],
  }, '2026-12-26');
  await goPayments(page);

  let sheet = await openPaid(page, 'early', '2026-12-20');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Ранний/ }).click();

  sheet = await openPaid(page, 'late', '2026-12-20');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Поздний/ }).click();

  sheet = await openPaid(page, 'mon', '2026-12-02');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Месяц/ }).click();

  await run(page, () => { T = '2027-01-02'; save(); render(); });
  await goPayments(page);
  sheet = await openPaid(page, 'yr', '2027-01-03');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet.getByRole('button', { name: /Год/ })).toContainText('Резерв');
  await sheet.getByRole('button', { name: /Год/ }).click();

  const x = await run(page, () => S.entries.map(e => [e.id, e.date, e.amt, e.acc, e.rid, e.payYm]));
  expect(x).toEqual([
    ['eEarly', '2026-12-15', 800, 'm', 'early', '2026-12'],
    ['eLate', '2026-12-25', 810, 'm', 'late', '2026-12'],
    ['eMon', '2026-11-28', 820, 'm', 'mon', '2026-12'],
    ['eYr', '2026-12-29', 830, 's', 'yr', '2027-01'],
  ]);
});

test('два кандидата, другая сумма и категория — поиск вручную', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'net', name: 'Интернет', amt: 700, day: 18, cat: 'conn' }],
    entries: [
      { id: 'a', type: 'e', amt: 700, date: '2026-12-17', note: 'Интернет дом', cat: 'conn', acc: 'm' },
      { id: 'b', type: 'e', amt: 690, date: '2026-12-19', note: 'Интернет офис', cat: 'conn', acc: 's' },
      { id: 'c', type: 'e', amt: 150, date: '2026-12-01', note: 'Пятёрочка', cat: 'prod', acc: 'm' },
    ],
  });
  await goPayments(page);
  const sheet = await openPaid(page, 'net', '2026-12-18');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet.getByRole('button', { name: /Интернет дом/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Интернет офис/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Пятёрочка/ })).toHaveCount(0);
  await page.fill('#bill_q', 'Пятёрочка');
  await expect(sheet.getByRole('button', { name: /Пятёрочка/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Пятёрочка/ })).toContainText('Продукты');
  await page.fill('#bill_q', '01.12.2026');
  await expect(sheet.getByRole('button', { name: /Пятёрочка/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Интернет дом/ })).toHaveCount(0);
  await page.fill('#bill_q', 'Продукты');
  await expect(sheet.getByRole('button', { name: /Пятёрочка/ })).toBeVisible();
});

test('привязка сохраняет дату, сумму, счёт и funding; отмена отвязывает', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'rent', name: 'Аренда', amt: 10000, day: 20, cat: 'home' }],
    entries: [{
      id: 'paid', type: 'e', amt: 10000, date: '2026-12-16', note: 'Аренда', cat: 'home', acc: 'm',
      funding: [
        { acc: 'm', amt: 7000, nat: 7000, cur: 'RUB' },
        { acc: 's', amt: 3000, nat: 3000, cur: 'RUB' },
      ],
    }],
  });
  const before = await run(page, () => [accBalN(accById('m')), accBalN(accById('s')), S.entries.length]);
  await goPayments(page);
  const sheet = await openPaid(page, 'rent', '2026-12-20');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet.getByRole('button', { name: /Аренда/ })).toContainText('Свободные деньги, Резерв');
  await sheet.getByRole('button', { name: /Аренда/ }).click();
  let s = await run(page, () => ({
    n: S.entries.length,
    e: (({ id, date, amt, acc, funding, rid, payYm, recurLinked }) =>
      ({ id, date, amt, acc, funding, rid, payYm, recurLinked }))(S.entries[0]),
    bal: [accBalN(accById('m')), accBalN(accById('s'))],
    done: doneFor('rid', 'rent', '2026-12'),
  }));
  expect(s.n).toBe(1);
  expect(s.e).toMatchObject({
    id: 'paid', date: '2026-12-16', amt: 10000, acc: 'm', rid: 'rent', payYm: '2026-12', recurLinked: 1,
  });
  expect(s.e.funding.map(p => [p.acc, p.amt])).toEqual([['m', 7000], ['s', 3000]]);
  expect(s.bal).toEqual(before.slice(0, 2));
  expect(s.done).toBe(true);

  await unmark(page, 'rent', '2026-12-20');
  s = await run(page, () => ({
    n: S.entries.length,
    e: S.entries[0],
    done: doneFor('rid', 'rent', '2026-12'),
    bal: [accBalN(accById('m')), accBalN(accById('s'))],
  }));
  expect(s.n).toBe(1);
  expect(s.e.rid).toBeUndefined();
  expect(s.e.payYm).toBeUndefined();
  expect(s.e.date).toBe('2026-12-16');
  expect(s.e.funding.map(p => [p.acc, p.amt])).toEqual([['m', 7000], ['s', 3000]]);
  expect(s.done).toBe(false);
  expect(s.bal).toEqual(before.slice(0, 2));
});

test('новая оплата: фактическая дата и счёт; срок плана тот же; reload', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other', acc: 'm' }],
  }, '2026-12-28');
  await goPayments(page);
  const sheet = await openPaid(page, 'ins', '2027-01-05');
  await expect(sheet).toContainText('Страховка');
  await sheet.getByRole('button', { name: 'Записать новую оплату' }).click();
  await expect(page.locator('#f_date')).toHaveValue('2026-12-28');
  await expect(page.getByText('Плановый срок 5 января не меняется')).toBeVisible();
  await setCashDate(page, '2026-12-27');
  await page.selectOption('#f_acc', 's');
  await page.locator('#fm button[type=submit]').click();
  let s = await run(page, () => ({
    e: S.entries.map(x => ({ date: x.date, acc: x.acc, payYm: x.payYm, amt: x.amt, rid: x.rid })),
    jan: doneFor('rid', 'ins', '2027-01'),
    dec: doneFor('rid', 'ins', '2026-12'),
    plan: plannedItems(T, 70).filter(x => x.id === 'ins').map(x => x.date),
    balS: accBalN(accById('s')),
    balM: accBalN(accById('m')),
  }));
  expect(s.e).toEqual([{ date: '2026-12-27', acc: 's', payYm: '2027-01', amt: 1200, rid: 'ins' }]);
  expect(s.jan).toBe(true);
  expect(s.dec).toBe(false);
  expect(s.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual([]);
  expect(s.balS).toBe(18800);
  expect(s.balM).toBe(100000);

  await page.reload();
  await page.waitForFunction(() => window.__PH);
  await page.evaluate(() => window.__PH.setT('2026-12-28'));
  s = await run(page, () => ({
    n: S.entries.length,
    date: S.entries[0].date,
    payYm: S.entries[0].payYm,
    jan: doneFor('rid', 'ins', '2027-01'),
  }));
  expect(s).toEqual({ n: 1, date: '2026-12-27', payYm: '2027-01', jan: true });
});

test('несколько дат одного правила: расход не закрывает соседний срок', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'w', name: 'Тренировка', amt: 400, cat: 'other', day: 1, repeat: { n: 5, unit: 'day', first: '2026-12-01', from: '2026-12-01' } }],
    entries: [{ id: 'gym', type: 'e', amt: 400, date: '2026-12-01', note: 'Тренировка', cat: 'other', acc: 'm' }],
  }, '2026-12-06');
  await goPayments(page);
  let sheet = await openPaid(page, 'w~r~2026-12-01', '2026-12-01');
  await expect(sheet).toContainText('1 декабря');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Тренировка/ }).click();
  expect(await run(page, () => [
    doneFor('rid', 'w~r~2026-12-01', '2026-12'),
    doneFor('rid', 'w~r~2026-12-06', '2026-12'),
    S.entries[0].recurOn,
  ])).toEqual([true, false, '2026-12-01']);

  sheet = await openPaid(page, 'w~r~2026-12-06', '2026-12-06');
  await expect(sheet).toContainText('6 декабря');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet.getByRole('button', { name: /Тренировка/ })).toHaveCount(0);
});

test('reload после привязки из истории сохраняет срок, дату и баланс', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'net', name: 'Интернет', amt: 700, day: 18, cat: 'conn' }],
    entries: [{ id: 'e1', type: 'e', amt: 700, date: '2026-12-16', note: 'Интернет', cat: 'conn', acc: 's' }],
  });
  const bal = await run(page, () => [accBalN(accById('m')), accBalN(accById('s')), S.entries.length]);
  await goPayments(page);
  const sheet = await openPaid(page, 'net', '2026-12-18');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Интернет/ }).click();
  await page.reload();
  await page.waitForFunction(() => window.__PH);
  await page.evaluate(() => window.__PH.setT('2026-12-22'));
  expect(await run(page, () => ({
    n: S.entries.length,
    e: (({ id, date, amt, acc, rid, payYm, recurLinked }) =>
      ({ id, date, amt, acc, rid, payYm, linked: !!recurLinked }))(S.entries[0]),
    done: doneFor('rid', 'net', '2026-12'),
    bal: [accBalN(accById('m')), accBalN(accById('s'))],
  }))).toEqual({
    n: 1,
    e: { id: 'e1', date: '2026-12-16', amt: 700, acc: 's', rid: 'net', payYm: '2026-12', linked: true },
    done: true,
    bal: bal.slice(0, 2),
  });
});

test('ЖПТ не закрывается тратой ChatGPT без явного выбора', async ({ page }) => {
  await openApp(page, {
    recur: [chatgpt, zhpt],
    entries: [{ id: 'e1', type: 'e', amt: 2300, date: '2026-12-20', note: 'ChatGPT', cat: 'subs', acc: 'm' }],
  });
  await goPayments(page);
  const sheet = await openPaid(page, 'zh', '2026-12-21');
  await expect(sheet).toContainText('ЖПТ');
  await expect(sheet).toContainText('21 декабря');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await expect(sheet).toContainText('Закрываем платёж со сроком 21 декабря');
  expect(await run(page, () => [doneFor('rid', 'gpt', '2026-12'), doneFor('rid', 'zh', '2026-12'), S.entries[0].rid || null])).toEqual([false, false, null]);
  await sheet.getByRole('button', { name: 'Назад' }).click();
  await sheet.getByRole('button', { name: 'Отмена' }).click();
  expect(await run(page, () => [S.entries.length, doneFor('rid', 'gpt', '2026-12'), doneFor('rid', 'zh', '2026-12')])).toEqual([1, false, false]);
});

test('отмена и повторная отметка не задваивают историю', async ({ page }) => {
  await openApp(page, {
    recur: [{ id: 'net', name: 'Интернет', amt: 700, day: 18, cat: 'conn' }],
    entries: [{ id: 'e1', type: 'e', amt: 700, date: '2026-12-18', note: 'Интернет', cat: 'conn', acc: 'm' }],
  });
  const bal = await run(page, () => accBalN(accById('m')));
  await goPayments(page);
  let sheet = await openPaid(page, 'net', '2026-12-18');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Интернет/ }).click();
  await unmark(page, 'net', '2026-12-18');
  sheet = await openPaid(page, 'net', '2026-12-18');
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: /Интернет/ }).click();
  expect(await run(page, () => [S.entries.length, S.entries[0].rid, accBalN(accById('m')), doneFor('rid', 'net', '2026-12')])).toEqual([1, 'net', bal, true]);
});

test('мобильный экран 320: шит оплаты без горизонтального переполнения', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page, {
    recur: [chatgpt, zhpt],
    entries: [
      { id: 'e1', type: 'e', amt: 2300, date: '2026-12-18', note: 'ChatGPT Plus длинное название из выписки банка', cat: 'subs', acc: 'm' },
      { id: 'e2', type: 'e', amt: 2290, date: '2026-12-21', note: 'OpenAI', cat: 'other', acc: 's' },
    ],
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await goPayments(page);
  const sheet = await openPaid(page, 'gpt', '2026-12-20');
  expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await expect(sheet.getByRole('button', { name: /ChatGPT Plus/ })).toBeVisible();
});
