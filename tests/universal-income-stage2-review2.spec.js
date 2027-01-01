const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('review2 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__r2 = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__r2());
}

const patch = (page, o) => page.evaluate(o => {
  const d = JSON.parse(localStorage.getItem('podkopka-v1'));
  Object.assign(d, o);
  localStorage.setItem('podkopka-v1', JSON.stringify(d));
}, o);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1') || '{}'));

async function markIncome(page, id, amount) {
  await page.locator(`[data-a=toggle][data-k=i][data-id="${id}"]`).click();
  const dlg = page.locator('.dlg');
  await expect(dlg).toBeVisible({ timeout: 5000 });
  await dlg.locator('input').fill(String(amount));
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);
}

test('R2-1: poDo free check rejects before mutating entries/ruleZero', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 100 }, { id: 'p', name: 'Подушка', type: 'save', start: 0 }];
    S.rules = [{ id: 'r1', name: 'Подушка', amt: 1500, day: 25, acc: 'p' }];
    S.recur = []; S.entries = []; S.carry = []; S.skips = []; S.ruleZero = {};
    S.incomes = [{ id: 'i1', name: 'Аванс', amt: 500, day: 25 }];
    S.entries = [{ id: 'in1', type: 'i', amt: 500, cat: 'salary', date: T, iid: 'i1', payYm: '2026-07', acc: 'a1' }];
    const before = JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero, carry: S.carry });
    payoutSheet(25, '2026-07');
    document.getElementById('po_inc').value = '500';
    document.querySelector('.po_in[data-rule=r1]').value = '1500';
    const short = document.getElementById('po_short'); if (short) short.value = 'free';
    const btn = document.querySelector('[data-a=poDo]');
    btn.click();
    const after = JSON.stringify({ entries: S.entries, ruleZero: S.ruleZero, carry: S.carry });
    return { before, after, bal: balance(), sheetOpen: !!document.getElementById('po_inc') };
  });
  expect(r.after).toBe(r.before);
  expect(r.bal).toBe(600);
});

test('R2-2: futureCarryTargets allows same-day sibling occ', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.demo = false; S.simple = false; S.planFrom = '2026-01-01';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 50000 }];
    S.rules = []; S.recur = []; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 30000,
      source: {
        kind: 'tk', planMode: 'manual', freq: 'monthly', basis: 'payment', amount: 30000, net: true, tax: 0,
        start: '2026-01-01', dates: [25], shift: false,
        overrides: {
          'job@2026-07#a': { amt: 22000, date: '2026-07-25', note: 'a' },
          'job@2026-07#b': { amt: 30000, date: '2026-07-25', note: 'b' }
        }
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const a = rows[0], b = rows[1];
    const keys = futureCarryTargets(T, { excludeOcc: payKey(a) }).map(t => t.key);
    S.entries.push({ id: 'ib', type: 'i', amt: 30000, cat: 'salary', date: T, iid: b.id, payYm: '2026-07', acc: 'a1' });
    const keysAfter = futureCarryTargets(T, { excludeOcc: payKey(a) }).map(t => t.key);
    return { a: payKey(a), b: payKey(b), keys, keysAfter };
  });
  expect(r.keys).toContain(r.b);
  expect(r.keys).not.toContain(r.a);
  expect(r.keysAfter).not.toContain(r.b);
});

test('R2-3: payoutPrefScope persists and patch does not flatten inheritance', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.demo = false; S.simple = false; S.planFrom = '2026-01-01'; S.ui = {};
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 20000 }, { id: 'p', name: 'П', type: 'save', start: 0 }];
    S.rules = [{ id: 'r1', name: 'П', amt: 1000, day: 25, acc: 'p' }];
    S.incomes = [{ id: 'job', name: 'Job', day: 25, amt: 50000 }];
    S.recur = []; S.entries = []; S.payoutPrefs = {};
    setPayoutPref(dayPrefKey(25), { mode: 'part', shortfallPolicy: 'proportional', surplusPolicy: 'life' });
    const occ = payKey(incomeRows('2026-07').find(x => sourceRootId(x) === 'job'));
    setPayoutPref(occPrefKey(occ), { shortfallPolicy: 'ask' });
    const storedOcc = getPayoutPrefAt(occPrefKey(occ));
    const resolved = resolvePayoutPref(25, 'job', occ);
    setPayoutPrefScope(25, occPrefKey(occ));
    potPayoutSettings(25,'less');
    const selected1 = document.getElementById('pas_sc25').value;
    setPayoutPref(occPrefKey(occ), { carryTo: { kind: 'nextLife' } });
    const storedOcc2 = getPayoutPrefAt(occPrefKey(occ));
    const resolved2 = resolvePayoutPref(25, 'job', occ);
    return {
      storedOcc, resolvedAsk: resolved.shortfallPolicy, resolvedMode: resolved.mode,
      scope: getPayoutPrefScope(25), selected1,
      storedOcc2, resolved2Ask: resolved2.shortfallPolicy, resolved2Carry: resolved2.carryTo
    };
  });
  expect(r.storedOcc).toEqual({ shortfallPolicy: 'ask' });
  expect(r.resolvedAsk).toBe('ask');
  expect(r.resolvedMode).toBe('part');
  expect(r.scope).toBe(r.selected1);
  expect(r.storedOcc2.shortfallPolicy).toBe('ask');
  expect(r.storedOcc2.carryTo).toEqual({ kind: 'nextLife' });
  expect(r.resolved2Ask).toBe('ask');
});

test('R2-4: partial carry rebinds or unbinds remainder', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 50000 }, { id: 'p', name: 'П', type: 'save', start: 0 }];
    S.carry = [{ id: 'c1', acc: 'p', amt: 3990, from: '2026-07-01', toPayKey: 'old@k', toDate: '2026-07-10' }];
    const rebound = applyCarryPayment('c1', 1000, { key: 'new@k', date: '2026-08-10' });
    S.carry = [{ id: 'c2', acc: 'p', amt: 2000, from: '2026-07-01', toPayKey: 'old@k', toDate: '2026-07-10' }];
    const unbound = applyCarryPayment('c2', 500, null);
    return { rebound, unbound };
  });
  expect(r.rebound.amt).toBe(2990);
  expect(r.rebound.toPayKey).toBe('new@k');
  expect(r.rebound.toDate).toBe('2026-08-10');
  expect(r.unbound.amt).toBe(1500);
  expect(r.unbound.toPayKey).toBeFalsy();
});

test('R2-5: restoreCarriesForIncome ignores other payout transfers', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25';
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 50000 }, { id: 'p', name: 'П', type: 'save', start: 0 }];
    S.carry = []; S.entries = [
      { id: 'ta', type: 't', amt: 1000, date: T, payYm: '2026-07', from: 'a1', to: 'p', payKey: 'occA', carryRestore: { id: 'ca', acc: 'p', amt: 1000, from: T, fromPayKey: 'occA', toPayKey: 'occB' } },
      { id: 'tb', type: 't', amt: 2000, date: T, payYm: '2026-07', from: 'a1', to: 'p', payKey: 'occB', carryRestore: { id: 'cb', acc: 'p', amt: 2000, from: T, fromPayKey: 'occA', toPayKey: 'occB' } }
    ];
    const itemA = { id: 'a', occKey: 'occA' };
    const itemB = { id: 'b', occKey: 'occB' };
    const restA = restoreCarriesForIncome(itemA, '2026-07');
    const leftAfterA = S.entries.filter(e => e.type === 't').map(e => e.id);
    const restB = restoreCarriesForIncome(itemB, '2026-07');
    return {
      restA: restA.map(c => c.id), leftAfterA,
      restB: restB.map(c => c.id),
      leftFinal: S.entries.filter(e => e.type === 't').map(e => e.id),
      carry: (S.carry || []).map(c => c.id).sort()
    };
  });
  expect(r.restA).toEqual(['ca']);
  expect(r.leftAfterA).toEqual(['tb']);
  expect(r.restB).toEqual(['cb']);
  expect(r.leftFinal).toEqual([]);
  expect(r.carry).toEqual(['ca', 'cb']);
});

test('R2-6 real UI E2E: Пришло → Разложить → carry → second → cancel → reload', async ({ page }) => {
  // Same ordinary payout day in both the browser and the fixture.
  const t = new Date(2026, 11, 15, 12);
  await page.clock.setFixedTime(t);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');

  const ym = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
  const day = Math.min(28, t.getDate());
  const ids = {
    a: 'i1', b: 'i2',
    ka: `i1@${ym}#${day}`,
    kb: `i2@${ym}#${day}`
  };

  await patch(page, {
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1, setup: 1, onb: 1,
    accounts: [
      { id: 'a1', name: 'Карта', type: 'main', start: 80000 },
      { id: 'p', name: 'Подушка', type: 'save', start: 0 },
      { id: 'v', name: 'Отпуск', type: 'save', start: 0 }
    ],
    incomes: [
      { id: 'i1', name: 'Job A', amt: 22000, day },
      { id: 'i2', name: 'Job B', amt: 30000, day }
    ],
    rules: [
      { id: 'r1', name: 'Подушка', amt: 15000, day, acc: 'p' },
      { id: 'r2', name: 'Отпуск', amt: 8000, day, acc: 'v' }
    ],
    entries: [], carry: [], skips: [],
    payoutPrefs: { ['day:' + day]: { mode: 'part', shortfallPolicy: 'carryNext' } }
  });
  await page.reload();

  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await expect(page.locator(`[data-a=toggle][data-k=i][data-id="${ids.a}"]`)).toBeVisible();
  await expect(page.locator(`[data-a=toggle][data-k=i][data-id="${ids.b}"]`)).toBeVisible();
  await markIncome(page, ids.a, 22000);

  const afterFirst = await stored(page);
  expect(afterFirst.entries.filter(e => e.type === 'i').map(e => e.iid)).toEqual([ids.a]);
  expect(afterFirst.entries.filter(e => e.type === 'i')[0].amt).toBe(22000);

  await page.getByRole('button',{name:'Назад к плану'}).click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  const pending=page.locator('.pot-configured-pending:not([open]) summary');
  if(await pending.count())await pending.click();
  await page.click('[data-a=applyP]');
  await expect(page.locator('#po_inc')).toBeVisible();
  await page.fill('#po_inc', '22000');
  await page.locator('#po_short').selectOption('carryNext');
  const carryTo = page.locator('#po_carry_to');
  await expect(carryTo).toBeVisible();
  const opts = await carryTo.locator('option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent })));
  expect(opts.some(o => o.v === ids.kb || /Job B/.test(o.t || ''))).toBe(true);
  expect(opts.some(o => o.v === ids.ka)).toBe(false);
  const sib = opts.find(o => o.v === ids.kb) || opts.find(o => /Job B/.test(o.t || ''));
  await carryTo.selectOption(sib.v);
  await page.click('[data-a=poDo]');
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });

  const mid = await stored(page);
  const carrySum = (mid.carry || []).reduce((a, c) => a + c.amt, 0);
  const paidSum = (mid.entries || []).filter(e => e.type === 't' && e.rule).reduce((a, e) => a + e.amt, 0);
  expect(carrySum).toBe(1000); /* 15000+8000 план − 22000 fit */
  expect(paidSum + carrySum).toBe(23000);
  expect(mid.carry.every(c => c.toPayKey === sib.v)).toBe(true);
  expect(mid.entries.filter(e => e.type === 'i').map(e => e.iid)).toEqual([ids.a]);

  await page.getByRole('button',{name:'Назад к плану'}).click();
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await markIncome(page, ids.b, 30000);
  expect((await stored(page)).entries.filter(e => e.type === 'i').map(e => e.iid).sort()).toEqual([ids.a, ids.b].sort());

  const balBeforeReload = await page.locator('.hero-balance-label').count();
  const midBal = mid; // paid already in storage
  const balSnap = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
    const inc = (d.entries || []).filter(e => e.type === 'i').reduce((a, e) => a + e.amt, 0);
    const out = (d.entries || []).filter(e => e.type === 't').reduce((a, e) => a + e.amt, 0);
    const start = (d.accounts || []).filter(a => a.type === 'main').reduce((a, x) => a + (+x.start || 0), 0);
    return start + inc - out;
  });
  await page.reload();
  const balSnap2 = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
    const inc = (d.entries || []).filter(e => e.type === 'i').reduce((a, e) => a + e.amt, 0);
    const out = (d.entries || []).filter(e => e.type === 't').reduce((a, e) => a + e.amt, 0);
    const start = (d.accounts || []).filter(a => a.type === 'main').reduce((a, x) => a + (+x.start || 0), 0);
    return start + inc - out;
  });
  expect(balSnap2).toBe(balSnap);
  expect(balSnap2).toBe(80000 + 22000 + 30000 - paidSum);
  expect(balBeforeReload).toBeGreaterThanOrEqual(0);

  const st2 = await stored(page);
  expect(st2.entries.filter(e => e.type === 'i').map(e => e.iid).sort()).toEqual([ids.a, ids.b].sort());
  /* нет дублей дохода */
  expect(st2.entries.filter(e => e.type === 'i').length).toBe(2);

  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  /* отмеченные доходы в свёрнутом «Отмечено» */
  const marked = page.locator('[data-a=fold][data-v=markedMonth]');
  if (await marked.count()) await marked.click();
  await page.locator(`[data-a=toggle][data-k=i][data-id="${ids.a}"]`).click();
  await page.waitForTimeout(250);

  const st3 = await stored(page);
  expect(st3.entries.filter(e => e.type === 'i' && e.iid === ids.b).length).toBe(1);
  expect(st3.entries.filter(e => e.type === 'i' && e.iid === ids.a).length).toBe(0);
  expect(errs).toEqual([]);
});
