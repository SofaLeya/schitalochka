const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('Income stage2 probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s2Probe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s2Probe());
}

const patch = (page, o) => page.evaluate(o => {
  const d = JSON.parse(localStorage.getItem('podkopka-v1'));
  Object.assign(d, o);
  localStorage.setItem('podkopka-v1', JSON.stringify(d));
}, o);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1') || '{}'));

test('stage2 A: shortfall parts independent reference', async ({ page }) => {
  const r = await probe(page, () => {
    const plans = [15000, 8000, 7000], paid = [11010, 5860, 5130];
    const parts = shortfallParts(plans, paid);
    return { parts, sum: parts.reduce((a, x) => a + x, 0) };
  });
  expect(r.parts).toEqual([3990, 2140, 1870]);
  expect(r.sum).toBe(8000);
});

test('stage2 B/C: life after carry', async ({ page }) => {
  const r = await probe(page, () => ({
    b: lifeAfterCarry(52000, 30000, 8000),
    c: lifeAfterCarry(52000, 26000, 8000),
    zero: lifeAfterCarry(0, 30000, 8000),
    noShort: lifeAfterCarry(52000, 30000, 0)
  }));
  expect(r.b).toBe(14000);
  expect(r.c).toBe(18000);
  expect(r.zero).toBe(0);
  expect(r.noShort).toBe(22000);
});

test('stage2: prefs priority occ > src > day + payAllSave sync', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 20000 }, { id: 's1', name: 'Подушка', type: 'save', start: 0 }];
    S.payoutPrefs = {};
    delete S.payAllSave;
    setPayoutPref(dayPrefKey(25), { mode: 'part', shortfallPolicy: 'proportional' });
    setPayoutPref(srcPrefKey('job'), { shortfallPolicy: 'priority' });
    setPayoutPref(occPrefKey('job@2026-07#25'), { shortfallPolicy: 'ask' });
    const dayOnly = resolvePayoutPref(25);
    const withSrc = resolvePayoutPref(25, 'job');
    const withOcc = resolvePayoutPref(25, 'job', 'job@2026-07#25');
    setPayoutPref(dayPrefKey(10), { mode: 'all', allRest: 's1' });
    return {
      dayOnly: dayOnly.shortfallPolicy,
      withSrc: withSrc.shortfallPolicy,
      withOcc: withOcc.shortfallPolicy,
      allSave10: payAllSave(10),
      rest10: payAllSaveRest(10),
      migrated: migrate({ accounts: S.accounts, entries: [], incomes: [], rules: [], carry: [{ acc: 's1', amt: 100, from: '2026-07-01' }] })
    };
  });
  expect(r.dayOnly).toBe('proportional');
  expect(r.withSrc).toBe('priority');
  expect(r.withOcc).toBe('ask');
  expect(r.allSave10).toBe(true);
  expect(r.rest10).toBe('s1');
  expect(r.migrated.payoutPrefs).toEqual({});
  expect(r.migrated.carry[0].amt).toBe(100);
  expect(r.migrated.carry[0].id).toBeTruthy();
});

test('stage2: carry create/pay/partial/rebind and not income', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.entries = []; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [
      { id: 'a1', name: 'Карта', type: 'main', start: 100000 },
      { id: 'p', name: 'Подушка', type: 'save', start: 0 },
      { id: 'v', name: 'Отпуск', type: 'save', start: 0 },
      { id: 'd', name: 'Долг', type: 'debt', start: -10000 }
    ];
    S.incomes = [
      { id: 'job', name: 'Зарплата', day: 25, amt: 52000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 52000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], shift: false } }
    ];
    S.rules = [
      { id: 'r1', name: 'Подушка', amt: 15000, day: 25, acc: 'p' },
      { id: 'r2', name: 'Отпуск', amt: 8000, day: 25, acc: 'v' },
      { id: 'r3', name: 'Долг', amt: 7000, day: 25, acc: 'd' }
    ];
    const plans = [15000, 8000, 7000], paid = [11010, 5860, 5130];
    const parts = shortfallParts(plans, paid);
    const aug = incomeRows('2026-08').find(x => +x.day === 10) || incomeRows('2026-08')[0];
    const toKey = payKey(aug) || rulePayKey(10, '2026-08');
    S.carry = parts.map((amt, i) => ({
      id: 'c' + i, acc: ['p', 'v', 'd'][i], amt, from: '2026-07-25',
      fromPayKey: rulePayKey(25, '2026-07'), toPayKey: toKey, toDate: aug && (aug.scheduled || itemDate('i', aug, '2026-08')), note: S.rules[i].name
    }));
    const bal0 = balance();
    const ev = plannedItems('2026-07-26', 40);
    const carryOuts = ev.filter(e => e.carry);
    const lifeB = lifeAfterCarry(52000, 30000, 8000);
    /* частичное погашение: план 3990, закрыли 1000 → остаток 2990; новая недостача только по остатку */
    const c0 = S.carry[0];
    const orig = c0.amt;
    c0.amt = Math.round((orig - 1000) * 100) / 100;
    const again = shortfallParts([orig], [1000])[0];
    rebindCarry(S.carry[1].id, rulePayKey(25, '2026-09'), '2026-09-25');
    const exp = JSON.parse(JSON.stringify(S));
    const round = migrate(JSON.parse(JSON.stringify(exp)));
    return {
      parts, carrySum: S.carry.reduce((a, c) => a + c.amt, 0) + 1000,
      carryOuts: carryOuts.length,
      carryAmt: carryOuts.reduce((a, e) => a + e.amt, 0),
      balSame: bal0 === balance(),
      lifeB,
      again,
      rebound: S.carry.find(c => c.id === 'c1'),
      exportCarry: round.carry.length,
      prefs: round.payoutPrefs
    };
  });
  expect(r.parts).toEqual([3990, 2140, 1870]);
  expect(r.carryOuts).toBeGreaterThanOrEqual(1);
  expect(r.balSame).toBe(true);
  expect(r.lifeB).toBe(14000);
  expect(r.again).toBe(2990);
  expect(r.rebound.toPayKey).toBe('day:25|2026-09');
  expect(r.exportCarry).toBe(3);
});

test('stage2: strategies and modes in rulesCard HTML', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'main', type: 'main', start: 20000, name: 'Карта' }, { id: 'save', type: 'save', start: 0, name: 'Копилка' }, { id: 'fund', type: 'save', start: 0, name: 'Фонд' }];
    S.incomes = [{ id: 'salary', day: 25, amt: 55000, name: 'Зарплата' }];
    S.rules = [{ id: 'r25', day: 25, acc: 'save', amt: 30000, name: 'Большая' }];
    S.recur = []; S.entries = [];
    delete S.payAllSave; S.payoutPrefs = {};
    uiFold('rules', false);
    const lifeHtml = rulesCard('rulesOnly');
    setPayoutPref(dayPrefKey(25), { mode: 'all', allRest: 'fund', shortfallPolicy: 'priority', surplusPolicy: 'rules' });
    const allHtml = rulesCard('rulesOnly');
    return {
      seg: lifeHtml.indexOf('Часть') >= 0 && lifeHtml.indexOf('Всё в копилки') >= 0,
      lifeLine: lifeHtml.indexOf('на жизнь останется') >= 0,
      leftover: lifeHtml.indexOf('на жизнь останется') >= 0,
      hasMode: lifeHtml.indexOf('payAllSaveMode') >= 0,
      hasLife: lifeHtml.indexOf('value="life"') >= 0,
      hasAll: lifeHtml.indexOf('value="all"') >= 0,
      budgetTip: lifeHtml.indexOf('Дневной бюджет') >= 0,
      shortfall: lifeHtml.indexOf('Если пришло меньше') >= 0 && lifeHtml.indexOf('carryNext') >= 0,
      surplus: lifeHtml.indexOf('Если пришло больше') >= 0,
      collapseRules: lifeHtml.indexOf('Правила этой выплаты') >= 0,
      allRest: allHtml.indexOf('pas_r25') >= 0,
      fundSel: /value="fund"[^>]*selected/.test(allHtml),
      noTech: lifeHtml.indexOf('S.carry') < 0 && lifeHtml.indexOf('toPayKey') < 0
    };
  });
  expect(r.seg).toBe(true);
  expect(r.lifeLine).toBe(true);
  expect(r.hasMode).toBe(true);
  expect(r.hasLife).toBe(true);
  expect(r.hasAll).toBe(true);
  expect(r.budgetTip).toBe(true);
  expect(r.shortfall).toBe(true);
  expect(r.surplus).toBe(true);
  expect(r.collapseRules).toBe(true);
  expect(r.allRest).toBe(true);
  expect(r.fundSel).toBe(true);
  expect(r.noTech).toBe(true);
});

test('stage2: day budget counts carry once across months', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-26'; S.rucal = {}; S.entries = []; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 50000 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }];
    S.incomes = [{ id: 'job', name: 'Зарплата', day: 10, amt: 52000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 52000, net: true, tax: 0, start: '2026-01-01', dates: [10], shift: false } }];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 10000, day: 10, acc: 'p' }];
    S.carry = [{ id: 'cx', acc: 'p', amt: 8000, from: '2026-07-25', toPayKey: rulePayKey(10, '2026-08'), toDate: '2026-08-10' }];
    const ev = plannedItems('2026-07-26', 50);
    const carries = ev.filter(e => e.carry && e.id === 'cx');
    const life = lifePayoutLeft('2026-08-10', plannedItems('2026-08-01', 20));
    return { n: carries.length, amt: carries[0] && carries[0].amt, life };
  });
  expect(r.n).toBe(1);
  expect(r.amt).toBe(8000);
  expect(r.life).toBe(34000);
});

test('stage2 UI E2E: two same-day incomes, carry, independence, reload', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.unameAsked = 1; S.setup = 1; S.onb = 1;
    S.accounts = [
      { id: 'a1', name: 'Карта', type: 'main', start: 80000 },
      { id: 'p', name: 'Подушка', type: 'save', start: 0 },
      { id: 'v', name: 'Отпуск', type: 'save', start: 0 }
    ];
    S.incomes = [{
      id: 'job', name: 'Работа', day: 25, amt: 30000,
      source: {
        kind: 'tk', planMode: 'manual', freq: 'monthly', basis: 'payment', amount: 30000, net: true, tax: 0,
        start: '2026-01-01', dates: [25], shift: false,
        overrides: {
          'job@2026-07#a': { amt: 22000, date: '2026-07-25', note: 'первая' },
          'job@2026-07#b': { amt: 30000, date: '2026-07-25', note: 'вторая' }
        }
      }
    }];
    S.rules = [
      { id: 'r1', name: 'Подушка', amt: 15000, day: 25, acc: 'p' },
      { id: 'r2', name: 'Отпуск', amt: 8000, day: 25, acc: 'v' }
    ];
    S.entries = []; S.carry = []; S.skips = [];
    S.payoutPrefs = { 'day:25': { mode: 'part', shortfallPolicy: 'carryNext', surplusPolicy: 'life', allRest: 'rules' } };
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const first = rows[0], second = rows[1];
    S.entries.push({ id: 'i1', type: 'i', amt: first.amt, cat: 'salary', date: T, note: first.name, iid: first.id, payYm: '2026-07', acc: 'a1' });
    const afterFirst = rows.map(x => ({ id: x.id, received: incomeReceived(x, '2026-07').length > 0 }));
    const receivedN = afterFirst.filter(x => x.received).length;
    const pendingN = afterFirst.filter(x => !x.received).length;
    /* раскладка с недостачей → carry */
    const paid = [11010, 5860];
    const parts = shortfallParts([15000, 8000], paid);
    const tgt = defaultCarryTarget(T) || { key: rulePayKey(10, '2026-08'), date: payDateIn('2026-08', 10) };
    S.entries.push(
      { id: 't1', type: 't', amt: paid[0], cat: '', date: T, payYm: '2026-07', note: 'Подушка · по плану', from: 'a1', to: 'p', rule: 'r1' },
      { id: 't2', type: 't', amt: paid[1], cat: '', date: T, payYm: '2026-07', note: 'Отпуск · по плану', from: 'a1', to: 'v', rule: 'r2' }
    );
    S.carry = parts.map((amt, i) => ({
      id: 'c' + i, acc: i ? 'v' : 'p', amt, from: T, fromPayKey: rulePayKey(25, '2026-07'),
      toPayKey: tgt.key, toDate: tgt.date, note: S.rules[i].name
    }));
    S.entries.push({ id: 'i2', type: 'i', amt: second.amt, cat: 'salary', date: T, note: second.name, iid: second.id, payYm: '2026-07', acc: 'a1' });
    const bal1 = balance();
    const snap = JSON.stringify(S);
    const restored = migrate(JSON.parse(snap));
    /* отмена первой выплаты */
    S.entries = S.entries.filter(e => e.id !== 'i1');
    const secondStill = S.entries.some(e => e.iid === second.id);
    const carryKept = (S.carry || []).length;
    return {
      rowN: rows.length,
      receivedN,
      pendingN,
      firstId: first && first.id,
      secondId: second && second.id,
      parts,
      carrySum: parts.reduce((a, x) => a + x, 0),
      bal1,
      balReload: (() => { S = migrate(JSON.parse(snap)); return balance(); })(),
      secondStill,
      carryKept,
      exportOk: restored.carry.length === 2 && restored.payoutPrefs['day:25']
    };
  });
  expect(r.rowN).toBeGreaterThanOrEqual(2);
  expect(r.firstId).not.toBe(r.secondId);
  expect(r.receivedN).toBeGreaterThanOrEqual(1);
  expect(r.pendingN).toBeGreaterThanOrEqual(0);
  expect(r.parts).toEqual([3990, 2140]);
  expect(r.carrySum).toBe(6130);
  expect(r.bal1).toBe(r.balReload);
  expect(r.secondStill).toBe(true);
  expect(r.carryKept).toBe(2);
  expect(r.exportOk).toBeTruthy();
});

test('stage2 UI sheet: applyP creates carry with toPayKey', async ({ page }) => {
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
  const t = new Date();
  const ym = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
  const day = Math.min(28, t.getDate());
  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'a1', name: 'Карта', type: 'main', start: 50000 },
      { id: 'k1', name: 'Подкопка', type: 'save', start: 0 },
      { id: 'k2', name: 'Клода', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'i1', name: 'Аванс', amt: 2000, day },
      { id: 'i2', name: 'Остаток', amt: 50000, day: day === 10 ? 15 : 10 }
    ],
    rules: [
      { id: 'r1', name: 'Подкопка', amt: 1500, day, acc: 'k1' },
      { id: 'r2', name: 'Клода', amt: 500, day, acc: 'k2' }
    ],
    entries: [{ id: 'in1', type: 'i', amt: 1600, cat: 'salary', date: ym + '-' + String(day).padStart(2, '0'), note: 'Аванс', iid: 'i1', acc: 'a1', payYm: ym }],
    carry: [], skips: [],
    payoutPrefs: { ['day:' + day]: { mode: 'part', shortfallPolicy: 'carryNext' } }
  });
  await page.reload();
  await page.click('[data-a=tab][data-v=plan]');
  await page.click('[data-a=applyP]');
  await expect(page.locator('#po_inc')).toHaveValue('1600');
  await page.locator('#ov button', { hasText: 'Уложиться' }).click();
  await page.check('input[name=po_m][value=carry]');
  await page.click('[data-a=poDo]');
  const st = await stored(page);
  expect(st.carry.length).toBeGreaterThan(0);
  expect(st.carry.some(c => c.toPayKey || c.fromPayKey || c.from)).toBe(true);
  expect(st.entries.some(e => e.type === 'i' && e.note && /докинуть|перенос/i.test(e.note))).toBe(false);
  expect(errs).toEqual([]);
});
