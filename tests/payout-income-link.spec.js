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

// These UI scenarios assume an ordinary payout day, not a New Year bank holiday.
const PAYOUT_DAY = new Date(2026, 11, 15, 12);
async function boot(page) {
  await page.clock.setFixedTime(PAYOUT_DAY);
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
}

function ymDay() {
  const t = PAYOUT_DAY;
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

async function clickPotButton(page, locator) {
  await expect.poll(async () => {
    if (await page.locator('#po_inc').isVisible().catch(() => false)) return true;
    for (const sel of ['.pot-configured-pending', '.pot-configured-history']) {
      const fold = page.locator(sel);
      if (await fold.count() && !(await fold.evaluate(el => el.open).catch(() => false))) {
        await fold.locator('summary').click({ timeout: 1000 }).catch(() => {});
      }
    }
    const btn = locator.first();
    if (!(await btn.isVisible().catch(() => false))) return false;
    await btn.click({ timeout: 1000 }).catch(() => {});
    return page.locator('#po_inc').isVisible().catch(() => false);
  }, { timeout: 15000 }).toBe(true);
}

async function openPayout(page) {
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  await clickPotButton(page, page.locator('[data-a=applyP]'));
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
  await expect.poll(async () => {
    const fold = page.locator('.pot-configured-history');
    if (await fold.count() && !(await fold.evaluate(el => el.open).catch(() => false))) {
      await fold.locator('summary').click({ timeout: 1000 }).catch(() => {});
    }
    return page.getByText('поступление не отмечено').isVisible().catch(() => false);
  }, { timeout: 10000 }).toBe(true);
  await clickPotButton(page, page.locator('[data-a=editP]'));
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

test('free: после записи прихода 500 при остатке 100 раскладка 900 отклоняется', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 500, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 900, day: 15, acc: 'k1' }];
    S.entries = []; S.ruleZero = {}; S.carry = []; S.skips = [];
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    payoutSheet(15, '2026-12');
    payoutIncomeApplyAll([row], '2026-12', [{ amt: 500, date: T, acc: 'a1' }]);
    payoutAfterIncomeFrom({ amt: 500, date: T, acc: 'a1' }, row);
    document.querySelector('.po_in[data-rule=r1]').value = '900';
    document.getElementById('po_short').value = 'free';
    const before = JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero });
    const ok = poDoCommit();
    return {
      ok, same: before === JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero }),
      bal: balance(), poInc: document.getElementById('po_inc').value,
      tr: S.entries.filter(e => e.type === 't').length
    };
  });
  expect(r.ok).toBe(false);
  expect(r.same).toBe(true);
  expect(r.bal).toBe(600);
  expect(r.poInc).toBe('500');
  expect(r.tr).toBe(0);
});

test('free: привязка существующего дохода и nobal не раздувают доступные 600', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 500, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 900, day: 15, acc: 'k1' }];
    S.entries = [{ id: 'hist1', type: 'i', amt: 500, cat: 'salary', date: T, note: 'Аванс', acc: 'a1' }];
    S.ruleZero = {}; S.carry = [];
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    payoutSheet(15, '2026-12');
    payoutIncomeApplyAll([row], '2026-12', [{ linkId: 'hist1' }]);
    payoutAfterIncomeFrom({ linkId: 'hist1' }, row);
    document.querySelector('.po_in[data-rule=r1]').value = '900';
    document.getElementById('po_short').value = 'free';
    const linkedOk = poDoCommit();
    const afterLink = { ok: linkedOk, bal: balance(), tr: S.entries.filter(e => e.type === 't').length, inc: S.entries.filter(e => e.type === 'i').length };

    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 600 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.entries = []; S.ruleZero = {};
    payoutIncomeHeldClose(15, '2026-12', null, [{ amt: 500, date: T, acc: 'a1' }]);
    payoutSheet(15, '2026-12');
    document.querySelector('.po_in[data-rule=r1]').value = '900';
    document.getElementById('po_short').value = 'free';
    const nobalOk = poDoCommit();
    return {
      afterLink,
      nobal: { ok: nobalOk, bal: balance(), tr: S.entries.filter(e => e.type === 't').length, nobal: !!S.entries.find(e => e.type === 'i').nobal }
    };
  });
  expect(r.afterLink).toEqual({ ok: false, bal: 600, tr: 0, inc: 1 });
  expect(r.nobal).toEqual({ ok: false, bal: 600, tr: 0, nobal: true });
});

test('галочка «уже переведено» не списывает 900 при доступных 600', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-15'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100 }, { id: 'k1', name: 'Копилка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 500, day: 15, acc: 'a1' }];
    S.rules = [{ id: 'r1', name: 'Копилка', amt: 900, day: 15, acc: 'k1' }];
    S.entries = []; S.ruleZero = {}; S.carry = [];
    const row = incomeRowsForPeriod('2026-12').find(x => x.id === 'i1');
    payoutSheet(15, '2026-12');
    payoutIncomeApplyAll([row], '2026-12', [{ amt: 500, date: T, acc: 'a1' }]);
    payoutAfterIncomeFrom({ amt: 500, date: T, acc: 'a1' }, row);
    const inp = document.querySelector('.po_in[data-rule=r1]');
    inp.value = '900';
    const ck = inp.parentNode.querySelector('.po_ck');
    ck.checked = true;
    const ok = poTickCommit(ck);
    return { ok, checked: ck.checked, bal: balance(), tr: S.entries.filter(e => e.type === 't').length };
  });
  expect(r.ok).toBe(false);
  expect(r.checked).toBe(false);
  expect(r.bal).toBe(600);
  expect(r.tr).toBe(0);
});

test('две выплаты на разные счета: подтверждаем только пришедшую, вторую не закрываем', async ({ page }) => {
  await boot(page);
  const { ym, day, date } = ymDay();
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 50 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 80 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 300, day, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 700, day, acc: 'cardB' }
    ],
    rules: [{ id: 'r1', name: 'Подушка', amt: 200, day, acc: 'pig' }],
    entries: [], carry: [], skips: [], ruleZero: {}
  });
  await page.reload();
  await openPayout(page);
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.po-inc-fields')).toHaveCount(2);
  await dlg.locator('.po-inc-fields').filter({ hasText: 'Подработка' }).locator('.pi_got').check();
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  const st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i' && e.iid === 'jobA')).toHaveLength(1);
  expect(st.entries.filter(e => e.type === 'i' && e.iid === 'jobB')).toHaveLength(0);
  const tr = st.entries.filter(e => e.type === 't' && e.rule === 'r1');
  expect(tr).toHaveLength(1);
  expect(tr[0].from).toBe('cardA');
  expect(liveBal(st)).toBe(50 + 80 + 300 - 200);
});

test('история на другом счёте не предлагается к автопривязке чужой выплаты', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 50 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 80 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ];
    S.incomes = [
      { id: 'jobA', name: 'Подработка', amt: 500, day: 25, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 500, day: 25, acc: 'cardB' }
    ];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 200, day: 25, acc: 'pig' }];
    S.entries = [{ id: 'histB', type: 'i', amt: 500, cat: 'salary', date: T, note: 'Зарплата на B', acc: 'cardB' }];
    const rowA = incomeRows('2026-11').find(x => x.id === 'jobA');
    const rowB = incomeRows('2026-11').find(x => x.id === 'jobB');
    payoutSheet(25, '2026-11', false, payKey(rowA));
    poDoClick();
    const dlg = document.querySelector('.dlg.po-inc-dlg');
    const link = dlg && dlg.querySelector('.pi_link');
    return {
      candsA: payoutIncomeCands(rowA, '2026-11', '2026-11').map(e => e.id),
      candsB: payoutIncomeCands(rowB, '2026-11', '2026-11').map(e => e.id),
      linkId: link && link.dataset.id,
      dlgText: dlg ? dlg.innerText : ''
    };
  });
  expect(r.candsA).toEqual([]);
  expect(r.candsB).toEqual(['histB']);
  expect(r.linkId).toBeFalsy();
  expect(r.dlgText).not.toContain('Зарплата на B');
});

function liveOf(st, id) {
  const a = (st.accounts || []).find(x => x.id === id);
  let b = +a.start || 0;
  (st.entries || []).forEach(e => {
    if (e.nobal || e.hist) return;
    if (e.type === 't') { if (e.from === a.id) b -= +e.amt || 0; if (e.to === a.id) b += +e.amt || 0; }
    else if (e.type === 'i' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b += +e.amt || 0;
    else if (e.type === 'e' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b -= +e.amt || 0;
  });
  return b;
}

test('обе выплаты на разные карты: нельзя списать 500 с A, можно выбрать B', async ({ page }) => {
  await boot(page);
  const { ym, day, date } = ymDay();
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 0 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 0 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 300, day, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 700, day, acc: 'cardB' }
    ],
    rules: [{ id: 'r1', name: 'Подушка', amt: 500, day, acc: 'pig' }],
    entries: [
      { id: 'ia', type: 'i', amt: 300, cat: 'salary', date, acc: 'cardA', iid: 'jobA', payYm: ym },
      { id: 'ib', type: 'i', amt: 700, cat: 'salary', date, acc: 'cardB', iid: 'jobB', payYm: ym }
    ],
    carry: [], skips: [], ruleZero: {}
  });
  await page.reload();
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  await expect.poll(async () => {
    const fold = page.locator('.pot-configured-pending');
    if (await fold.count() && !(await fold.evaluate(el => el.open).catch(() => false))) {
      await fold.locator('summary').click({ timeout: 1000 }).catch(() => {});
    }
    return page.locator('[data-a=applyP]').count();
  }, { timeout: 10000 }).toBe(2);
  await clickPotButton(page, page.locator('[data-a=applyP]'));
  await expect(page.locator('#po_from')).toBeVisible();
  await page.locator('.po_in[data-rule=r1]').fill('500');
  await page.locator('#po_from').selectOption('cardA');
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeVisible();
  let st = await stored(page);
  expect(st.entries.filter(e => e.type === 't')).toHaveLength(0);
  expect(liveOf(st, 'cardA')).toBe(300);
  expect(liveOf(st, 'cardB')).toBe(700);
  await page.locator('#po_from').selectOption('cardB');
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  st = await stored(page);
  const tr = st.entries.filter(e => e.type === 't' && e.rule === 'r1');
  expect(tr).toHaveLength(1);
  expect(tr[0]).toMatchObject({ amt: 500, from: 'cardB' });
  expect(liveOf(st, 'cardA')).toBe(300);
  expect(liveOf(st, 'cardB')).toBe(200);
  expect(liveBal(st)).toBe(500);
});

test('обе выплаты на разные карты: можно разложить отдельно без минуса', async ({ page }) => {
  await boot(page);
  const { ym, day, date } = ymDay();
  const occA = 'jobA@' + ym + '#' + day;
  const occB = 'jobB@' + ym + '#' + day;
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 0 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 0 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 300, day, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 700, day, acc: 'cardB' }
    ],
    rules: [{ id: 'r1', name: 'Подушка', amt: 500, day, acc: 'pig' }],
    entries: [
      { id: 'ia', type: 'i', amt: 300, cat: 'salary', date, acc: 'cardA', iid: 'jobA', payYm: ym },
      { id: 'ib', type: 'i', amt: 700, cat: 'salary', date, acc: 'cardB', iid: 'jobB', payYm: ym }
    ],
    carry: [], skips: [], ruleZero: {}
  });
  await page.reload();
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  await clickPotButton(page, page.locator(`[data-a=applyP][data-occ="${occA}"]`));
  await expect(page.locator('#po_inc')).toHaveValue('300');
  await page.locator('.po_in[data-rule=r1]').fill('300');
  // Do not move the remaining 200 to a future payday: B funds it today.
  await page.locator('#po_short').selectOption('none');
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  let st = await stored(page);
  expect(st.carry).toEqual([]);
  expect(st.entries.filter(e => e.type === 't' && e.payKey === occA)).toEqual([expect.objectContaining({ amt: 300, from: 'cardA' })]);
  expect(liveOf(st, 'cardA')).toBe(0);
  expect(liveOf(st, 'cardB')).toBe(700);
  await clickPotButton(page, page.locator(`[data-a=applyP][data-occ="${occB}"]`));
  await page.locator('.po_in[data-rule=r1]').fill('200');
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  st = await stored(page);
  expect(st.entries.filter(e => e.type === 't' && e.payKey === occB)).toEqual([expect.objectContaining({ amt: 200, from: 'cardB' })]);
  expect(liveOf(st, 'cardA')).toBe(0);
  expect(liveOf(st, 'cardB')).toBe(500);
  expect(liveBal(st)).toBe(500);
});

test('подтверждение обеих выплат не списывает 500 с первой карты', async ({ page }) => {
  await boot(page);
  const { ym, day } = ymDay();
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 0 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 0 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 300, day, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 700, day, acc: 'cardB' }
    ],
    rules: [{ id: 'r1', name: 'Подушка', amt: 500, day, acc: 'pig' }],
    entries: [], carry: [], skips: [], ruleZero: {}
  });
  await page.reload();
  await openPayout(page);
  await page.locator('.po_in[data-rule=r1]').fill('500');
  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg.locator('.po-inc-fields')).toHaveCount(2);
  await dlg.locator('.pi_got').nth(0).check();
  await dlg.locator('.pi_got').nth(1).check();
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#po_from')).toBeVisible();
  let st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i')).toHaveLength(2);
  expect(st.entries.filter(e => e.type === 't')).toHaveLength(0);
  expect(liveOf(st, 'cardA')).toBe(300);
  expect(liveOf(st, 'cardB')).toBe(700);
  await page.locator('.po_in[data-rule=r1]').fill('500');
  await page.locator('#po_from').selectOption('cardB');
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });
  st = await stored(page);
  expect(st.entries.find(e => e.type === 't' && e.rule === 'r1')).toMatchObject({ amt: 500, from: 'cardB' });
  expect(liveOf(st, 'cardA')).toBe(300);
  expect(liveOf(st, 'cardB')).toBe(200);
});

test('«Уже учтена в балансе» и привязка истории закрывают только выбранную выплату', async ({ page }) => {
  await boot(page);
  const { ym, day, date } = ymDay();
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'cardA', name: 'Карта A', type: 'main', start: 800 },
      { id: 'cardB', name: 'Карта B', type: 'other', live: true, start: 700 },
      { id: 'pig', name: 'Подушка', type: 'save', start: 500 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 300, day, acc: 'cardA' },
      { id: 'jobB', name: 'Зарплата', amt: 700, day, acc: 'cardB' }
    ],
    rules: [{ id: 'r1', name: 'Подушка', amt: 500, day, acc: 'pig' }],
    entries: [
      { id: 't1', type: 't', amt: 500, date, payYm: ym, rule: 'r1', from: 'cardA', to: 'pig', note: 'Подушка · по плану' },
      { id: 'histA', type: 'i', amt: 300, cat: 'salary', date, note: 'A hist', acc: 'cardA' },
      { id: 'histB', type: 'i', amt: 700, cat: 'salary', date, note: 'B hist', acc: 'cardB' }
    ],
    carry: [], skips: [], ruleZero: {}
  });
  await page.reload();
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  await clickPotButton(page, page.locator('[data-a=editP]'));
  await expect(page.locator('#po_inc_warn')).toBeVisible();
  await page.locator('[data-a=poIncHeld]').click();
  const heldDlg = page.locator('.dlg.po-inc-dlg');
  await expect(heldDlg).toBeVisible();
  await expect(heldDlg.locator('.pi_got')).toHaveCount(2);
  await heldDlg.locator('.po-inc-fields').filter({ hasText: 'Подработка' }).locator('.pi_got').check();
  await heldDlg.locator('button.yes').click();
  await expect(heldDlg).toHaveCount(0);
  let st = await stored(page);
  expect(st.entries.filter(e => e.type === 'i' && e.iid === 'jobA')).toHaveLength(1);
  expect(st.entries.find(e => e.iid === 'jobA')).toMatchObject({ nobal: true, inBal: true });
  expect(st.entries.filter(e => e.iid === 'jobB')).toHaveLength(0);
  expect(liveOf(st, 'cardA')).toBe(600);
  expect(liveOf(st, 'cardB')).toBe(1400);

  await expect(page.locator('#po_inc_warn')).toBeVisible();
  await page.locator('[data-a=poIncLink]').click();
  const linkDlg = page.locator('.dlg.po-inc-dlg');
  await expect(linkDlg).toBeVisible();
  await expect(linkDlg.locator('.po-inc-fields')).toHaveCount(1);
  await linkDlg.locator('button.yes').click();
  await expect(linkDlg).toHaveCount(0);
  st = await stored(page);
  expect(st.entries.find(e => e.id === 'histB')).toMatchObject({ iid: 'jobB' });
  expect(st.entries.find(e => e.id === 'histA').iid).toBeFalsy();
  expect(liveOf(st, 'cardA')).toBe(600);
  expect(liveOf(st, 'cardB')).toBe(1400);
  expect(st.entries.filter(e => e.type === 't')).toHaveLength(1);
});
