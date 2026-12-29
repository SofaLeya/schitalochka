const {test, expect} = require('@playwright/test');

async function probe(page, scenario){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if(!html.includes(marker)) throw Error('payout-dist-mode probe marker missing');
    await route.fulfill({response, body: html.replace(marker, 'window.__poDistProbe = ' + scenario.toString() + ';\n' + marker)});
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__poDistProbe());
}

test('реальный сценарий 2746/1987/759: toggle part↔all, cancel без prefs', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.irreg = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 10000, name: 'Карта'},
      {id: 'tab', type: 'save', start: 0, name: 'Таблы'},
      {id: 'paint', type: 'save', start: 0, name: 'Окрашивание'},
      {id: 'vpn', type: 'save', start: 0, name: 'ВПН'},
      {id: 'psy', type: 'save', start: 0, name: 'Психолог'}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = [];
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    S.payAllSave = {5: 'rules'};
    S.payoutPrefs = {};
    S.carry = [];
    const row = incomeRows('2026-12')[0];
    const occ = payKey(row);
    const opened = __schPayoutDist.open(5, '2026-12', false, occ);
    const all0 = __schPayoutDist.totals();
    const part = __schPayoutDist.mode('part');
    const partT = __schPayoutDist.totals();
    const planBtn = __schPayoutDist.fill('plan');
    const all1 = __schPayoutDist.mode('all');
    const allT = __schPayoutDist.totals();
    const prefsBeforeClose = JSON.parse(JSON.stringify(S.payoutPrefs || {}));
    closeSheet();
    const prefsAfterCancel = JSON.parse(JSON.stringify(S.payoutPrefs || {}));
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('part');
    const conf = __schPayoutDist.confirm();
    return {
      opened, all0, part, partT, planBtn, all1, allT,
      prefsBeforeClose, prefsAfterCancel,
      dayPref: (S.payoutPrefs || {})[dayPrefKey(5)] || null,
      occPref: (S.payoutPrefs || {})[occPrefKey(occ)],
      confEntries: conf.entries,
      confCarry: conf.carry,
      incomeAmt: S.entries.filter(e => e.type === 'i' && e.iid === 'job')[0].amt
    };
  });
  expect(r.opened.allSave).toBe(true);
  expect(r.all0.base).toBe(1987);
  expect(r.all0.inc).toBe(2746);
  expect(r.all0.sum).toBe(2746);
  expect(r.all0.life).toBe(0);
  expect(r.part.mode).toBe('part');
  expect(r.partT.sum).toBe(1987);
  expect(r.partT.life).toBe(759);
  expect(r.partT.shortVisible).toBe(false);
  expect(r.planBtn.sum).toBe(1987);
  expect(r.all1.mode).toBe('all');
  expect(r.allT.sum).toBe(2746);
  expect(r.allT.life).toBe(0);
  expect(r.prefsBeforeClose).toEqual({});
  expect(r.prefsAfterCancel).toEqual({});
  expect(r.dayPref).toBe(null);
  expect(r.occPref.mode).toBe('part');
  expect(r.confCarry).toEqual([]);
  expect(r.confEntries.reduce((a, e) => a + e.amt, 0)).toBe(1987);
  expect(r.incomeAmt).toBe(2746);
});

test('факт < = > обязательств; ручное уменьшение излишка без carry', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 10000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = []; S.payAllSave = {5: 'rules'}; S.payoutPrefs = {}; S.carry = [];
    const occ = payKey(incomeRows('2026-12')[0]);
    const out = {};
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 1500, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('part');
    out.lt = __schPayoutDist.totals();
    out.ltShort = poTotals().short;
    out.ltLabel = document.getElementById('po_ct').textContent;
    out.expectedIncome = document.querySelector('.po-income strong').textContent;
    closeSheet();
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 1987, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    __schPayoutDist.open(5, '2026-12', false, occ);
    out.eq = __schPayoutDist.totals();
    closeSheet();
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    S.carry = [];
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('all');
    document.querySelectorAll('.po_in[data-rule]').forEach(e => {
      e.value = e.dataset.base;
      e.dataset.plan = e.dataset.base;
    });
    document.querySelectorAll('.po_in[data-allsave-rest]').forEach(e => { e.value = 0; e.dataset.plan = 0; });
    poUpd();
    out.manual = __schPayoutDist.totals();
    __schPayoutDist.mode('part');
    const sel = document.getElementById('po_short');
    if(sel){ sel.value = 'carryNext'; poShortChanged('carryNext'); }
    out.conf = __schPayoutDist.confirm();
    return out;
  });
  expect(r.lt.base).toBe(1987);
  expect(r.lt.inc).toBe(1500);
  expect(r.lt.shortVisible).toBe(true);
  expect(r.ltShort).toBe(487);
  expect(r.expectedIncome.replace(/\s/g, ' ')).toBe('2 736 ₽');
  expect(r.ltLabel.replace(/\s/g, ' ')).toBe('На копилки не хватает 487 ₽.');
  expect(r.eq.life).toBe(0);
  expect(r.eq.shortVisible).toBe(false);
  expect(r.manual.life).toBe(759);
  expect(r.manual.shortVisible).toBe(false);
  expect(r.conf.carry).toEqual([]);
});

test('уже отмеченные переводы не дублируются; reopen восстанавливает mode', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 10000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = []; S.payAllSave = {5: 'rules'}; S.payoutPrefs = {}; S.carry = [];
    const occ = payKey(incomeRows('2026-12')[0]);
    setPayoutPref(occPrefKey(occ), {mode: 'part'});
    S.entries = [
      {id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'},
      {id: 't1', type: 't', amt: 670, date: '2026-12-04', payYm: '2026-12', rule: 'r1', from: 'main', to: 'tab', note: 'Таблы', payKey: occ},
      {id: 't2', type: 't', amt: 867, date: '2026-12-04', payYm: '2026-12', rule: 'r2', from: 'main', to: 'paint', note: 'Окрашивание', payKey: occ}
    ];
    const st = __schPayoutDist.open(5, '2026-12', true, occ);
    const done = [].slice.call(document.querySelectorAll('.po_in[data-done]')).length;
    const openN = [].slice.call(document.querySelectorAll('.po_in:not([data-done])')).length;
    const before = S.entries.filter(e => e.type === 't').length;
    __schPayoutDist.confirm();
    const after = S.entries.filter(e => e.type === 't').length;
    return {st, done, openN, before, after, mode: (S.payoutPrefs[occPrefKey(occ)] || {}).mode};
  });
  expect(r.st.mode).toBe('part');
  expect(r.done).toBe(2);
  expect(r.openN).toBeGreaterThan(0);
  expect(r.after).toBeGreaterThanOrEqual(r.before);
  expect(r.mode).toBe('part');
});

test('два работодателя: override одной occ не трогает другую; day prefs целы', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{id: 'main', type: 'main', start: 50000}, {id: 's', type: 'save', start: 0}];
    S.incomes = [
      {id: 'a', name: 'A', day: 5, amt: 3000, source: {kind: 'other', planMode: 'manual', amount: 3000, start: '2026-01-01'}},
      {id: 'b', name: 'B', day: 5, amt: 4000, source: {kind: 'other', planMode: 'manual', amount: 4000, start: '2026-01-01'}}
    ];
    S.rules = [{id: 'r', day: 5, acc: 's', amt: 1000, name: 'Копилка'}];
    S.recur = []; S.entries = []; S.payAllSave = {5: 'rules'}; S.payoutPrefs = {};
    setPayoutPref(dayPrefKey(5), {mode: 'all', allRest: 'rules'});
    const rows = incomeRows('2026-12').filter(x => +x.day === 5);
    const rowA = rows.find(x => (x.parent || x.id) === 'a') || rows[0];
    const rowB = rows.find(x => (x.parent || x.id) === 'b') || rows[1] || rows[0];
    const occA = payKey(rowA);
    const occB = payKey(rowB);
    S.entries = [
      {id: 'ia', type: 'i', iid: rowA.id, date: '2026-12-04', amt: 3000, acc: 'main', cat: 'salary', payYm: '2026-12'}
    ];
    __schPayoutDist.open(5, '2026-12', false, occA);
    __schPayoutDist.mode('part');
    __schPayoutDist.confirm();
    return {
      day: (S.payoutPrefs[dayPrefKey(5)] || {}).mode,
      a: resolvePayoutPref(5, sourceRootId(rowA), occA).mode,
      b: resolvePayoutPref(5, sourceRootId(rowB), occB).mode,
      payAll: payAllSave(5)
    };
  });
  expect(r.day).toBe('all');
  expect(r.a).toBe('part');
  expect(r.b).toBe('all');
  expect(r.payAll).toBe(true);
});

test('occ part: forecast/life видят остаток; следующая выплата без override', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 10000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = []; S.entries = []; S.payAllSave = {5: 'rules'}; S.payoutPrefs = {};
    const row = incomeRows('2026-12')[0];
    const occ = payKey(row);
    setPayoutPref(occPrefKey(occ), {mode: 'part'});
    const ev = plannedItems('2026-11-25', 45);
    const inc = ev.find(e => e.kind === 'in' && e.payDay === 5 && e.ym === '2026-12');
    const left = lifePayoutLeft(inc.date, ev);
    const nextMode = resolvePayoutPref(5, 'job', makeOccKey('job', '2027-01', '5')).mode;
    return {allSave: !!inc.allSave, left, nextMode, amt: inc.amt, savings: fullPlan().save};
  });
  expect(r.allSave).toBe(false);
  expect(r.left).toBe(749);
  expect(r.savings).toBe(1987);
  expect(r.nextMode).toBe('all');
});

test('существующий carry и shortfall по базе; FX migrate prefs', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 10000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = [];
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    S.payAllSave = {5: 'rules'}; S.payoutPrefs = {};
    const occ = payKey(incomeRows('2026-12')[0]);
    S.carry = [{id: 'c1', acc: 'tab', amt: 100, from: '2026-11-05', fromPayKey: 'day:5|2026-11', toPayKey: occ, toDate: '2026-12-04'}];
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('part');
    const withCarry = __schPayoutDist.totals();
    const carryRows = document.querySelectorAll('.po_in[data-carry]').length;
    closeSheet();
    setPayoutPref(occPrefKey(occ), {mode: 'part'});
    S.accounts.push({id: 'eur', type: 'save', start: 0, name: 'EUR', cur: 'EUR'});
    S.rates = Object.assign({}, S.rates || {}, {EUR: 100});
    const pref = resolvePayoutPref(5, sourceRootId(incomeRows('2026-12')[0]), occ);
    const round = migrate(JSON.parse(JSON.stringify(S)));
    return {withCarry, carryRows, prefMode: pref.mode, migratedOcc: (round.payoutPrefs || {})[occPrefKey(occ)]};
  });
  expect(r.carryRows).toBe(1);
  expect(r.withCarry.shortVisible).toBe(false);
  expect(r.prefMode).toBe('part');
  expect(r.migratedOcc.mode).toBe('part');
});

test('poReplanAllSave: carry и done-сверх-базы не раздаются повторно', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 20000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = []; S.payAllSave = {5: 'rules'}; S.payoutPrefs = {};
    const occ = payKey(incomeRows('2026-12')[0]);
    /* 1) carry уменьшает излишек */
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    S.carry = [{id: 'c1', acc: 'paint', amt: 100, from: '2026-11-05', toPayKey: occ, toDate: '2026-12-04'}];
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('all');
    const withCarry = __schPayoutDist.totals();
    const ruleSum = [].slice.call(document.querySelectorAll('.po_in[data-rule]')).reduce((a, e) => a + (+e.value || 0), 0);
    closeSheet();
    /* 2) done сверх base — не раздаём 200 снова */
    S.carry = [];
    S.entries = [
      {id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'},
      {id: 't1', type: 't', amt: 870, date: '2026-12-04', payYm: '2026-12', rule: 'r1', from: 'main', to: 'tab', payKey: occ}
    ];
    __schPayoutDist.open(5, '2026-12', true, occ);
    __schPayoutDist.mode('all');
    const openExtra = [].slice.call(document.querySelectorAll('.po_in[data-rule]:not([data-done])'))
      .reduce((a, e) => a + Math.max(0, (+e.value || 0) - (+e.dataset.base || 0)), 0);
    return {
      carryRows: document.querySelectorAll('.po_in[data-carry]').length,
      withCarry, ruleSum,
      /* после closeSheet carryRows уже 0 — сохранили ruleSum/life из withCarry */
      lifeWithCarry: withCarry.life,
      openExtra, doneVal: +document.querySelector('.po_in[data-rule=r1]').value
    };
  });
  expect(r.withCarry.sum).toBe(2746);
  expect(r.ruleSum).toBe(2646); // 1987 + (759-100)
  expect(r.lifeWithCarry).toBe(0);
  expect(r.doneVal).toBe(870);
  expect(r.openExtra).toBe(559); // 759 - 200
});

test('restore rest; fit→part; part>surplusPolicy=rules; merge3 sync', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S.demo = false; S.simple = false; S.rare = []; S.planFrom = '2026-01-01';
    S.accounts = [
      {id: 'main', type: 'main', start: 20000},
      {id: 'tab', type: 'save', start: 0},
      {id: 'paint', type: 'save', start: 0},
      {id: 'vpn', type: 'save', start: 0},
      {id: 'psy', type: 'save', start: 0},
      {id: 'fund', type: 'save', start: 0}
    ];
    S.incomes = [{id: 'job', name: 'Мелочь', day: 5, amt: 2736}];
    S.rules = [
      {id: 'r1', day: 5, acc: 'tab', amt: 670, name: 'Таблы'},
      {id: 'r2', day: 5, acc: 'paint', amt: 867, name: 'Окрашивание'},
      {id: 'r3', day: 5, acc: 'vpn', amt: 75, name: 'ВПН'},
      {id: 'r4', day: 5, acc: 'psy', amt: 375, name: 'Психолог'}
    ];
    S.recur = []; S.carry = [];
    const occ = payKey(incomeRows('2026-12')[0]);
    setPayoutPref(dayPrefKey(5), {mode: 'all', allRest: 'fund', surplusPolicy: 'rules'});
    setPayoutPref(occPrefKey(occ), {mode: 'all', allRest: 'fund'});
    S.entries = [
      {id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'},
      {id: 't1', type: 't', amt: 670, date: '2026-12-04', payYm: '2026-12', rule: 'r1', from: 'main', to: 'tab', payKey: occ},
      {id: 't2', type: 't', amt: 867, date: '2026-12-04', payYm: '2026-12', rule: 'r2', from: 'main', to: 'paint', payKey: occ},
      {id: 't3', type: 't', amt: 75, date: '2026-12-04', payYm: '2026-12', rule: 'r3', from: 'main', to: 'vpn', payKey: occ},
      {id: 't4', type: 't', amt: 375, date: '2026-12-04', payYm: '2026-12', rule: 'r4', from: 'main', to: 'psy', payKey: occ},
      {id: 'tr', type: 't', amt: 759, date: '2026-12-04', payYm: '2026-12', from: 'main', to: 'fund', payKey: occ, allSaveRest: 1, note: 'остаток сверх правил'}
    ];
    const st = __schPayoutDist.open(5, '2026-12', true, occ);
    const restDone = document.querySelectorAll('.po_in[data-allsave-rest][data-done]').length;
    const restVal = +((document.querySelector('.po_in[data-allsave-rest]') || {}).value || 0);
    closeSheet();

    /* постоянная surplusPolicy=rules, но явный toggle part → life */
    setPayoutPref(dayPrefKey(5), {mode: 'part', surplusPolicy: 'rules', allRest: 'fund'});
    delete S.payoutPrefs[occPrefKey(occ)];
    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('part');
    const sessionPref = Object.assign({}, sh.pref);
    const applied = applySurplusToRules(
      [{id: 'r1', amt: 670, baseAmt: 670}, {id: 'r2', amt: 867, baseAmt: 867}],
      2746,
      sessionPref
    );
    const partBlocks = applied.every(x => x.amt === x.baseAmt) && sessionPref.surplusPolicy === 'life';
    closeSheet();

    S.entries = [{id: 'got', type: 'i', iid: 'job', date: '2026-12-04', amt: 2746, acc: 'main', cat: 'salary', payYm: '2026-12'}];
    S.payoutPrefs = {};
    setPayoutPref(dayPrefKey(5), {mode: 'all', allRest: 'rules'});
    __schPayoutDist.open(5, '2026-12', false, occ);
    __schPayoutDist.mode('all');
    __schPayoutDist.fill('fit');
    const beforeFit = __schPayoutDist.totals();
    __schPayoutDist.confirm();
    const saved = S.payoutPrefs[occPrefKey(occ)] || {};
    const resolved = resolvePayoutPref(5, sourceRootId(incomeRows('2026-12')[0]), occ);
    const earmark = payDayEarmarkedLive('2026-12-04');

    const merged = merge3(
      {payoutPrefs: {}},
      {payoutPrefs: {[occPrefKey(occ)]: {mode: 'part', surplusPolicy: 'life'}}},
      {payoutPrefs: {[dayPrefKey(5)]: {mode: 'all', allRest: 'rules'}}}
    );

    return {
      stMode: st.mode, restDone, restVal, partBlocks, beforeFit,
      savedMode: saved.mode, savedSurplus: saved.surplusPolicy, resolvedMode: resolved.mode,
      earmark,
      mergedOcc: merged.payoutPrefs[occPrefKey(occ)],
      mergedDay: merged.payoutPrefs[dayPrefKey(5)]
    };
  });
  expect(r.restDone).toBe(1);
  expect(r.restVal).toBe(759);
  expect(r.partBlocks).toBe(true);
  expect(r.beforeFit.life).toBe(759);
  expect(r.savedMode).toBe('part');
  expect(r.savedSurplus).toBe('life');
  expect(r.resolvedMode).toBe('part');
  expect(r.earmark).toBe(0);
  expect(r.mergedOcc.mode).toBe('part');
  expect(r.mergedDay.mode).toBe('all');
});

test('первое открытие 2774/2746: carry и выплаченный излишек учитываются один раз', async ({page}) => {
  const r = await probe(page, () => {
    T = '2026-12-04';
    S = migrate({
      onb: 1, setup: 1, cur: 'RUB', simple: false, planFrom: '2026-12-01',
      accounts: [{id:'main',type:'main',start:10000}, ...['a','b','c','d'].map(id => ({id,type:'save',start:0,name:id}))],
      incomes: [
        {id:'job',name:'Студия «Маяк»',day:5,amt:2736},
        {id:'other',name:'Проект',day:18,amt:15000}
      ],
      rules: [670,867,75,375].map((amt,i) => ({id:'r'+i,day:5,acc:'abcd'[i],amt})),
      entries: [], recur: [],
    });
    const date = T, ym = '2026-12', occ = payKey(incomeRows(ym).find(x => x.id === 'job'));
    const carry = {id:'carry',acc:'b',amt:100,from:'2026-11-05',toPayKey:occ,toDate:date};
    setPayoutPref(dayPrefKey(5), {mode:'all',allRest:'rules'});
    S.carry = [carry];
    S.entries = [
      {id:'received',type:'i',iid:'job',amt:2746,date,acc:'main',cat:'salary',payYm:ym},
      {id:'done-rule',type:'t',amt:1020,date,from:'main',to:'a',rule:'r0',payYm:ym,payKey:occ}
    ];
    const finance = () => {
      const flow = plannedItems('2026-12-03', 35);
      return {budget:dayLimit(), balance:balance(), safe:payPraiseSpare(),
        life:lifePayoutLeft(date,flow), reserved:payDayEarmarkedLive(date), mood:paydayPet().msg, offer:!!paydayPet().tip};
    };
    const checkbox = selector => document.querySelector(selector).nextElementSibling.click();
    const counts = () => ({
      done: document.querySelectorAll('.po_in[data-done]').length,
      pendingCarry: document.querySelectorAll('.po_in[data-carry]').length,
      paidCarry: document.querySelectorAll('.po_in[data-paid-carry][data-done]').length,
    });
    const transfers = () => S.entries.filter(e => e.type === 't').map(e => ({id:e.id,amt:e.amt,carry:e.carryRestore?.id}));
    const before = finance();
    __schPayoutDist.open(5, ym, true, occ);
    const first = {totals:__schPayoutDist.totals(), rows:counts(), finance:finance(), transfers:transfers()};
    __schPayoutDist.mode('part');
    const beforeCancel = finance();
    closeSheet(true);
    __schPayoutDist.open(5, ym, false, occ);
    const fromApply = __schPayoutDist.totals();

    document.querySelector('.po_in[data-carry]').value = '60';
    checkbox('.po_in[data-carry]');
    const afterCheck = {rows:counts(), remainder:S.carry[0].amt};
    closeSheet(true);
    __schPayoutDist.open(5, ym, true, occ);
    const restored = {rows:counts(), totals:__schPayoutDist.totals()};
    checkbox('.po_in[data-paid-carry]');
    const afterUncheck = {rows:counts(), amount:S.carry[0].amt, transfers:transfers()};
    checkbox('.po_in[data-rule=r0]');
    checkbox('.po_in[data-rule=r0]');
    __schPayoutDist.confirm();
    const saved = {transfers:transfers(), finance:finance(), income:S.entries.find(e => e.id === 'received').amt, carry:S.carry.length};
    __schPayoutDist.open(5, ym, true, occ);
    const reopened = {rows:counts(), totals:__schPayoutDist.totals()};
    __schPayoutDist.confirm();
    return {before,first,beforeCancel,fromApply,afterCheck,restored,afterUncheck,saved,reopened,again:transfers()};
  });
  expect(r.first.totals).toMatchObject({inc:2746,sum:2746,life:0,base:2087,shortVisible:false});
  expect(r.first.rows).toEqual({done:1,pendingCarry:1,paidCarry:0});
  expect(r.first.finance).toEqual(r.before);
  expect(r.beforeCancel).toEqual(r.before);
  expect(r.fromApply.sum).toBe(2746);
  expect(r.first.transfers).toEqual([{id:'done-rule',amt:1020,carry:undefined}]);
  expect(r.afterCheck).toEqual({rows:{done:2,pendingCarry:1,paidCarry:1},remainder:40});
  expect(r.restored).toMatchObject({rows:{done:2,pendingCarry:1,paidCarry:1},totals:{sum:2746,life:0}});
  expect(r.afterUncheck).toEqual({rows:{done:1,pendingCarry:1,paidCarry:0},amount:100,transfers:r.first.transfers});
  expect(r.saved.transfers).toHaveLength(5);
  expect(r.saved.transfers.reduce((sum,e) => sum+e.amt,0)).toBe(2746);
  expect(r.saved.transfers.filter(e => e.carry === 'carry')).toEqual([expect.objectContaining({amt:100})]);
  expect(r.saved).toMatchObject({income:2746,carry:0,finance:{balance:10000,budget:r.before.budget,life:0,reserved:0,mood:r.before.mood}});
  expect(r.before.reserved).toBe(1726);
  expect(r.before.offer).toBe(false);
  expect(r.saved.finance.offer).toBe(false);
  expect(r.reopened).toMatchObject({rows:{done:5,pendingCarry:0,paidCarry:1},totals:{sum:2746,life:0}});
  expect(r.again).toEqual(r.saved.transfers);
});

for(const dest of ['rules','bonus']){
  test('будущая выплата: '+(dest==='rules'?'остаток распределён по правилам':'остаток виден отдельной строкой'),async({page})=>{
    await page.setViewportSize({width:320,height:680});
    const result=await probe(page,()=>{
      T='2026-12-01';S.cur='RUB';S.demo=false;S.simple=false;S.setup=1;S.onb=1;
      S.planFrom=T;S.recur=[];S.rare=[];S.carry=[];S.entries=[];S.planPhase=null;S.potPlans={};
      S.ruleZero={};S.payoutPrefs={};S.skips=[];delete S.billStash;
      S.accounts=[{id:'m',type:'main',start:5000,name:'Карта'},
        {id:'a',type:'save',start:0,name:'Ремонт'},{id:'b',type:'save',start:0,name:'Поездка'},
        {id:'bonus',type:'save',start:0,name:'Запас'}];
      S.incomes=[{id:'i',name:'Подработка',day:10,amt:1250,acc:'m'}];
      S.rules=[{id:'r1',day:10,acc:'a',amt:600},{id:'r2',day:10,acc:'b',amt:200}];
      window.setForecastDestination=(dest)=>{
        S.payAllSave={10:dest};closeSheet(true);NAV.sheet=false;tab='plan';itab='save';render();
      };
      window.getForecastState=()=>JSON.stringify([S.entries,S.rules,S.payoutPrefs]);
      return window.getForecastState();
    });
    await page.evaluate(dest=>window.setForecastDestination(dest),dest);
    await page.locator('.pot-configured-next [data-a="potPayoutDetail"]').first().click();
    const sheet=page.locator('#ov .sheet'), money=sheet.locator('.plan-payout-lines .row strong');
    await expect(sheet).toContainText(/1.250/);
    await expect(sheet).toContainText('Вся выплата в копилки');
    await expect(sheet).not.toContainText(/Останется на жизнь\s*0/);
    if(dest==='rules'){
      await expect(money).toHaveText(['938 ₽','312 ₽']);
      await expect(sheet.locator('.plan-payout-lines')).toContainText('По правилу + остаток');
    }else{
      await expect(money).toHaveText(['600 ₽','200 ₽','450 ₽']);
      await expect(sheet.locator('.plan-payout-lines .row').last()).toContainText('Запас');
      await expect(sheet.locator('.plan-payout-lines .row').last()).toContainText('Остаток сверх правил');
    }
    expect(await page.evaluate(()=>window.getForecastState())).toBe(result);
  });
}
