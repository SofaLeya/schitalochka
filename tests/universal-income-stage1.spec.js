const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('Income stage1 probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s1Probe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s1Probe());
}

test('stage1: kinds, planModes, archive and manual overrides', async ({ page }) => {
  const result = await probe(page, () => {
    T = '2026-07-15'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = []; S.simple = false;
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 100000 }, { id: 'cash1', name: 'Наличные', type: 'other', start: 0 }];
    const mk = (id, src) => ({ id, name: id, day: 25, amt: 1000, source: Object.assign({ kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0, start: '2026-07-01', dates: [25], shift: false }, src) });
    S.incomes = [
      mk('auto', { planMode: 'auto', kind: 'tk' }),
      mk('ledger', { planMode: 'ledger', kind: 'freelance' }),
      mk('stats', { planMode: 'stats', kind: 'passive', stats: { windowMonths: 3, metric: 'avg', affectBudget: false } }),
      mk('arch', { planMode: 'auto', kind: 'side', archived: true }),
      mk('manual', { planMode: 'manual', kind: 'npd', freq: 'irregular', overrides: { 'manual~2026-07-20': { amt: 2500, date: '2026-07-20', pinned: true } } }),
      mk('cash', { planMode: 'auto', kind: 'side', freq: 'daily', amount: 500, acc: 'cash1', start: '2026-07-14' }),
      mk('week', { planMode: 'auto', kind: 'ip', freq: 'weekly', amount: 3000, start: '2026-07-01' }),
      mk('bi', { planMode: 'auto', kind: 'other', freq: 'biweekly', amount: 4000, start: '2026-07-01' })
    ];
    const rows = incomeRows('2026-07');
    const roots = rows.map(r => sourceRootId(r));
    const bal0 = balance();
    incomeRows('2026-07');
    incomeRows('2026-08');
    const bal1 = balance();
    const daily = rows.filter(r => sourceRootId(r) === 'cash');
    const migrated = migrate({ accounts: S.accounts, entries: [], incomes: [], rules: [] });
    return {
      hasAuto: roots.includes('auto'),
      hasLedger: roots.includes('ledger'),
      hasStats: roots.includes('stats'),
      hasArch: roots.includes('arch'),
      manual: rows.filter(r => sourceRootId(r) === 'manual').map(r => [r.id, r.amt, r.scheduled]),
      dailyCount: daily.length,
      dailyAcc: daily[0] && daily[0].acc,
      week: rows.filter(r => sourceRootId(r) === 'week').map(r => r.scheduled),
      bi: rows.filter(r => sourceRootId(r) === 'bi').map(r => r.scheduled),
      balSame: bal0 === bal1,
      incomeVac: migrated.incomeVac,
      kinds: ['tk', 'ip', 'npd', 'freelance', 'side', 'passive', 'other'].map(incomeKindLabel),
      payKeyAuto: payKey(rows.find(r => sourceRootId(r) === 'auto'))
    };
  });
  expect(result.hasAuto).toBe(true);
  expect(result.hasLedger).toBe(false);
  expect(result.hasStats).toBe(false);
  expect(result.hasArch).toBe(false);
  expect(result.manual).toEqual([['manual~2026-07-20', 2500, '2026-07-20']]);
  expect(result.dailyCount).toBeGreaterThanOrEqual(2);
  expect(result.dailyCount).toBeLessThanOrEqual(31);
  expect(result.dailyAcc).toBe('cash1');
  expect(result.week).toEqual(['2026-07-01', '2026-07-08', '2026-07-15', '2026-07-22', '2026-07-29']);
  expect(result.bi).toEqual(['2026-07-01', '2026-07-15', '2026-07-29']);
  expect(result.balSame).toBe(true);
  expect(result.incomeVac).toEqual({ v: 5 });
  expect(result.kinds[0]).toContain('Трудовой');
  expect(result.payKeyAuto).toMatch(/^auto@2026-07#/);
});

test('stage1: multiple sources same day, overrides, received income preserved', async ({ page }) => {
  const result = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 50000 }];
    S.incomes = [
      { id: 'job', name: 'Job', day: 25, amt: 50000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false } },
      { id: 'gig', name: 'Gig', day: 25, amt: 3000, source: { kind: 'freelance', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 3000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false, overrides: { gig: { amt: 3500, note: 'fix' } } } }
    ];
    const before = incomeRows('2026-07').map(r => [r.id, r.amt]).sort();
    S.entries.push({ id: 'e1', iid: 'job', type: 'i', date: '2026-07-25', amt: 48000, payYm: '2026-07' });
    const job = incomeRows('2026-07').find(r => r.id === 'job');
    const got = incomeFor(job, '2026-07');
    const still = incomeRows('2026-07').find(r => r.id === 'gig');
    // second recalculation must not duplicate entries
    incomeRows('2026-07'); incomeRows('2026-07');
    const paid = S.entries.filter(x => x.type === 'i' && x.iid === 'job');
    return { before, got, gigAmt: still.amt, paid: paid.length, bal: balance() };
  });
  expect(result.before).toEqual([['gig', 3500], ['job', 50000]]);
  expect(result.got).toBe(48000);
  expect(result.gigAmt).toBe(3500);
  expect(result.paid).toBe(1);
  expect(result.bal).toBe(98000);
});

test('stage1: FX source, tax not double-applied, daily horizon, export round-trip fields', async ({ page }) => {
  const result = await probe(page, () => {
    T = '2026-07-10'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0, cur: 'RUB' }];
    S.cur = 'RUB';
    if (S.fx) S.fx.USD = 90;
    S.incomes = [{
      id: 'usd', name: 'USD job', day: 10, amt: 1000, cur: 'USD',
      source: { kind: 'other', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 1000, net: false, tax: 13, start: '2026-01-01', dates: [10], shift: false, cur: 'USD' }
    }, {
      id: 'd', name: 'Daily', day: 1, amt: 100,
      source: { kind: 'side', planMode: 'auto', freq: 'daily', basis: 'payment', amount: 100, net: true, tax: 0, start: '2026-07-01', shift: false }
    }];
    const row = incomeRows('2026-07').find(r => r.id === 'usd');
    const netNative = row.amt;
    const base = incomeBaseExpected(row, '2026-07');
    const horizon = sourceForecastDays();
    const dailyJul = incomeRows('2026-07').filter(r => sourceRootId(r) === 'd').length;
    const dailyAug = incomeRows('2026-08').filter(r => sourceRootId(r) === 'd').length;
    const snap = JSON.parse(JSON.stringify({ incomes: S.incomes, incomeVac: { v: 1 } }));
    const back = migrate(snap);
    return {
      netNative, base, horizon, dailyJul, dailyAug,
      planMode: back.incomes[0].source.planMode,
      tax: back.incomes[0].source.tax,
      noAutoSources: (migrate({ accounts: [{ id: 'a1', name: 'x', type: 'main', start: 0 }], entries: [], incomes: undefined, rules: [] }).incomes || []).length
    };
  });
  expect(result.netNative).toBe(870);
  expect(result.horizon).toBe(62);
  expect(result.dailyJul).toBe(31);
  expect(result.dailyAug).toBe(31);
  expect(result.planMode).toBe('auto');
  expect(result.tax).toBe(13);
  expect(result.noAutoSources).toBe(0);
});

test('stage1: dayLimit unchanged by ledger/stats; UI tabs render', async ({ page }) => {
  const core = await probe(page, () => {
    T = '2026-07-15'; S.demo = false; S.simple = false; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.accounts = [{ id: 'a1', name: 'Основная карта', type: 'main', start: 20000 }];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25, amt: 50000,
      source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [25], shift: false }
    }];
    save();
    const d0 = dayLimit();
    S.incomes.push({
      id: 'ghost', name: 'Ghost', day: 20, amt: 99999,
      source: { kind: 'passive', planMode: 'ledger', freq: 'monthly', basis: 'payment', amount: 99999, net: true, tax: 0, start: '2026-01-01', dates: [20], shift: false }
    });
    S.incomes.push({
      id: 'st', name: 'Stats', day: 5, amt: 88888,
      source: { kind: 'other', planMode: 'stats', freq: 'monthly', basis: 'payment', amount: 88888, net: true, tax: 0, start: '2026-01-01', dates: [5], shift: false, stats: { affectBudget: false } }
    });
    const d1 = dayLimit();
    try { closeSheet(true); } catch (e) {}
    tab = 'plan'; itab = 'inc'; S.simple = false; render();
    return { d0, d1, rows: incomeRows('2026-07').map(r => r.id) };
  });
  expect(core.rows).toEqual(['job']);
  expect(core.d1).toEqual(core.d0);
  await expect(page.locator('#ov')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Доходы', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Источники' })).toBeVisible();

  await page.getByRole('button', { name: 'Назад к плану' }).click();
  await page.locator('details.plan-more summary').click();
  await page.locator('[data-a=itab][data-v=vac]').click();
  await expect(page.getByText('Периоды отдыха')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Добавить отпуск' })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Назад к плану' }).click();
  await page.locator('[data-a=itab][data-v=inc]').click();
  const clipped = await page.evaluate(() => {
    const app = document.getElementById('app');
    return app.scrollWidth <= window.innerWidth + 1;
  });
  expect(clipped).toBe(true);
});

test('stage1: old backup without incomeVac still opens; occurrence ids stable', async ({ page }) => {
  const result = await probe(page, () => {
    const old = {
      accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 10 }],
      entries: [{ id: 'e', type: 'i', iid: 'salary', date: '2026-06-25', amt: 1000 }],
      incomes: [{ id: 'salary', name: 'Зарплата', day: 25, amt: 1000, source: { kind: 'tk', freq: 'twice', basis: 'month', amount: 2000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], share: 50, method: 'fixed', shift: false, secondId: 'sal2' } },
        { id: 'sal2', name: 'old', day: 10, amt: 1000, sourceParent: 'salary' }],
      rules: [],
      recur: []
    };
    const m = migrate(JSON.parse(JSON.stringify(old)));
    S = m; T = '2026-07-01'; S.rucal = {};
    const jul = incomeRows('2026-07').map(r => r.id).sort();
    const aug = incomeRows('2026-08').map(r => r.id).sort();
    return { vac: m.incomeVac, jul, aug, entry: m.entries[0].amt };
  });
  expect(result.vac).toEqual({ v: 5 });
  expect(result.entry).toBe(1000);
  expect(result.jul.length).toBeGreaterThanOrEqual(1);
  expect(result.jul.every(id => id === 'salary' || id === 'sal2' || id.indexOf('salary') === 0 || id.indexOf('sal2') === 0)).toBe(true);
});
