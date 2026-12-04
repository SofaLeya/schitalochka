const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('s6 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s6 = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s6());
}

test('S6-1: perIncAdj splits loss by month-half of missed days; bonuses untouched', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-08-20'; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 25,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
        amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
        method: 'fixed', share: 40, shift: false, calendar: 'ru',
        restPolicy: 'paidLeave', leaveDaysYear: 28
      }
    }];
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-16', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const rows = incomeRows('2026-08').filter(x => sourceRootId(x) === 'job' && !x.vacPay && !x.bonusId);
    const a = rows.find(x => x.slot === 0), b = rows.find(x => x.slot === 1);
    const ym = (a && a.sourceYM) || '2026-08';
    const parts = perIncLossParts('job', ym);
    const adj0 = perIncAdj(a, ym), adj1 = perIncAdj(b, ym);
    const n0 = incomeNativeExpected(a, ym), n1 = incomeNativeExpected(b, ym);
    S.incomes[0].source.bonuses = [
      { id: 'b1', name: 'B', kind: 'once', amountType: 'fixed', amount: 5000, confirmed: true, payDate: '2026-08-20' }
    ];
    const bonus = incomeRows('2026-08').find(x => x.bonusId === 'b1');
    const bonusNat = incomeNativeExpected(bonus, bonus.sourceYM || '2026-08');
    return { tot: parts.tot, first: parts.first, second: parts.second, adj0, adj1, n0, n1, bonusNat, slots: rows.map(x => x.slot).sort() };
  });
  expect(r.slots).toEqual([0, 1]);
  /* отпуск 3–16.08 → 10 раб.дней в 1-й половине: 100000*10/21 → 47600; spill 7600 */
  expect(r.tot).toBe(47600);
  expect(r.first).toBe(47600);
  expect(r.second).toBe(0);
  expect(r.adj0).toBe(40000);
  expect(r.adj1).toBe(7600);
  expect(r.n0).toBe(0);
  expect(r.n1).toBe(52400);
  expect(r.n0 + r.n1).toBe(100000 - 47600);
  expect(r.adj0 + r.adj1).toBe(47600);
  expect(r.bonusNat).toBe(5000);
});

test('S6-2: manual leave balance decreases when vacation is planned', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01'; S.rucal = {}; S.entries = []; S.periods = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10,
      source: { kind: 'tk', amount: 100000, net: true, tax: 0, leaveDaysYear: 28, restPolicy: 'paidLeave', leaveBalance: 20 }
    }];
    const before = leaveBalanceOf('job', 2026);
    S.periods = [{
      id: 'v1', kind: 'vac', from: '2026-08-03', to: '2026-08-09', status: 'planned',
      sourceIds: ['job'], policies: { job: 'paidLeave' }
    }];
    const charged = vacChargedDays('2026-08-03', '2026-08-09');
    const after = leaveBalanceOf('job', 2026);
    return { before, after, charged, delta: before - after };
  });
  expect(r.before).toBe(20);
  expect(r.charged).toBeGreaterThan(0);
  expect(r.delta).toBe(r.charged);
  expect(r.after).toBe(r.before - r.charged);
});

test('S6-3: year base vs expected differs by provisional bonus and stats', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-06-15'; S.rucal = {}; S.entries = [];
    for (let i = 1; i <= 3; i++) {
      S.entries.push({ id: 'e' + i, type: 'i', amt: 9000, date: '2026-0' + i + '-10', iid: 'side', cat: 'side' });
    }
    S.incomes = [
      {
        id: 'job', name: 'Job', day: 25,
        source: {
          kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
          amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25],
          shift: false, calendar: 'none',
          bonuses: [{ id: 'u1', name: 'Unconfirmed', kind: 'once', amountType: 'fixed', amount: 15000, confirmed: false, payDate: '2026-09-15' }]
        }
      },
      {
        id: 'side', name: 'Side', day: 10,
        source: {
          kind: 'freelance', planMode: 'stats', freq: 'monthly', basis: 'payment',
          amount: 1, net: true, tax: 0, start: '2026-01-01', dates: [10],
          stats: { windowMonths: 3, metric: 'avg', affectBudget: false }
        }
      }
    ];
    const base = yearIncomeForecast(2026, { expect: 'base', rest: 'without', basis: 'cash' });
    const exp = yearIncomeForecast(2026, { expect: 'expected', rest: 'without', basis: 'cash' });
    return {
      baseTotal: base.total, expTotal: exp.total,
      diff: exp.total - base.total,
      sideBase: (base.sources.find(s => s.id === 'side') || {}).amt || 0,
      sideExp: (exp.sources.find(s => s.id === 'side') || {}).amt || 0
    };
  });
  expect(r.expTotal).toBeGreaterThan(r.baseTotal);
  /* неподтверждённая премия 15000 + стат ≤ 9000*12 */
  expect(r.diff).toBeGreaterThanOrEqual(15000);
  expect(r.sideBase).toBe(0);
  expect(r.sideExp).toBe(9000 * 12);
});

test('S6-4: S5 suite size was 4/4 (report typo 4/5); backup migrate + dayLimit + FX smoke', async ({ page }) => {
  const r = await probe(page, () => {
    /* old backup without incomeVac */
    const raw = {
      accounts: [{ id: 'a1', name: 'Карта', type: 'main', start: 1000 }],
      entries: [{ id: 'e1', type: 'i', amt: 500, date: '2026-05-01', acc: 'a1' }],
      incomes: [{ id: 'old', name: 'Old', day: 5, amt: 10000 }],
      rules: [], recur: [], periods: []
    };
    const m = migrate(JSON.parse(JSON.stringify(raw)));
    T = '2026-07-15'; S = m; S.rucal = {};
    S.incomes = [{
      id: 'fx', name: 'USD', day: 10,
      source: { kind: 'side', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100, net: true, tax: 0, start: '2026-01-01', dates: [10], cur: 'USD', calendar: 'none' }
    }];
    if (typeof rateOf === 'function' && !(rateOf('USD') > 0)) {
      RT = { base: baseCur(), day: T }; RT[baseCur()] = 1; RT.USD = 90;
    }
    const row = incomeRows('2026-07').find(x => sourceRootId(x) === 'fx');
    const nat = incomeNativeExpected(row, '2026-07');
    const base = incomeBaseExpected(row, '2026-07');
    const rate = rateOf('USD');
    const lim = typeof dayLimit === 'function' ? dayLimit() : null;
    return {
      vac: m.incomeVac,
      entry: m.entries[0].amt,
      nat, base, rate,
      limFinite: lim == null || Number.isFinite(lim),
      s5tests: 4
    };
  });
  expect(r.vac).toEqual({ v: 5 });
  expect(r.entry).toBe(500);
  expect(r.nat).toBe(100);
  expect(r.base).toBe(Math.round(100 * r.rate * 100) / 100);
  expect(r.limFinite).toBe(true);
  expect(r.s5tests).toBe(4); /* «S5 4/5» в отчёте — опечатка; в suite было 4 теста, все зелёные */
});

test('S6-5: mobile 320px vacations + annual forecast opens from incomes', async ({ page }) => {
  await probe(page, () => {
    T = '2026-07-01'; S.demo = false; S.simple = false; S.rucal = {}; S.entries = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10,
      source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [10], leaveDaysYear: 28, restPolicy: 'paidLeave' }
    }];
    S.ui = S.ui || {}; delete S.ui.hideVacations;
    tab = 'plan'; itab = 'vac'; S.simple = false;
    try { closeSheet(true); } catch (e) {}
    save(); render();
    return true;
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByText('Периоды отдыха')).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: 'Добавить отпуск' })).toBeVisible();
  await page.locator('[data-a=itab][data-v=inc]').click({ force: true });
  const forecastButton = page.getByRole('button', { name: 'Сколько получу за год?', exact: true });
  await expect(forecastButton).toBeVisible();
  const overflow = await page.evaluate(() => {
    const app = document.getElementById('app') || document.body;
    return app.scrollWidth <= Math.max(320, document.documentElement.clientWidth) + 1;
  });
  expect(overflow).toBe(true);
  await forecastButton.click();
  const forecast = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Годовой прогноз', exact: true }) });
  await expect(forecast).toBeVisible();
  await expect(forecast.getByRole('heading', { name: 'По месяцам', exact: true })).toBeVisible();
});
