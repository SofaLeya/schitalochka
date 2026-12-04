const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SYNTH_FN = `function synthScenario(){
  T='2027-03-15';S.rucal={};S.entries=[];S.ui={vacYear:2027};
  var netA=Math.round(132000*0.87*100)/100;
  S.incomes=[
    {id:'empA',name:'Работодатель A',day:25,amt:netA,source:{kind:'tk',planMode:'auto',freq:'twice',basis:'month',amount:132000,net:false,tax:13,start:'2026-01-01',dates:[25,10],method:'days',days:[1,2,3,4,5],hours:8,share:40,shift:true,calendar:'ru',restPolicy:'paidLeave',leaveDaysYear:28,leaveBalance:39,secondId:'empA2'}},
    {id:'empA2',name:'A · окончательный',day:10,amt:Math.round(netA*0.6*100)/100,sourceParent:'empA'},
    {id:'empB',name:'Работодатель B',day:20,amt:5000,source:{kind:'tk',planMode:'auto',freq:'twice',basis:'month',amount:0,net:false,tax:13,start:'2026-01-01',dates:[20,5],method:'hours',days:[1,3],hours:2,share:50,rateShare:0.1,fullRateSalary:50000,shift:true,calendar:'ru',restPolicy:'paidLeave',leaveDaysYear:28,leaveBalance:39}}
  ];
  function mk(id,iid,date,amt){return {id:id,type:'i',iid:iid,date:date,amt:amt,acc:'a1',cat:'salary'}}
  S.entries=[
    mk('e1','empA','2026-10-25',Math.round(netA*0.4*100)/100),
    mk('e2','empA2','2026-11-10',Math.round(netA*0.6*100)/100),
    mk('e3','empA','2026-11-25',Math.round(netA*0.4*100)/100),
    mk('e4','empA2','2026-12-10',Math.round(netA*0.6*100)/100),
    mk('e5','empA','2026-12-25',Math.round(netA*0.4*100)/100),
    mk('e6','empA2','2027-01-10',Math.round(netA*0.6*100)/100),
    mk('e7','empA','2027-01-25',Math.round(netA*0.4*100)/100),
    mk('e8','empA2','2027-02-10',Math.round(netA*0.6*100)/100),
    mk('e9','empA','2027-03-25',Math.round(netA*0.4*100)/100)
  ];
  S.accounts=[{id:'a1',name:'Карта',type:'main',start:0}];
  S.periods=[
    {id:'v1',kind:'vac',from:'2027-04-05',to:'2027-04-11',status:'planned',sourceIds:['empA','empB'],policies:{empA:'paidLeave',empB:'paidLeave'}},
    {id:'v2',kind:'vac',from:'2027-06-14',to:'2027-06-20',status:'planned',sourceIds:['empA','empB'],policies:{empA:'paidLeave',empB:'paidLeave'}},
    {id:'v3',kind:'vac',from:'2027-07-26',to:'2027-08-08',status:'planned',sourceIds:['empA','empB'],policies:{empA:'paidLeave',empB:'paidLeave'}},
    {id:'v4',kind:'vac',from:'2027-10-18',to:'2027-10-24',status:'planned',sourceIds:['empA','empB'],policies:{empA:'paidLeave',empB:'paidLeave'}},
    {id:'v5',kind:'vac',from:'2027-12-27',to:'2027-12-30',status:'planned',sourceIds:['empA','empB'],policies:{empA:'paidLeave',empB:'paidLeave'}}
  ];
  return {netA:netA};
}`;

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('a78 probe marker missing');
    const inject = SYNTH_FN + ';\nwindow.__a78 = ' + scenario.toString() + ';\n' + marker;
    await route.fulfill({ response, body: html.replace(marker, inject) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__a78());
}


test('A78-1: June 14–20 2027 charges 7 days; holidays ≠ transferred weekends', async ({ page }) => {
  const r = await probe(page, () => {
    synthScenario();
    return {
      jun: vacChargedDays('2027-06-14', '2027-06-20'),
      hol14: isPublicHoliday('2027-06-14'),
      hol12: isPublicHoliday('2027-06-12'),
      work14: isWorkday('2027-06-14'),
      apr: vacChargedDays('2027-04-05', '2027-04-11'),
      summer: vacChargedDays('2027-07-26', '2027-08-08'),
      oct: vacChargedDays('2027-10-18', '2027-10-24'),
      dec: vacChargedDays('2027-12-27', '2027-12-30')
    };
  });
  expect(r.hol12).toBe(true);
  expect(r.hol14).toBe(false);
  expect(r.work14).toBe(false);
  expect(r.jun).toBe(7);
  expect(r.apr + r.jun + r.summer + r.oct + r.dec).toBe(39);
});

test('A78-2: leave stats — available/planned/remaining/norm; no year double', async ({ page }) => {
  const r = await probe(page, () => {
    synthScenario();
    const a = leaveStatsOf('empA', 2027);
    const b = leaveStatsOf('empB', 2027);
    const rem2028 = leaveBalanceOf('empA', 2028);
    S.ui.vacYear = 2028;
    const a28 = leaveStatsOf('empA', 2028);
    return { a, b, rem2028, a28, usedTot: leaveUsedTotal('empA'), used27: leaveUsedInYear('empA', 2027) };
  });
  expect(r.a.available).toBe(39);
  expect(r.a.planned).toBe(39);
  expect(r.a.remaining).toBe(0);
  expect(r.a.norm).toBe(28);
  expect(r.b.remaining).toBe(0);
  expect(r.usedTot).toBe(39);
  expect(r.used27).toBe(39);
  expect(r.rem2028).toBe(0);
  expect(r.a28.remaining).toBe(0);
  expect(r.a28.planned).toBe(0);
});

test('A78-3: avg history includes secondId; incomplete month skipped; vacPay≠loss base', async ({ page }) => {
  const r = await probe(page, () => {
    synthScenario();
    const src = S.incomes.find(x => x.id === 'empA');
    const info = avgMonthIncInfoForSource(src);
    const ids = sourceHistIds(src);
    /* короткий горизонт: только неполный март — плановая оценка */
    T = '2027-03-20';
    S.entries = S.entries.filter(e => e.date >= '2027-03-01');
    const short = avgMonthIncInfoForSource(src);
    const per = S.periods[0];
    const est = perEstForSource(per, src);
    const sal = sourceMonthNet(src);
    return {
      ids, info, short, est,
      sal, method: src.source.method,
      payFromAvg: est.fromPlan || Math.abs(est.am - info.am) < 0.02
    };
  });
  expect(r.ids).toEqual(expect.arrayContaining(['empA', 'empA2']));
  expect(r.method).toBe('days');
  expect(r.info.n).toBeGreaterThanOrEqual(3);
  expect(r.info.fromPlan).toBe(false);
  expect(r.short.fromPlan).toBe(true);
  expect(r.short.am).toBe(r.sal);
  expect(r.est.payroll).toBe(true);
  expect(r.est.loss).toBeGreaterThan(0);
  expect(r.est.pay).toBeGreaterThan(0);
});

test('A78-4: year filter + income month detail + Dec early January cash rows', async ({ page }) => {
  const r = await probe(page, () => {
    synthScenario();
    S.ui.vacYear = 2027;
    const st27 = leaveStatsOf('empA', vacYear());
    S.ui.vacYear = 2026;
    const planned26 = leaveUsedInYear('empA', vacYear());
    /* декабрь 2026 cash: возможны досрочные январские выплаты */
    T = '2026-12-20';
    const decRows = incomeRows('2026-12').filter(x => sourceRootId(x) === 'empA' && !x.vacPay);
    const earnJan = decRows.filter(x => (x.sourceYM || '').slice(0, 7) === '2027-01' || (+(x.day) === 10 && x.slot === 1));
    const detail = incomeRows('2027-04').map(x => ({
      d: x.scheduled, amt: incomeBaseExpected(x, x.sourceYM || '2027-04'),
      root: sourceRootId(x), sym: x.sourceYM, slot: x.slot, vac: !!x.vacPay
    }));
    const fc = yearIncomeForecast(2027, { expect: 'base', rest: 'with', basis: 'cash' });
    return {
      st27, planned26, decN: decRows.length, detailN: detail.length,
      hasVacPay: detail.some(x => x.vac), fcTotal: fc.total, fcVac: fc.vacPay
    };
  });
  expect(r.st27.planned).toBe(39);
  expect(r.planned26).toBe(0);
  expect(r.decN).toBeGreaterThan(0);
  expect(r.detailN).toBeGreaterThan(0);
  expect(r.fcTotal).toBeGreaterThan(0);
});

test('A78-5: no double salary cut; detail/totals consistent; UI year + detail sheets', async ({ page }) => {
  const shotDir = path.join(__dirname, '..', 'test-results', 'a78-shots');
  fs.mkdirSync(shotDir, { recursive: true });
  const logic = await probe(page, () => {
    synthScenario();
    S.periods = [S.periods.find(p => p.id === 'v2')];
    T = '2027-06-01'; S.ui.vacYear = 2027; S.simple = false; S.demo = false;
    S.onb = 1; S.setup = 1; S.seenVer = typeof APP_VER !== 'undefined' ? APP_VER : 1;
    closeSheet(true); NAV.sheet = false;
    tab = 'plan'; itab = 'vac'; render();
    const src = S.incomes.find(x => x.id === 'empA');
    const per = S.periods[0];
    const est = perEstForSource(per, src);
    const rows = incomeRows('2027-06').filter(x => sourceRootId(x) === 'empA' && !x.vacPay);
    const adjSum = rows.reduce((a, x) => a + perIncAdj(x, x.sourceYM || '2027-06'), 0);
    const natSum = rows.reduce((a, x) => a + incomeNativeExpected(x, x.sourceYM || '2027-06'), 0);
    const amtSum = rows.reduce((a, x) => a + (+x.amt || 0), 0);
    const tot = vacPeriodTotals(per).totals;
    window.__a78logic = {
      charged: est.charged, loss: est.loss, pay: est.pay,
      adjSum, natSum, amtSum, totPay: tot.vacPay,
      doubleCut: adjSum > 0 && sourceUsesPayrollLeave(src.source)
    };
    return window.__a78logic;
  });

  const balance = page.locator('.vac-balance').first();
  await expect(balance.locator('.vac-stat')).toHaveText('32');
  await expect(balance.getByText(/В плане 7 дн\./)).toBeVisible();
  const help = page.locator('.vac-page .vac-help');
  await expect(help.locator('summary')).toHaveText('Как считаются дни');
  await help.locator('summary').press('Enter');
  await expect(help.getByText('Доступно 39 дн. · норма 28 дн. в год').first()).toBeVisible();
  await help.getByText('Как считаются дни').click();
  await page.screenshot({ path: path.join(shotDir, 'vac-summary-2027.png'), fullPage: true });

  const year = page.getByRole('group', { name: 'Год', exact: true });
  await year.getByRole('button', { name: '2028' }).click();
  await expect(year.getByRole('button', { name: '2028' })).toHaveClass('on');
  await expect(page.getByText('На этот год отпусков пока нет.')).toBeVisible();
  await page.screenshot({ path: path.join(shotDir, 'vac-year-2028.png'), fullPage: true });

  await year.getByRole('button', { name: '2027' }).click();
  await page.locator('[data-a="vacMore"][data-id="v2"]').click();
  await expect(page.locator('#ov .vac-sheet')).toContainText('7 календ. дн. отдыха · 7 дн. из отпуска');
  await page.screenshot({ path: path.join(shotDir, 'vac-detail.png') });
  await page.locator('#ov').getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.locator('[data-a="itab"][data-v="inc"]').click();
  await page.locator('[data-a="incMonthDetail"]').click();
  await expect(page.getByRole('heading', { name: 'Все выплаты' })).toBeVisible({ timeout: 5000 });
  await page.screenshot({ path: path.join(shotDir, 'inc-detail.png') });

  expect(logic.charged).toBe(7);
  expect(logic.loss).toBeGreaterThan(0);
  expect(logic.pay).toBeGreaterThan(0);
  expect(logic.totPay).toBeGreaterThanOrEqual(logic.pay);
  expect(Math.round((logic.amtSum - logic.adjSum) * 100) / 100).toBe(Math.round(logic.natSum * 100) / 100);
  expect(logic.doubleCut).toBe(false);
});

test('A78-6: yearForecastSheet binds yearFc on first open; clicks persist after reopen', async ({ page }) => {
  await probe(page, () => {
    synthScenario();
    S.onb = 1; S.setup = 1; S.demo = false; S.simple = false;
    S.ui = { vacYear: 2027 };
    delete S.ui.yearFc;
    closeSheet(true); NAV.sheet = false;
    tab = 'plan'; itab = 'inc'; render();
    window.__fcState = function () { return S.ui && S.ui.yearFc ? JSON.parse(JSON.stringify(S.ui.yearFc)) : null; };
  });
  const open = page.locator('.income-actions [data-a="yearForecast"]');
  await expect(open).toHaveText('Сколько получу за год?');
  expect(await page.evaluate(() => window.__fcState())).toBeNull();
  await open.click();
  await expect(page.locator('#year_fc_body')).toBeVisible();
  let st = await page.evaluate(() => window.__fcState());
  expect(st).toBeTruthy();
  expect(st.year).toBe(2027);

  await page.locator('[data-a="yearFcYear"][data-v="2026"]').click();
  await page.locator('[data-a="yearFcExpect"][data-v="expected"]').click();
  await page.locator('[data-a="yearFcRest"][data-v="without"]').click();
  await page.locator('[data-a="yearFcBasis"][data-v="accrual"]').click();
  st = await page.evaluate(() => window.__fcState());
  expect(st).toMatchObject({ year: 2026, expect: 'expected', rest: 'without', basis: 'accrual' });
  await expect(page.locator('[data-a="yearFcYear"][data-v="2026"].on')).toBeVisible();
  await expect(page.locator('[data-a="yearFcExpect"][data-v="expected"].on')).toBeVisible();

  await page.locator('#ov').getByRole('button', { name: 'Закрыть', exact: true }).click();
  await open.click();
  st = await page.evaluate(() => window.__fcState());
  expect(st).toMatchObject({ year: 2026, expect: 'expected', rest: 'without', basis: 'accrual' });
  await expect(page.locator('[data-a="yearFcYear"][data-v="2026"].on')).toBeVisible();
  await expect(page.locator('[data-a="yearFcRest"][data-v="without"].on')).toBeVisible();
  await expect(page.locator('[data-a="yearFcBasis"][data-v="accrual"].on')).toBeVisible();
});

test('A78-7: employer B hours — vac detail loss matches payrollExpected delta', async ({ page }) => {
  const r = await probe(page, () => {
    synthScenario();
    S.periods = [S.periods.find(p => p.id === 'v2')];
    T = '2027-06-15';
    const src = S.incomes.find(x => x.id === 'empB');
    const per = S.periods[0];
    const est = perEstForSource(per, src);
    const row = vacPeriodTotals(per).sources.find(s => s.id === 'empB');
    /* 14.06.2027 — перенос праздника; в графике Пн/Ср остаётся 16.06 → слот second июля */
    const payYms = Object.keys(est.payYms || {});
    const full = payYms.reduce((a, ym) => a + (sourcePayrollMonthNet(src, ym, true) || 0), 0);
    const cut = payYms.reduce((a, ym) => a + (sourcePayrollMonthNet(src, ym, false, per) || 0), 0);
    const rows = payYms.flatMap(ym => incomeRows(ym).filter(x => sourceRootId(x) === 'empB' && !x.vacPay && (x.sourceYM || ym) === ym));
    const nat = rows.reduce((a, x) => a + incomeNativeExpected(x, x.sourceYM || x.scheduled.slice(0, 7)), 0);
    const amt = rows.reduce((a, x) => a + (+x.amt || 0), 0);
    return {
      uses: sourceUsesPayrollLeave(src.source),
      payroll: !!est.payroll,
      payYms,
      loss: est.loss,
      wo: row.salaryWo,
      withAmt: row.salaryWith,
      full, cut, nat, amt,
      adj: rows.reduce((a, x) => a + perIncAdj(x, x.sourceYM || x.scheduled.slice(0, 7)), 0),
      methodA: S.incomes.find(x => x.id === 'empA').source.method,
      daysA: S.incomes.find(x => x.id === 'empA').source.days
    };
  });
  expect(r.uses).toBe(true);
  expect(r.payroll).toBe(true);
  expect(r.methodA).toBe('days');
  expect(r.daysA).toEqual([1, 2, 3, 4, 5]);
  expect(r.payYms).toContain('2027-07');
  expect(r.full).toBeGreaterThan(r.cut);
  expect(r.wo).toBe(r.full);
  expect(r.withAmt).toBe(r.cut);
  expect(r.loss).toBe(Math.round((r.full - r.cut) / 100) * 100);
  expect(r.nat).toBe(r.cut);
  expect(r.amt).toBe(r.cut);
  expect(r.adj).toBe(0);
});

test('A78-8: two vacations same month — period-isolated loss; draft skipped in budget', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    const src = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      days: [1, 2, 3, 4, 5], hours: 8, method: 'days', shift: false, share: 50,
      fullRateSalary: 100000, calendar: 'ru', restPolicy: 'paidLeave'
    };
    S.incomes = [{ id: 'job', name: 'Job', day: 25, source: src }];
    const a = { id: 'va', kind: 'vac', from: '2026-08-03', to: '2026-08-07', status: 'planned', sourceIds: ['job'], policies: { job: 'paidLeave' } };
    const b = { id: 'vb', kind: 'vac', from: '2026-08-10', to: '2026-08-14', status: 'planned', sourceIds: ['job'], policies: { job: 'paidLeave' } };
    const draft = { id: 'vd', kind: 'vac', from: '2026-08-17', to: '2026-08-21', status: 'draft', sourceIds: ['job'], policies: { job: 'paidLeave' } };
    S.periods = [a, b, draft];
    const srcRow = S.incomes[0];
    const estA = perEstForSource(a, srcRow);
    const estB = perEstForSource(b, srcRow);
    const estD = perEstForSource(draft, srcRow);
    const totA = vacPeriodTotals(a).sources.find(s => s.id === 'job');
    const totB = vacPeriodTotals(b).sources.find(s => s.id === 'job');
    const payYms = Array.from(new Set([].concat(Object.keys(estA.payYms || {}), Object.keys(estB.payYms || {}))));
    const full = payYms.reduce((s, ym) => s + (sourcePayrollMonthNet(srcRow, ym, true) || 0), 0);
    const cutBoth = payYms.reduce((s, ym) => s + (sourcePayrollMonthNet(srcRow, ym, false) || 0), 0);
    const cutA = payYms.reduce((s, ym) => s + (sourcePayrollMonthNet(srcRow, ym, false, a) || 0), 0);
    const cutB = payYms.reduce((s, ym) => s + (sourcePayrollMonthNet(srcRow, ym, false, b) || 0), 0);
    const cutDraftOnly = payYms.reduce((s, ym) => s + (sourcePayrollMonthNet(srcRow, ym, false, draft) || 0), 0);
    const budgetAug = sourcePayrollMonthNet(srcRow, '2026-08', false);
    const budgetNoDraft = (() => {
      S.periods = [a, b];
      const v = sourcePayrollMonthNet(srcRow, '2026-08', false);
      S.periods = [a, b, draft];
      return v;
    })();
    const leaveDraftDay = sourceDayOnLeave('2026-08-18', 'job');
    const leaveDraftScoped = sourceDayOnLeave('2026-08-18', 'job', { period: draft });
    return {
      lossA: estA.loss, lossB: estB.loss, lossD: estD.loss,
      woA: totA.salaryWo, withA: totA.salaryWith, woB: totB.salaryWo, withB: totB.salaryWith,
      deltaA: full - cutA, deltaB: full - cutB, deltaBoth: full - cutBoth,
      deltaDraft: full - cutDraftOnly,
      budgetAug, budgetNoDraft, leaveDraftDay, leaveDraftScoped,
      sumLoss: estA.loss + estB.loss
    };
  });
  expect(r.lossA).toBeGreaterThan(0);
  expect(r.lossB).toBeGreaterThan(0);
  expect(r.lossD).toBeGreaterThan(0);
  expect(r.lossA).toBe(Math.round(r.deltaA / 100) * 100);
  expect(r.lossB).toBe(Math.round(r.deltaB / 100) * 100);
  expect(r.withA).toBe(r.woA - r.deltaA);
  expect(r.withB).toBe(r.woB - r.deltaB);
  /* изолированные дельты ≈ совместный cut (±1 из-за round в payrollExpected); не 2× */
  expect(Math.abs(r.deltaA + r.deltaB - r.deltaBoth)).toBeLessThanOrEqual(1);
  expect(r.sumLoss).toBe(r.lossA + r.lossB);
  expect(r.sumLoss).toBeLessThan(2 * Math.round(r.deltaBoth / 100) * 100);
  expect(r.budgetAug).toBe(r.budgetNoDraft);
  expect(r.leaveDraftDay).toBe(false);
  expect(r.leaveDraftScoped).toBe(true);
});
