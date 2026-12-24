const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('payout-income-link probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__piProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__piProbe());
}

const patch = (page, o) => page.evaluate(o => {
  const d = JSON.parse(localStorage.getItem('podkopka-v1'));
  Object.assign(d, o);
  localStorage.setItem('podkopka-v1', JSON.stringify(d));
}, o);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1') || '{}'));

async function boot(page) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
}

function ymDay() {
  const t = new Date();
  const ym = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
  const day = Math.min(28, t.getDate());
  const date = ym + '-' + String(day).padStart(2, '0');
  const today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  return { t, ym, day, date, today };
}

function liveBal(st) {
  return (st.accounts || []).filter(a => a.type === 'main' || (a.type === 'other' && a.live)).reduce((sum, a) => {
    let b = +a.start || 0;
    (st.entries || []).forEach(e => {
      if (e.nobal || e.hist) return;
      if (e.type === 't') { if (e.from === a.id) b -= +e.amt || 0; if (e.to === a.id) b += +e.amt || 0; }
      else if (e.type === 'e' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b -= +e.amt || 0;
      else if (e.type === 'i' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b += +e.amt || 0;
    });
    return sum + b;
  }, 0);
}

async function seedUnmarked(page, extra) {
  const { ym, day, date } = ymDay();
  await patch(page, Object.assign({
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'a1', name: 'Карта', type: 'main', start: 20000 },
      { id: 'k1', name: 'Подкопка', type: 'save', start: 0 }
    ],
    incomes: [{ id: 'i1', name: 'Аванс', amt: 8000, day, acc: 'a1' }],
    rules: [{ id: 'r1', name: 'Подкопка', amt: 1500, day, acc: 'k1' }],
    entries: [], carry: [], skips: [], ruleZero: {}
  }, extra || {}));
  await page.reload();
  return { ym, day, date, today: ymDay().today };
}

async function openPayout(page) {
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  const pending = page.locator('.pot-configured-pending');
  if (await pending.count()) await pending.evaluate(el => { el.open = true; });
  await page.locator('[data-a=applyP]').click();
  await expect(page.locator('#po_inc')).toBeVisible();
}

test('просмотр плана и предварительная раскладка не отмечают доход', async ({ page }) => {
  await boot(page);
  await seedUnmarked(page);
  await page.click('[data-a=tab][data-v=plan]');
  await openPayout(page);
  await expect(page.getByText('Поступление ещё не отмечено')).toBeVisible();
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i')).toHaveLength(0);
  expect(st.entries.filter(e => e.type === 't')).toHaveLength(0);
  await page.locator('[data-a=close]').click();
  expect((await stored(page)).entries.filter(e => e.type === 'i')).toHaveLength(0);
});

test('подтверждение раскладки спрашивает «Деньги уже пришли?» и пишет приход вместе с переводом', async ({ page }) => {
  await boot(page);
  const { date, today } = await seedUnmarked(page);
  await openPayout(page);
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('Деньги уже пришли?');
  await expect(dlg.locator('.pi_amt')).toHaveValue(/8000/);
  await expect(dlg.locator('.pi_date')).toHaveValue(today);
  await expect(dlg.locator('.pi_acc')).toHaveValue('a1');
  await dlg.locator('.pi_amt').fill('7600');
  await dlg.locator('.pi_date').fill(date);
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  const st = await stored(page);
  const inc = st.entries.filter(e => e.type === 'i');
  const tr = st.entries.filter(e => e.type === 't' && e.rule === 'r1');
  expect(inc).toHaveLength(1);
  expect(inc[0]).toMatchObject({ amt: 7600, iid: 'i1', acc: 'a1', date });
  expect(tr).toHaveLength(1);
  expect(tr[0].amt).toBe(1500);
});

test('отмена вопроса о приходе не раскладывает и не пишет доход', async ({ page }) => {
  await boot(page);
  await seedUnmarked(page);
  await openPayout(page);
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await dlg.locator('button.no').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#po_inc')).toBeVisible();
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i' || e.type === 't')).toHaveLength(0);
});

test('повторный клик и reload не задваивают доход и перевод', async ({ page }) => {
  await boot(page);
  await seedUnmarked(page);
  await openPayout(page);
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toHaveCount(1);
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  await page.reload();
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i' && e.iid === 'i1')).toHaveLength(1);
  expect(st.entries.filter(e => e.type === 't' && e.rule === 'r1')).toHaveLength(1);
});

test('если доход уже есть в истории, предлагается привязка без второго зачисления', async ({ page }) => {
  await boot(page);
  const { date } = ymDay();
  await seedUnmarked(page, {
    entries: [{ id: 'hist1', type: 'i', amt: 8000, cat: 'salary', date, note: 'Аванс на карту', acc: 'a1' }]
  });
  const before = liveBal(await stored(page));
  await openPayout(page);
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('Привязать без повторного зачисления');
  await dlg.locator('button.yes').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i')).toHaveLength(1);
  expect(st.entries.find(e => e.id === 'hist1')).toMatchObject({ iid: 'i1', amt: 8000 });
  expect(liveBal(st)).toBe(before - 1500);
});

test('галочка «уже переведено» тоже спрашивает приход', async ({ page }) => {
  await boot(page);
  await seedUnmarked(page);
  await openPayout(page);
  await page.locator('.po_ck').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await dlg.locator('button.no').click();
  expect((await stored(page)).entries.filter(e => e.type === 't' || e.type === 'i')).toHaveLength(0);
  await expect(page.locator('.po_ck')).not.toBeChecked();
  await page.locator('.po_ck').click();
  await expect(page.locator('.dlg.po-inc-dlg')).toBeVisible();
  await page.locator('.dlg.po-inc-dlg button.yes').click();
  await expect(page.locator('.dlg.po-inc-dlg')).toHaveCount(0);
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i' && e.iid === 'i1')).toHaveLength(1);
  expect(st.entries.filter(e => e.type === 't' && e.rule === 'r1')).toHaveLength(1);
});

test('старая раскладка без прихода: предупреждение, без автоденег, «Уже учтена в балансе»', async ({ page }) => {
  await boot(page);
  const { ym, day, date } = ymDay();
  await seedUnmarked(page, {
    accounts: [
      { id: 'a1', name: 'Карта', type: 'main', start: 18500 },
      { id: 'k1', name: 'Подкопка', type: 'save', start: 1500 }
    ],
    entries: [{ id: 't1', type: 't', amt: 1500, date, payYm: ym, rule: 'r1', from: 'a1', to: 'k1', note: 'Подкопка · по плану' }]
  });
  const beforeSt = await stored(page);
  const before = liveBal(beforeSt);
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  const hist = page.locator('.pot-configured-history');
  if (await hist.count()) await hist.evaluate(el => { el.open = true; });
  await expect(page.getByText('поступление не отмечено')).toBeVisible();
  await page.locator('[data-a=editP]').click();
  await expect(page.locator('#po_inc_warn')).toBeVisible();
  await expect(page.locator('#po_inc_warn')).toContainText('Деньги сами не добавим');
  expect((await stored(page)).entries.filter(e => e.type === 'i')).toHaveLength(0);
  await page.locator('[data-a=poIncHeld]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toContainText('Уже учтена в балансе');
  await expect(dlg).toContainText('повторно не зачисляем');
  await dlg.locator('.pi_amt').fill('8000');
  await dlg.locator('.pi_date').fill(date);
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
  const afterSt = await stored(page);
  expect(liveBal(afterSt)).toBe(before);
  expect(afterSt.entries.filter(e => e.type === 'i')).toHaveLength(1);
  expect(afterSt.entries.find(e => e.type === 'i')).toMatchObject({ amt: 8000, iid: 'i1', nobal: true, inBal: true, acc: 'a1' });
  expect(afterSt.entries.filter(e => e.type === 't')).toEqual([expect.objectContaining({ id: 't1', amt: 1500 })]);
  await page.locator('#ov [data-a=close]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
  await page.click('[data-a=tab][data-v=hist]');
  await expect(page.getByText('уже в балансе').first()).toBeVisible();
  await expect(page.getByText('Аванс · уже в балансе')).toBeVisible();
});

test('«Уже учтена в балансе»: прогноз закрыт, статистика видит приход, отмена возвращает ожидание', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 18500 }, { id: 'k1', name: 'Копилка', type: 'save', start: 1500 }];
    S.incomes = [{ id: 'i1', name: 'Зарплата', amt: 8000, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 1500, day: 15, acc: 'k1' }];
    S.entries = [{ id: 't1', type: 't', amt: 1500, date: T, payYm: '2026-12', rule: 'r1', from: 'a1', to: 'k1' }];
    const before = { bal: balance(), main: accBalN(accById('a1')), save: accBalN(accById('k1')) };
    const held = payoutIncomeHeldClose(15, '2026-12', null, [{ amt: 8000, date: T, acc: 'a1' }]);
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    const after = {
      bal: balance(), main: accBalN(accById('a1')), save: accBalN(accById('k1')),
      got: incomeReceived(row, '2026-12').reduce((s, x) => s + x.amt, 0),
      planned: plannedItems(T, 20).filter(e => e.kind === 'in' && e.id === 'i1').length,
      stats: S.entries.filter(x => x.type === 'i' && x.cat !== 'refund' && !x.skip && x.date.slice(0, 7) === '2026-12').reduce((s, x) => s + x.amt, 0),
      tr: S.entries.filter(e => e.type === 't').map(e => e.id),
      nobal: S.entries.filter(e => e.type === 'i')[0]
    };
    S.entries = S.entries.filter(e => e.iid !== 'i1');
    const cancelled = {
      bal: balance(),
      planned: plannedItems(T, 20).filter(e => e.kind === 'in' && e.id === 'i1').length,
      tr: S.entries.filter(e => e.type === 't').length
    };
    return { before, held, after, cancelled };
  });
  expect(r.held.ok).toBe(true);
  expect(r.after.bal).toBe(r.before.bal);
  expect(r.after.main).toBe(r.before.main);
  expect(r.after.save).toBe(r.before.save);
  expect(r.after.got).toBe(8000);
  expect(r.after.planned).toBe(0);
  expect(r.after.stats).toBe(8000);
  expect(r.after.tr).toEqual(['t1']);
  expect(r.after.nobal).toMatchObject({ nobal: true, inBal: true, iid: 'i1' });
  expect(r.cancelled.bal).toBe(r.before.bal);
  expect(r.cancelled.planned).toBe(1);
  expect(r.cancelled.tr).toBe(1);
});

test('загрузка старого профиля не чинит раскладку без прихода сама', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 18500 }, { id: 'k1', name: 'Копилка', type: 'save', start: 1500 }];
    S.incomes = [{ id: 'i1', name: 'Зарплата', amt: 8000, day: 15 }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 1500, day: 15, acc: 'k1' }];
    S.entries = [{ id: 't1', type: 't', amt: 1500, date: T, payYm: '2026-12', rule: 'r1', from: 'a1', to: 'k1' }];
    const raw = JSON.stringify(S);
    S = migrate(JSON.parse(raw));
    return {
      inc: S.entries.filter(e => e.type === 'i').length,
      tr: S.entries.filter(e => e.type === 't').length,
      unmarked: payoutIncomeUnmarkedRows(15, '2026-12', null).map(x => x.id),
      bal: balance()
    };
  });
  expect(r.inc).toBe(0);
  expect(r.tr).toBe(1);
  expect(r.unmarked).toEqual(['i1']);
  expect(r.bal).toBe(17000);
});

test('две неотмеченные выплаты в день: вопрос о приходе касается обеих, если открыли день целиком', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'main', type: 'main', name: 'Карта', start: 20000 }, { id: 'pig', type: 'save', name: 'Подушка', start: 0 }];
    S.incomes = [
      { id: 'jobA', name: 'Подработка', amt: 3000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' }
    ];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 5000, day: 25, acc: 'pig' }];
    S.entries = []; S.carry = []; S.skips = []; S.ruleZero = {};
    payoutSheet(25, '2026-11');
    return {
      gateOcc: sh.gateOcc,
      unmarkedDay: payoutIncomeUnmarkedRows(25, '2026-11', sh.gateOcc).map(x => x.id).sort(),
      unmarkedA: payoutIncomeUnmarkedRows(25, '2026-11', payKey(incomeRows('2026-11').find(x => x.id === 'jobA'))).map(x => x.id)
    };
  });
  expect(r.gateOcc).toBe(null);
  expect(r.unmarkedDay).toEqual(['jobA', 'jobB']);
  expect(r.unmarkedA).toEqual(['jobA']);
});

test('несколько выплат в день: закрывается только выбранный экземпляр', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'main', type: 'main', name: 'Карта', start: 5000 }, { id: 'pig', type: 'save', name: 'Подушка', start: 5000 }];
    S.incomes = [
      { id: 'jobA', name: 'Подработка', amt: 3000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' }
    ];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 5000, day: 25, acc: 'pig' }];
    S.entries = [{ id: 'tA', type: 't', amt: 2000, date: T, payYm: '2026-11', rule: 'r1', from: 'main', to: 'pig', payKey: 'jobA' }];
    const occA = payKey(incomeRows('2026-11').find(x => x.id === 'jobA'));
    const occB = payKey(incomeRows('2026-11').find(x => x.id === 'jobB'));
    const held = payoutIncomeHeldClose(25, '2026-11', occA, [{ amt: 3000, date: T, acc: 'main' }]);
    return {
      held, occA, occB,
      a: incomeReceived(incomeRows('2026-11').find(x => x.id === 'jobA'), '2026-11').length,
      b: incomeReceived(incomeRows('2026-11').find(x => x.id === 'jobB'), '2026-11').length,
      unmarkedB: payoutIncomeUnmarkedRows(25, '2026-11', occB).map(x => x.id),
      bal: balance(),
      plannedB: plannedItems(T, 10).filter(e => e.kind === 'in' && e.id === 'jobB').length,
      plannedA: plannedItems(T, 10).filter(e => e.kind === 'in' && e.id === 'jobA').length,
      transfers: S.entries.filter(e => e.type === 't').map(e => e.id)
    };
  });
  expect(r.held.ok).toBe(true);
  expect(r.a).toBe(1);
  expect(r.b).toBe(0);
  expect(r.unmarkedB).toEqual(['jobB']);
  expect(r.transfers).toEqual(['tA']);
  expect(r.bal).toBe(3000);
  expect(r.plannedA).toBe(0);
  expect(r.plannedB).toBe(1);
});

test('ранняя и поздняя дата прихода, недостаток средств и синхронизация без дублей', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-16'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 500, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 1500, day: 15, acc: 'k1' }];
    S.entries = []; S.ruleZero = {}; S.carry = [];
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    payoutIncomeApply(row, '2026-12', { amt: 500, date: '2026-12-14', acc: 'a1' });
    const early = incomeReceived(row, '2026-12')[0];
    payoutSheet(15, '2026-12');
    document.getElementById('po_inc').value = '500';
    document.querySelector('.po_in[data-rule=r1]').value = '1500';
    document.getElementById('po_short').value = 'free';
    const before = JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero });
    const ok = poDoCommit();
    const afterFail = JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero });
    S.accounts[0].start = 5000;
    const late = payoutIncomeApply(row, '2026-12', { amt: 500, date: '2026-12-18', acc: 'a1' });
    const incomes = S.entries.filter(e => e.type === 'i' && e.iid === 'i1');
    const local = JSON.parse(JSON.stringify(S));
    const cloud = JSON.parse(JSON.stringify(S));
    const merged = merge3State(S, local, cloud);
    return {
      earlyDate: early && early.date,
      ok, same: before === afterFail, lateExisted: !!late.existed,
      incomes: incomes.length,
      mergedInc: (merged.entries || []).filter(e => e.type === 'i' && e.iid === 'i1').length,
      mergedTr: (merged.entries || []).filter(e => e.type === 't').length
    };
  });
  expect(r.earlyDate).toBe('2026-12-14');
  expect(r.ok).toBe(false);
  expect(r.same).toBe(true);
  expect(r.lateExisted).toBe(true);
  expect(r.incomes).toBe(1);
  expect(r.mergedInc).toBe(1);
  expect(r.mergedTr).toBe(0);
});

test('повторная запись прихода и раскладки идемпотентна', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 20000 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 8000, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 1500, day: 15, acc: 'k1' }];
    S.entries = []; S.carry = []; S.skips = []; S.ruleZero = {};
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    payoutIncomeApply(row, '2026-12', { amt: 8000, date: T, acc: 'a1' });
    payoutIncomeApply(row, '2026-12', { amt: 8000, date: T, acc: 'a1' });
    payoutSheet(15, '2026-12');
    poDoCommit();
    const n1 = S.entries.filter(e => e.type === 't' && e.rule === 'r1').length;
    payoutSheet(15, '2026-12', true);
    poDoCommit();
    return {
      inc: S.entries.filter(e => e.type === 'i' && e.iid === 'i1').length,
      tr: S.entries.filter(e => e.type === 't' && e.rule === 'r1').length,
      n1, bal: balance()
    };
  });
  expect(r.inc).toBe(1);
  expect(r.n1).toBe(1);
  expect(r.tr).toBe(1);
  expect(r.bal).toBe(26500);
});
