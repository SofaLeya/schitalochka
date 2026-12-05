const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('vac-ux3 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__vx = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__vx());
}

test('VX3-1: draft vacPay estimate full; draft not in incomeRows vacPay', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 };
    S.incomes = [
      { id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 132000, net: false, tax: 13, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, shift: true, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 39 } },
      { id: 'empB', name: 'B', day: 20, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [20, 5], method: 'hours', days: [1, 3], hours: 2, share: 50, fullRateSalary: 50000, shift: true, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 30 } }
    ];
    const draft = { id: 'd1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'draft', sourceIds: ['empA', 'empB'], policies: { empA: 'paidLeave', empB: 'paidLeave' } };
    S.periods = [draft];
    const tot = vacPeriodTotals(draft).totals;
    const draftRows = incomeRows('2027-06').filter(x => x.vacPay).length;
    S.periods = [{ ...draft, id: 'p1', status: 'planned' }];
    const plannedRows = incomeRows('2027-06').filter(x => x.vacPay);
    const paySum = plannedRows.reduce((a, x) => a + (+x.amt || 0), 0);
    return { vacPay: tot.vacPay, draftRows, plannedRows: plannedRows.length, paySum };
  });
  expect(r.vacPay).toBeGreaterThan(0);
  expect(r.draftRows).toBe(0);
  expect(r.plannedRows).toBeGreaterThan(0);
  expect(r.paySum).toBe(r.vacPay);
});

test('VX3-2: overlapping leave days unique; vacPay/loss not doubled; confirm blocked', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = [];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 40 } }];
    const a = { id: 'a', kind: 'vac', from: '2027-06-01', to: '2027-06-07', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } };
    const b = { id: 'b', kind: 'vac', from: '2027-06-05', to: '2027-06-10', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } };
    S.periods = [a, b];
    const used = leaveUsedInYear('empA', 2027);
    const uniq = Object.keys(leaveChargedDaySet('empA', 2027)).length;
    const naive = vacChargedDays('2027-06-01', '2027-06-07') + vacChargedDays('2027-06-05', '2027-06-10');
    const rows = ['2027-05', '2027-06'].flatMap(ym => incomeRows(ym).filter(x => x.vacPay && sourceRootId(x) === 'empA'));
    const paySum = rows.reduce((s, x) => s + (+x.amt || 0), 0);
    const single = perEstForSource({ id: 'u', kind: 'vac', from: '2027-06-01', to: '2027-06-10', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }, S.incomes[0]);
    const loss = perIncLossParts('empA', '2027-06').tot;
    const conflict = vacOverlapConflict({ id: 'c', kind: 'vac', from: '2027-06-08', to: '2027-06-12', status: 'planned', sourceIds: ['empA'] }, { excludeId: 'c', status: 'planned' });
    const doublePay = single.pay * 2;
    return { used, uniq, naive, paySum, singlePay: single.pay, loss, lossSingle: single.loss, doublePay, conflictId: conflict && conflict.id, rowN: rows.length };
  });
  expect(r.used).toBe(r.uniq);
  expect(r.used).toBeLessThan(r.naive);
  expect(r.used).toBe(10);
  expect(r.paySum).toBeLessThan(r.doublePay);
  expect(r.paySum).toBe(r.singlePay);
  expect(r.loss).toBe(r.lossSingle);
  expect(r.conflictId).toBeTruthy();
});

test('VX3-3: pick rest maximizes calendar; month filter before top-8', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-01-15'; S.rucal = {}; S.entries = [];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28 } }];
    S.periods = [];
    const rest = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'rest', { limit: 8 });
    const restAll = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'rest', { limit: 0 });
    const maxCal = Math.max(...restAll.map(o => o.cal));
    const jun = vacPickOptions(7, '2027-01', '2027-12', ['empA'], 'mix', { months: { '2027-06': 1 }, limit: 8 });
    const junOk = jun.every(o => o.from <= '2027-06-30' && o.to >= '2027-06-01');
    return {
      n: rest.length,
      restBestCal: rest[0] && rest[0].cal,
      maxCal,
      restSorted: rest.every((o, i) => i === 0 || rest[i - 1].cal >= o.cal),
      junN: jun.length,
      junOk,
      hasPay: rest.every(o => o.vacPay > 0)
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.restBestCal).toBe(r.maxCal);
  expect(r.restSorted).toBe(true);
  expect(r.junN).toBeGreaterThan(0);
  expect(r.junOk).toBe(true);
  expect(r.hasPay).toBe(true);
});

test('VX3-4: two employers 7 days; part-time B; month/year boundary; cancel restores leave', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-06-20'; S.rucal = {}; S.entries = []; S.leaveLog = [];
    S.incomes = [
      { id: 'empA', name: 'A', day: 25, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 132000, net: false, tax: 13, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5], hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } },
      { id: 'empB', name: 'B', day: 20, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [20, 5], method: 'hours', days: [1, 3], hours: 2, share: 50, fullRateSalary: 50000, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } }
    ];
    const per = { id: 'vx', kind: 'vac', from: '2027-06-28', to: '2027-07-04', status: 'planned', sourceIds: ['empA', 'empB'], policies: { empA: 'paidLeave', empB: 'paidLeave' } };
    S.periods = [per];
    const pack = vacPeriodTotals(per);
    const tot = pack.totals;
    const stA = leaveStatsOf('empA', 2027);
    const stB = leaveStatsOf('empB', 2027);
    const chg = vacChargedDays(per.from, per.to);
    const beforeA = stA.remaining;
    S.periods = [];
    const afterCancel = leaveStatsOf('empA', 2027).remaining;
    const fcWo = yearIncomeForecast(2027, { rest: 'without' });
    S.periods = [per];
    const fcWith = yearIncomeForecast(2027, { rest: 'with' });
    const ny = { id: 'ny', kind: 'vac', from: '2026-12-28', to: '2027-01-05', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } };
    S.periods = [ny];
    const days26 = Object.keys(leaveChargedDaySet('empA', 2026)).length;
    const days27 = Object.keys(leaveChargedDaySet('empA', 2027)).length;
    return {
      both: pack.sources.length === 2,
      vacPay: tot.vacPay,
      chg,
      usedA: stA.planned,
      usedB: stB.planned,
      beforeA,
      afterCancel,
      fcVac: fcWith.vacPay,
      fcWoVac: fcWo.vacPay,
      partTime: sourceUsesPayrollLeave(S.incomes[1].source),
      days26, days27,
      daysAll: vacChargedDays('2026-12-28', '2027-01-05')
    };
  });
  expect(r.both).toBe(true);
  expect(r.vacPay).toBeGreaterThan(0);
  expect(r.chg).toBe(7);
  expect(r.usedA).toBe(r.chg);
  expect(r.usedB).toBe(r.chg);
  expect(r.afterCancel).toBeGreaterThan(r.beforeA);
  expect(r.partTime).toBe(true);
  expect(r.fcVac).toBeGreaterThanOrEqual(0);
  expect(r.fcWoVac).toBe(0);
  expect(r.days26 + r.days27).toBe(r.daysAll);
});

test('VX3-5: manual leave balance survives year switch; UI year/actions present', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 }; S.onb = 1; S.setup = 1; S.demo = false; S.simple = false;
    S.incomes = [{ id: 'empA', name: 'A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 33 } }];
    S.periods = [{ id: 'v1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }];
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    const a27 = leaveStatsOf('empA', 2027);
    const a26 = leaveStatsOf('empA', 2026);
    const balField = S.incomes[0].source.leaveBalance;
    vacYearSet(2026);
    const balAfter = S.incomes[0].source.leaveBalance;
    vacYearSet(2027);
    tab = 'plan'; itab = 'vac'; save(); render();
    const label = document.querySelector('.vac-balance').textContent.includes('Доступно 33 · в плане 7 дн.');
    migrateLeaveYears(S);
    const migrated = [leaveBalanceOf('empA', 2027),leaveBalanceOf('empA', 2026)];
    return {
      migrated, rem27: a27.remaining,
      avail27: a27.available,
      rem26: a26.remaining,
      balField, balAfter,
      hasAdd: !!document.querySelector('[data-a="vacAdd"]'),
      hasPick: !!document.querySelector('[data-a="vacPick"]'),
      hasYear: !!document.querySelector('[data-a="vacYear"]'),
      hasBal: !!document.querySelector('[data-a="leaveBalEdit"]'),
      label
    };
  });
  expect(r.avail27).toBe(33);
  expect(r.rem27).toBe(26);
  expect(r.migrated).toEqual([26,0]);
  expect(r.rem26).toBe(26);
  expect(r.balField).toBe(33);
  expect(r.balAfter).toBe(33);
  expect(r.hasAdd && r.hasPick && r.hasYear && r.hasBal).toBe(true);
  expect(r.label).toBe(true);
});

test('VX3-6: add sheet preview immediate; edit does not double-subtract leave', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 };
    S.onb = 1; S.setup = 1; S.demo = false; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } }];
    S.periods = [{ id: 'v1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }];
    tab = 'plan'; itab = 'vac'; save(); render();
    vacAddSheet();
    const addPrev = (document.getElementById('vac_prev') || {}).textContent || '';
    const addPay = vacPeriodTotals({ id: '_p', kind: 'vac', from: T, to: iso(addDays(parse(T), 6)), status: 'draft', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }).totals.vacPay;
    closeSheet();
    vacAddSheet('v1');
    const editTxt = (document.getElementById('vac_prev') || {}).textContent || '';
    const stEx = leaveStatsOf('empA', 2027, { excludePeriodId: 'v1' });
    const chg = vacChargedDays('2027-06-14', '2027-06-20');
    return {
      addHasPay: addPrev.indexOf('Отпускные') >= 0 && addPrev.indexOf(money(addPay)) >= 0,
      addPay,
      editPair: stEx.remaining + ' → ' + (stEx.remaining - chg),
      editHas: editTxt.indexOf(stEx.remaining + ' → ' + (stEx.remaining - chg)) >= 0,
      remEx: stEx.remaining,
      chg
    };
  });
  expect(r.addHasPay).toBe(true);
  expect(r.addPay).toBe(Math.round(100000 / 29.3 * 7 / 100) * 100);
  expect(r.editHas).toBe(true);
  expect(r.remEx).toBe(28);
  expect(r.chg).toBe(7);
  expect(r.editPair).toBe('28 → 21');
});

test('VX3-7: UI add → plan → edit → cancel with exact vacPay', async ({ page }) => {
  const logic = await probe(page, () => {
    T = '2027-03-15'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 };
    S.onb = 1; S.setup = 1; S.demo = false; S.simple = false; S.seenVer = typeof APP_VER !== 'undefined' ? APP_VER : 1;
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    S.incomes = [{ id: 'empA', name: 'Работа', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } }];
    S.periods = [];
    try { closeSheet(true); } catch (e) {}
    tab = 'plan'; itab = 'vac'; save(); render();
    const expectPay = perEstForSource({ id: 'x', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }, S.incomes[0]).pay;
    const editPay = perEstForSource({ id: 'x', kind: 'vac', from: '2027-06-14', to: '2027-06-27', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }, S.incomes[0]).pay;
    window.__vxOpenAdd = function () { vacAddSheet(); };
    window.__vxMore = function () { const p = (S.periods || [])[0]; if (p) vacMoreSheet(p.id); };
    window.__vxState = function () {
      const p = (S.periods || [])[0];
      return {
        rem: leaveStatsOf('empA', 2027).remaining,
        n: (S.periods || []).length,
        vacPay: p ? vacPeriodTotals(p).totals.vacPay : 0
      };
    };
    return {
      expectPay,
      expectPayTxt: money(expectPay),
      chg: vacChargedDays('2027-06-14', '2027-06-20'),
      chgEdit: vacChargedDays('2027-06-14', '2027-06-27'),
      editPay
    };
  });

  expect(logic.expectPay).toBe(Math.round(100000 / 29.3 * 7 / 100) * 100);
  expect(logic.chg).toBe(7);
  expect(logic.chgEdit).toBe(14);
  expect(logic.editPay).toBe(Math.round(100000 / 29.3 * 14 / 100) * 100);

  await page.evaluate(() => window.__vxOpenAdd());
  await expect(page.locator('#vac_prev')).toContainText('Отпускные', { timeout: 5000 });
  await page.fill('#vac_f', '2027-06-14');
  await page.fill('#vac_t', '2027-06-20');
  await page.locator('#vac_t').dispatchEvent('change');
  await expect(page.locator('#vac_prev')).toContainText(logic.expectPayTxt);
  await page.click('[data-a="vacSavePlan"]');
  await expect(page.getByText('запланирован').first()).toBeVisible({ timeout: 5000 });
  expect(await page.evaluate(() => window.__vxState())).toMatchObject({ rem: 21, n: 1, vacPay: logic.expectPay });

  await page.evaluate(() => window.__vxMore());
  await expect(page.locator('#ov .sheet')).toContainText(logic.expectPayTxt);
  await page.click('[data-a="vacEdit"]');
  await expect(page.locator('#vac_prev')).toContainText('28 → 21');
  await page.fill('#vac_t', '2027-06-27');
  await page.locator('#vac_t').dispatchEvent('change');
  await expect(page.locator('#vac_prev')).toContainText('28 → 14');
  await page.click('[data-a="vacSavePlan"]');
  expect(await page.evaluate(() => window.__vxState())).toMatchObject({ rem: 14, n: 1, vacPay: logic.editPay });

  await page.click('[data-a="perDel"]');
  expect(await page.evaluate(() => window.__vxState())).toMatchObject({ rem: 28, n: 0, vacPay: 0 });
});

test('VX3-8: year totals clip at year boundary; unique charged days', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2027-01-10'; S.rucal = {}; S.entries = []; S.leaveLog = []; S.ui = { vacYear: 2027 };
    S.onb = 1; S.setup = 1; S.demo = false; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    S.incomes = [{ id: 'empA', name: 'A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 40 } }];
    /* После 08.01 праздники ст.112 кончаются — в 2027 есть списываемые дни. */
    S.periods = [{ id: 'ny', kind: 'vac', from: '2026-12-28', to: '2027-01-10', status: 'planned', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }];
    const full = vacPeriodTotals(S.periods[0]).totals.vacPay;
    const clip27 = vacPeriodTotals(Object.assign({}, S.periods[0], { from: '2027-01-01', to: '2027-01-10' })).totals.vacPay;
    const clip26 = vacPeriodTotals(Object.assign({}, S.periods[0], { from: '2026-12-28', to: '2026-12-31' })).totals.vacPay;
    tab = 'plan'; itab = 'vac'; vacYearSet(2027); render();
    const show27 = !!document.querySelector('[data-a=vacMore][data-id=ny]');
    const summary27 = document.querySelector('.vac-summary').textContent;
    vacYearSet(2026); render();
    const show26 = !!document.querySelector('[data-a=vacMore][data-id=ny]');
    const summary26 = document.querySelector('.vac-summary').textContent;
    const payouts = ['2026-12','2027-01'].flatMap(m=>incomeRows(m)).filter(r=>r.vacPay);
    return {
      full, clip27, clip26,
      sumClips: clip26 + clip27,
      show27, show26, summary27, summary26, combinedPay:vacEstimate(full),
      paymentMonths:payouts.map(r=>r.sourceYM), totalInPlan:payouts.reduce((n,r)=>n+r.amt,0),
      charged27: vacChargedDays('2027-01-01', '2027-01-10'),
      charged26: vacChargedDays('2026-12-28', '2026-12-31')
    };
  });
  expect(r.charged27).toBeGreaterThan(0);
  expect(r.charged26).toBeGreaterThan(0);
  expect(r.clip27).toBeGreaterThan(0);
  expect(r.clip26).toBeGreaterThan(0);
  expect(r.sumClips).toBe(r.full);
  expect(r.paymentMonths).toEqual(['2026-12']);
  expect(r.totalInPlan).toBe(r.full);
  expect(r.show27).toBe(true);
  expect(r.show26).toBe(true);
  expect(r.summary27).not.toContain('Ожидаемые отпускные');
  expect(r.summary27).toContain('входит в сводку года, в котором начинается');
  expect(r.summary26).toContain('Ожидаемые отпускные' + r.combinedPay);
});

test('VX3-9: два работодателя, нехватка дней и сравнение на 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await probe(page, () => {
    T = '2027-03-15';
    Object.assign(S, {
      rucal: {}, entries: [], leaveLog: [], periods: [], ui: { vacYear: 2027 },
      onb: 1, setup: 1, demo: false, simple: false,
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }],
      incomes: ['Маяк', 'Вектор'].map((name, i) => ({
        id: 'emp' + i, name, day: 25, source: {
          kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: i ? 48000 : 100000,
          net: true, start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5],
          hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 39,
        },
      })),
    });
    closeSheet(true);
    tab = 'plan'; itab = 'vac'; render();
  });
  await page.locator('[data-a=vacAdd]').click();
  await page.fill('#vac_f', '2027-06-14');
  await page.fill('#vac_t', '2027-06-20');
  const preview = page.locator('#vac_prev');
  await expect(preview.locator('.vac-leave-row')).toHaveCount(2);
  await expect(preview.locator('.vac-leave-row').filter({ hasText: '39 → 32 дн.' })).toHaveCount(2);
  await expect(preview).toContainText('7 календ. дн. отдыха · 7 дн. из отпуска');
  const footer = page.locator('.vac-edit .stickb');
  async function checkFooter() {
    // Measure the settled sheet rather than a frame of its entrance animation.
    await expect.poll(() => footer.evaluate(el => {
      const r = el.getBoundingClientRect(), sheet = el.closest('.sheet');
      return {
        footerInViewport: r.bottom <= innerHeight && r.top >= 0,
        noHorizontalOverflow: sheet.scrollWidth <= sheet.clientWidth,
        buttonsAtLeast44px: [...el.children].every(button => button.getBoundingClientRect().height >= 44),
      };
    })).toEqual({ footerInViewport: true, noHorizontalOverflow: true, buttonsAtLeast44px: true });
  }
  await checkFooter();
  await preview.getByText('Как посчитано').click();
  await expect(preview.getByText(/Сравниваем затронутые выплаты/)).toBeVisible();
  await checkFooter();
  await page.locator('[data-a=vacSaveDraft]').click();
  await expect(page.locator('.vac-balance .vac-stat').filter({ hasText: '39' })).toHaveCount(2);
  await page.locator('[data-a=vacMore]').click();
  await page.locator('[data-a=vacEdit]').click();
  await page.fill('#vac_t', '2027-08-05');
  await expect(preview.getByText(/не хватает/)).toHaveCount(2);
  await page.getByRole('button', { name: 'Закрыть форму отпуска' }).click();
  await page.locator('[data-a=vacMore]').click();
  await expect(page.locator('#ov h3')).toContainText('14 – 20 июня');
  await page.locator('[data-a=vacConfirm]').click();
  await expect(page.locator('.vac-balance .vac-stat').filter({ hasText: '32' })).toHaveCount(2);
  await page.locator('.vac-page [data-a=perDel]').click();
  await expect(page.locator('.vac-balance .vac-stat').filter({ hasText: '39' })).toHaveCount(2);

  await page.locator('[data-a=vacPick]').click();
  await page.fill('#vac_pick_days', '7');
  await page.locator('[data-a=vacPickWholeYear]').click();
  await expect(page.locator('#vac_pick_months [aria-pressed=true]')).toHaveCount(12);
  await page.getByRole('button', { name: 'Потерять меньше денег' }).click();
  await page.getByRole('button', { name: 'Сравнить' }).click();
  const results = page.locator('#vac_pick_res');
  await expect(results.locator('.vac-result')).toHaveCount(8);
  await expect(results.locator('[data-diff=gain]').first()).toHaveText(/^≈ \+/);
  const first = results.locator('.vac-result').first();
  await first.getByText('Что и когда придёт').click();
  await expect(first.getByText('Маяк · Отпускные', { exact: true })).toBeVisible();
  await expect(first.getByText('Вектор · Отпускные', { exact: true })).toBeVisible();
  await first.getByRole('button', { name: 'В черновик' }).click();
  await expect(page.locator('.vac-period-main')).toContainText('черновик');
});
