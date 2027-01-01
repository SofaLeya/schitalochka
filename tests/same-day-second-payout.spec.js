const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('same-day-second-payout probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__sameDayProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__sameDayProbe());
}

test('после раскладки A открывается B того же дня; остаток правил, без дубля A', async ({ page }) => {
  const r = await probe(page, () => {
    function transferSnap() {
      return S.entries.filter(e => e.type === 't' && !e.demo).map(e => ({
        id: e.id, amt: +e.amt, rule: e.rule, payKey: e.payKey, to: e.to, from: e.from
      }));
    }
    T = '2026-11-25';
    S.demo = false; S.simple = false; S.irreg = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'main', type: 'main', name: 'Карта', start: 5000 },
      { id: 'pig', type: 'save', name: 'Подушка', start: 0 },
      { id: 'vac', type: 'save', name: 'Отпуск', start: 0 },
      { id: 'fun', type: 'save', name: 'Развлечения', start: 0 }
    ];
    S.incomes = [
      { id: 'jobA', name: 'Подработка', amt: 3000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' }
    ];
    S.rules = [
      { id: 'r1', name: 'Подушка', amt: 5000, day: 25, acc: 'pig' },
      { id: 'r2', name: 'Отпуск', amt: 4000, day: 25, acc: 'vac' },
      { id: 'r3', name: 'Развлечения', amt: 3000, day: 25, acc: 'fun' }
    ];
    S.recur = []; S.carry = []; S.skips = []; S.ruleZero = {};
    S.entries = [
      { id: 'ia', type: 'i', amt: 3000, cat: 'salary', date: T, acc: 'main', iid: 'jobA', payYm: '2026-11', note: 'Подработка' },
      { id: 'ib', type: 'i', amt: 50000, cat: 'salary', date: T, acc: 'main', iid: 'jobB', payYm: '2026-11', note: 'Зарплата' }
    ];
    S.payoutPrefs = {
      'day:25': { mode: 'part', surplusPolicy: 'life', shortfallPolicy: 'none' },
      'src:jobA': { mode: 'all', allRest: 'pig', shortfallPolicy: 'none' },
      'src:jobB': { mode: 'part', surplusPolicy: 'life', shortfallPolicy: 'none' }
    };

    const meta = payDayReceipts(T).map(r => ({ payKey: payKey(r.row), id: r.row.id, name: r.row.name }));
    const occA = meta.find(m => m.id === 'jobA').payKey;
    const occB = meta.find(m => m.id === 'jobB').payKey;

    const openA = __schPayoutDist.open(25, '2026-11', false, occA);
    __schPayoutDist.mode('all');
    // shortfall none → уложиться в 3000
    var sel = document.getElementById('po_short');
    if (sel) { sel.value = 'none'; poShortChanged('none'); }
    poFill('fit');
    const totA = __schPayoutDist.totals();
    __schPayoutDist.confirm();
    const afterA = transferSnap();
    const idsA = afterA.map(t => t.id).sort();
    const sumA = afterA.reduce((s, t) => s + t.amt, 0);
    const balsA = { main: Math.round(accBalN(accById('main')) * 100) / 100 };

    // Просмотр/отмена B не меняет операции
    const openB = __schPayoutDist.open(25, '2026-11', false, occB);
    const totB = openB ? __schPayoutDist.totals() : null;
    const sheetB = document.querySelector('#ov .sheet');
    const sheetText = sheetB ? sheetB.innerText : '';
    const btnB = document.querySelector('[data-a=poDo]');
    const btnLabel = btnB ? btnB.textContent : null;
    const prefB = resolvePayoutPref(25, 'jobB', occB);
    closeSheet();
    const afterCancel = transferSnap();
    const balsCancel = { main: Math.round(accBalN(accById('main')) * 100) / 100 };

    // Подтверждение B — только её переводы
    __schPayoutDist.open(25, '2026-11', false, occB);
    __schPayoutDist.mode('part');
    if (document.getElementById('po_short')) {
      document.getElementById('po_short').value = 'none';
      poShortChanged('none');
    }
    const totB2 = __schPayoutDist.totals();
    __schPayoutDist.confirm();
    const afterB = transferSnap();
    const idsBOnly = afterB.filter(t => t.payKey === occB);
    const idsAStill = afterB.filter(t => t.payKey === occA);
    const sumB = idsBOnly.reduce((s, t) => s + t.amt, 0);

    // Reload persistence via localStorage round-trip
    const raw = localStorage.getItem('podkopka-v1');
    S = migrate(JSON.parse(raw));
    const afterReload = transferSnap();
    const openAReload = __schPayoutDist.open(25, '2026-11', false, occA);
    const aReloadBtn = document.querySelector('[data-a=poDo]');
    const aReloadLabel = aReloadBtn ? aReloadBtn.textContent : null;
    const aReloadTot = openAReload ? __schPayoutDist.totals() : null;
    closeSheet();
    const openBReload = __schPayoutDist.open(25, '2026-11', false, occB);
    const bReloadBtn = document.querySelector('[data-a=poDo]');
    const bReloadLabel = bReloadBtn ? bReloadBtn.textContent : null;
    closeSheet();

    // Reconfirm A не дублирует
    __schPayoutDist.open(25, '2026-11', false, occA);
    __schPayoutDist.confirm();
    const afterReA = transferSnap();

    return {
      occA, occB, openA: !!openA, totA, afterA, idsA, sumA, balsA,
      openB: !!openB && !!sheetB, totB, totB2, btnLabel, prefBMode: prefB.mode, prefBSurplus: prefB.surplusPolicy,
      sheetHasJobB: /Зарплата/.test(sheetText), sheetHasJobAOnly: /Подработка/.test(sheetText) && !/Зарплата/.test(sheetText),
      cancelSameIds: afterCancel.map(t => t.id).sort().join() === idsA.join(),
      cancelSameBals: balsCancel.main === balsA.main,
      afterCancelLen: afterCancel.length,
      idsAStill: idsAStill.map(t => t.id).sort(),
      idsBOnly: idsBOnly.map(t => ({ id: t.id, amt: t.amt, rule: t.rule })),
      sumB, afterBLen: afterB.length,
      afterReloadLen: afterReload.length,
      aReloadLabel, bReloadLabel, aReloadTot,
      openAReload: !!openAReload, openBReload: !!openBReload,
      reALen: afterReA.length,
      noDupA: afterReA.filter(t => t.payKey === occA).length === idsA.length
    };
  });

  expect(r.openA).toBe(true);
  expect(r.sumA).toBe(3000);
  expect(r.totA.inc).toBe(3000);
  expect(r.balsA.main).toBe(55000); // 5000+3000+50000-3000

  expect(r.openB).toBe(true);
  expect(r.sheetHasJobB).toBe(true);
  expect(r.totB.inc).toBe(50000);
  expect(r.prefBMode).toBe('part');
  expect(r.btnLabel).not.toBe('Готово');
  // остаток правил ~9000, не сумма A и не остаток карты
  expect(r.totB.base).toBe(9000);
  expect(r.totB.sum).toBe(9000);
  expect(r.totB.life).toBe(41000);

  expect(r.cancelSameIds).toBe(true);
  expect(r.cancelSameBals).toBe(true);
  expect(r.afterCancelLen).toBe(3);

  expect(r.idsAStill).toEqual(r.idsA);
  expect(r.sumB).toBe(9000);
  expect(r.afterBLen).toBe(6);
  expect(r.idsBOnly).toHaveLength(3);

  expect(r.afterReloadLen).toBe(6);
  expect(r.openAReload).toBe(true);
  expect(r.openBReload).toBe(true);
  expect(r.aReloadLabel).toBe('Готово');
  expect(r.bReloadLabel).toBe('Готово');
  expect(r.noDupA).toBe(true);
  expect(r.reALen).toBe(6);
});

test('одиночная выплата: раскладка как раньше', async ({ page }) => {
  const r = await probe(page, () => {
    function transferSnap() {
      return S.entries.filter(e => e.type === 't' && !e.demo).map(e => ({
        id: e.id, amt: +e.amt, rule: e.rule, payKey: e.payKey, to: e.to, from: e.from
      }));
    }
    T = '2026-11-20';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'main', type: 'main', start: 10000 },
      { id: 'pig', type: 'save', start: 0 }
    ];
    S.incomes = [{ id: 'sal', name: 'Зарплата', amt: 40000, day: 20, acc: 'main' }];
    S.rules = [{ id: 'r1', name: 'В подушку', amt: 5000, day: 20, acc: 'pig' }];
    S.recur = []; S.carry = []; S.entries = [
      { id: 'i1', type: 'i', amt: 40000, cat: 'salary', date: T, acc: 'main', iid: 'sal', payYm: '2026-11' }
    ];
    S.payoutPrefs = { 'day:20': { mode: 'part', surplusPolicy: 'life' } };
    const occ = payKey(payDayReceipts(T)[0].row);
    const open = __schPayoutDist.open(20, '2026-11', false, occ);
    __schPayoutDist.mode('part');
    const tot = __schPayoutDist.totals();
    __schPayoutDist.confirm();
    const tr = transferSnap();
    __schPayoutDist.open(20, '2026-11', false, occ);
    const again = __schPayoutDist.confirm();
    return {
      open: !!open, tot, tr,
      againLen: transferSnap().length,
      payKeys: tr.map(t => t.payKey)
    };
  });
  expect(r.open).toBe(true);
  expect(r.tot.inc).toBe(40000);
  expect(r.tot.sum).toBe(5000);
  expect(r.tot.life).toBe(35000);
  expect(r.tr).toHaveLength(1);
  expect(r.tr[0].amt).toBe(5000);
  expect(r.againLen).toBe(1);
});

test('две выплаты, только общие правила дня — B открывается после A', async ({ page }) => {
  const r = await probe(page, () => {
    function transferSnap() {
      return S.entries.filter(e => e.type === 't' && !e.demo).map(e => ({
        id: e.id, amt: +e.amt, rule: e.rule, payKey: e.payKey, to: e.to, from: e.from
      }));
    }
    T = '2026-11-25';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'main', type: 'main', start: 0 },
      { id: 'pig', type: 'save', start: 0 }
    ];
    S.incomes = [
      { id: 'jobA', name: 'A', amt: 8000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'B', amt: 12000, day: 25, acc: 'main' }
    ];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 10000, day: 25, acc: 'pig' }];
    S.recur = []; S.carry = []; S.ruleZero = {};
    S.entries = [
      { id: 'ia', type: 'i', amt: 8000, cat: 'salary', date: T, acc: 'main', iid: 'jobA', payYm: '2026-11' },
      { id: 'ib', type: 'i', amt: 12000, cat: 'salary', date: T, acc: 'main', iid: 'jobB', payYm: '2026-11' }
    ];
    // только day prefs, без отдельных src/occ
    S.payoutPrefs = { 'day:25': { mode: 'part', surplusPolicy: 'life', shortfallPolicy: 'none' } };

    const meta = payDayReceipts(T).map(x => ({ payKey: payKey(x.row), id: x.row.id }));
    const occA = meta.find(m => m.id === 'jobA').payKey;
    const occB = meta.find(m => m.id === 'jobB').payKey;

    __schPayoutDist.open(25, '2026-11', false, occA);
    __schPayoutDist.mode('part');
    poFill('fit');
    const totA = __schPayoutDist.totals();
    __schPayoutDist.confirm();
    const afterA = transferSnap();

    const openB = __schPayoutDist.open(25, '2026-11', false, occB);
    const totB = openB ? __schPayoutDist.totals() : null;
    __schPayoutDist.confirm();
    const afterB = transferSnap();

    return {
      totA, afterA, openB: !!openB, totB,
      aAmt: afterA.reduce((s, t) => s + t.amt, 0),
      bOnly: afterB.filter(t => t.payKey === occB),
      aStill: afterB.filter(t => t.payKey === occA).length
    };
  });

  expect(r.totA.inc).toBe(8000);
  expect(r.aAmt).toBe(8000); // fit в выплату A
  expect(r.openB).toBe(true);
  expect(r.totB.inc).toBe(12000);
  expect(r.totB.base).toBe(2000); // остаток правила 10000-8000
  expect(r.bOnly).toHaveLength(1);
  expect(r.bOnly[0].amt).toBe(2000);
  expect(r.aStill).toBe(1);
});

const patch = (page, o) => page.evaluate(o => {
  const d = JSON.parse(localStorage.getItem('podkopka-v1'));
  Object.assign(d, o);
  localStorage.setItem('podkopka-v1', JSON.stringify(d));
}, o);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1') || '{}'));

async function markIncome(page, id, amount) {
  // Календарь передаёт точный номинальный месяц и occurrence; не выбираем строку октября.
  const btn = page.locator(`[data-a=toggle][data-k=i][data-id="${id}"][data-v="2026-11"][data-occ="${id}@2026-11#25"]`);
  await expect(btn).toBeVisible();
  await btn.click();
  const dlg = page.locator('.dlg');
  await expect(dlg).toBeVisible({ timeout: 5000 });
  await dlg.locator('input').fill(String(amount));
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
}

async function openPlanPiggies(page) {
  await page.locator('[data-a=tab][data-v=plan]').click();
  const back = page.getByRole('button', { name: 'Назад к плану' });
  if (await back.count()) await back.click();
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
}

async function openPendingApply(page, occ) {
  const pending = page.locator('.pot-configured-pending:not([open]) summary, .card:has(h2:text-is("Разложить сейчас"))');
  const fold = page.locator('.pot-configured-pending:not([open]) summary');
  if (await fold.count()) await fold.click();
  const btn = occ
    ? page.locator(`[data-a=applyP][data-occ="${occ}"]`)
    : page.locator('[data-a=applyP]').first();
  await expect(btn).toBeVisible();
  await btn.click();
}

test('UI: после раскладки A кнопка «Разложить» для B, cancel/confirm/reload, 6 переводов', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12, 0)); // 2026-11-25
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');

  const occA = 'jobA@2026-11#25';
  const occB = 'jobB@2026-11#25';
  await patch(page, {
    demo: false, simple: false, setup: 1, onb: 1, unameAsked: 1,
    planFrom: '2026-01-01',
    accounts: [
      { id: 'main', type: 'main', name: 'Карта', start: 5000 },
      { id: 'pig', type: 'save', name: 'Подушка', start: 0 },
      { id: 'vac', type: 'save', name: 'Отпуск', start: 0 },
      { id: 'fun', type: 'save', name: 'Развлечения', start: 0 }
    ],
    incomes: [
      { id: 'jobA', name: 'Подработка', amt: 3000, day: 25, acc: 'main' },
      { id: 'jobB', name: 'Зарплата', amt: 50000, day: 25, acc: 'main' }
    ],
    rules: [
      { id: 'r1', name: 'Подушка', amt: 5000, day: 25, acc: 'pig' },
      { id: 'r2', name: 'Отпуск', amt: 4000, day: 25, acc: 'vac' },
      { id: 'r3', name: 'Развлечения', amt: 3000, day: 25, acc: 'fun' }
    ],
    recur: [], entries: [], carry: [], skips: [], ruleZero: {},
    payoutPrefs: {
      'day:25': { mode: 'part', surplusPolicy: 'life', shortfallPolicy: 'none' },
      'src:jobA': { mode: 'all', allRest: 'pig', shortfallPolicy: 'none' },
      'src:jobB': { mode: 'part', surplusPolicy: 'life', shortfallPolicy: 'none' }
    }
  });
  await page.reload();

  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button', { name: 'Календарь', exact: true }).click();
  await markIncome(page, 'jobA', 3000);

  await openPlanPiggies(page);
  await openPendingApply(page, occA);
  const sheet = page.locator('#ov .sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('#po_inc')).toHaveValue('3000');
  await page.locator('#po_mode_all').click();
  const short = page.locator('#po_short');
  if (await short.count()) await short.selectOption('none');
  await page.evaluate(() => { if (typeof poFill === 'function') poFill('fit'); });
  await page.locator('[data-a=poDo]').click();
  await expect(sheet).toBeHidden({ timeout: 5000 });

  const afterA = await stored(page);
  const transfersA = afterA.entries.filter(e => e.type === 't' && !e.demo);
  expect(transfersA).toHaveLength(3);
  expect(transfersA.reduce((s, t) => s + t.amt, 0)).toBe(3000);
  expect(transfersA.every(t => t.payKey === occA)).toBe(true);
  const idsA = transfersA.map(t => t.id).sort();

  await page.getByRole('button', { name: 'Назад к плану' }).click();
  await page.getByRole('button', { name: 'Календарь', exact: true }).click();
  await markIncome(page, 'jobB', 50000);

  await openPlanPiggies(page);
  await expect(page.locator('.pot-configured-history summary, details.fold summary').filter({ hasText: /Уже разложено/ })).toBeVisible();
  const pendingFold = page.locator('.pot-configured-pending');
  await expect(pendingFold).toBeVisible();
  if (!(await pendingFold.getAttribute('open'))) await pendingFold.locator('summary').click();
  await expect(page.locator(`[data-a=applyP][data-occ="${occB}"]`)).toBeVisible();
  await expect(page.locator(`[data-a=applyP][data-occ="${occA}"]`)).toHaveCount(0);

  await openPendingApply(page, occB);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('#po_inc')).toHaveValue('50000');
  await expect(sheet.locator('.po-head')).toContainText('Зарплата');
  const sumBeforeCancel = await sheet.locator('#po_sum').innerText();
  expect(sumBeforeCancel.replace(/\s/g, '')).toMatch(/9.?000/);
  await sheet.locator('[data-a=close]').click();
  await expect(sheet).toBeHidden();

  const afterCancel = await stored(page);
  const cancelTransfers = afterCancel.entries.filter(e => e.type === 't' && !e.demo);
  expect(cancelTransfers.map(t => t.id).sort()).toEqual(idsA);
  expect(cancelTransfers.reduce((s, t) => s + t.amt, 0)).toBe(3000);

  await openPendingApply(page, occB);
  await expect(sheet.locator('#po_inc')).toHaveValue('50000');
  await page.locator('#po_mode_part').click();
  if (await short.isVisible()) await short.selectOption('none');
  await page.locator('[data-a=poDo]').click();
  await expect(sheet).toBeHidden({ timeout: 5000 });

  const afterB = await stored(page);
  const allT = afterB.entries.filter(e => e.type === 't' && !e.demo);
  expect(allT).toHaveLength(6);
  const stillA = allT.filter(t => t.payKey === occA);
  const onlyB = allT.filter(t => t.payKey === occB);
  expect(stillA.map(t => t.id).sort()).toEqual(idsA);
  expect(stillA.reduce((s, t) => s + t.amt, 0)).toBe(3000);
  expect(onlyB).toHaveLength(3);
  expect(onlyB.reduce((s, t) => s + t.amt, 0)).toBe(9000);
  const idsB = onlyB.map(t => t.id).sort();
  const amtsB = onlyB.map(t => t.amt).sort((a, b) => a - b);
  expect(amtsB).toEqual([2250, 3000, 3750]);

  await page.reload();
  const afterReload = await stored(page);
  const reT = afterReload.entries.filter(e => e.type === 't' && !e.demo);
  expect(reT).toHaveLength(6);
  expect(reT.filter(t => t.payKey === occA).map(t => t.id).sort()).toEqual(idsA);
  expect(reT.filter(t => t.payKey === occB).map(t => t.id).sort()).toEqual(idsB);
  expect(reT.filter(t => t.payKey === occA).reduce((s, t) => s + t.amt, 0)).toBe(3000);
  expect(reT.filter(t => t.payKey === occB).reduce((s, t) => s + t.amt, 0)).toBe(9000);

  await openPlanPiggies(page);
  await expect(page.locator(`[data-a=applyP][data-occ="${occB}"]`)).toHaveCount(0);
  await expect(page.locator('.pot-configured-history summary, details.fold summary').filter({ hasText: /Уже разложено · 2/ })).toBeVisible();
});
