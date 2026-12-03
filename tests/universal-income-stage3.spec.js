const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('stage3 probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__s3 = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__s3());
}

test('S3-1: rateShare × fullRateSalary → gross/net; payroll пропорционален ставке', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-11-25'; S.rucal = {};
    const src = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [25, 10],
      days: [1, 2, 3, 4, 5], hours: 8, method: 'days', shift: true, share: 50,
      rateShare: 0.5, fullRateSalary: 132000, calendar: 'ru'
    };
    const gross = sourceGross(src);
    const net = sourceNet(src);
    const half = payrollExpected({
      id: 'h', amt: net,
      payroll: { gross: gross, tax: 13, mode: 'days', days: [1, 2, 3, 4, 5], hours: 8, part: 'first' }
    }, '2026-11');
    const full = payrollExpected({
      id: 'f', amt: 0,
      payroll: { gross: 132000, tax: 13, mode: 'days', days: [1, 2, 3, 4, 5], hours: 8, part: 'first' }
    }, '2026-11');
    S.incomes = [{ id: 'job', name: 'Job', day: 25, source: src }];
    S.entries = []; S.rules = []; S.recur = [];
    const row = incomeRows('2026-11').find(x => sourceRootId(x) === 'job' && x.slot === 0);
    return { gross, net, half, full, rowAmt: row && row.amt, rowGross: row && row.payrollGross };
  });
  expect(r.gross).toBe(66000); /* 132000 × 0.5 */
  expect(r.net).toBe(57420); /* 66000 × 0.87 */
  expect(r.full).toBe(51678); /* эталон payroll-calendar для полной ставки */
  expect(r.half).toBe(25839); /* ровно половина эталона */
  expect(r.rowGross).toBe(66000);
  expect(r.rowAmt).toBe(25839);
});

test('S3-2: advance pct/fixed делит две выплаты; occKey стабилен', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    const base = {
      kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month',
      amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10],
      days: [1, 2, 3, 4, 5], method: 'fixed', share: 50, shift: false, calendar: 'ru'
    };
    S.incomes = [{ id: 'job', name: 'Job', day: 25, source: Object.assign({}, base, { advance: { mode: 'pct', value: 40 } }) }];
    const pct = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job').map(x => ({ slot: x.slot, amt: x.amt, key: payKey(x) }));
    S.incomes[0].source.advance = { mode: 'fixed', value: 30000 };
    const fix = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job').map(x => ({ slot: x.slot, amt: x.amt, key: payKey(x) }));
    return { pct, fix, net: sourceNet(S.incomes[0].source) };
  });
  expect(r.net).toBe(100000);
  const p0 = r.pct.find(x => x.slot === 0), p1 = r.pct.find(x => x.slot === 1);
  expect(p0.amt).toBe(40000);
  expect(p1.amt).toBe(60000);
  expect(p0.key).toBeTruthy();
  const f0 = r.fix.find(x => x.slot === 0), f1 = r.fix.find(x => x.slot === 1);
  expect(f0.amt).toBe(30000);
  expect(f1.amt).toBe(70000);
  expect(f0.key).toBe(p0.key);
});

test('S3-3: bonuses — confirmed в бюджете, unconfirmed нет; без дубля occ', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-01'; S.rucal = {}; S.entries = []; S.rules = []; S.recur = [];
    S.incomes = [{
      id: 'job', name: 'Job', day: 10, amt: 50000,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 50000, net: true, tax: 0, start: '2026-01-01', dates: [10],
        shift: false, calendar: 'ru',
        bonuses: [
          { id: 'b1', name: 'Квартальная', kind: 'once', amountType: 'fixed', amount: 15000, confirmed: true, payDate: '2026-07-20' },
          { id: 'b2', name: 'Ожидаемая', kind: 'once', amountType: 'pctSalary', amount: 10, confirmed: false, payDate: '2026-07-25' }
        ]
      }
    }];
    const rows = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job');
    const bonus = rows.filter(x => x.bonusId);
    const budget = rows.reduce((a, x) => {
      const b = incomeBaseExpected(x, x.sourceYM || '2026-07');
      return a + (Number.isFinite(b) ? b : 0);
    }, 0);
    const again = incomeRows('2026-07').filter(x => sourceRootId(x) === 'job').map(x => payKey(x));
    return {
      bonusN: bonus.length,
      b1: bonus.find(x => x.bonusId === 'b1'),
      b2: bonus.find(x => x.bonusId === 'b2'),
      budget,
      keys: rows.map(x => payKey(x)).sort(),
      again: again.sort()
    };
  });
  expect(r.bonusN).toBe(2);
  expect(r.b1.amt).toBe(15000);
  expect(r.b2.amt).toBe(5000);
  expect(r.b2.provisional).toBe(true);
  expect(r.budget).toBe(65000);
  expect(r.keys).toEqual(r.again);
});

test('S3-4: calendar none не сдвигает дату; ru сдвигает', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-12-01'; S.rucal = {}; S.entries = [];
    const mk = (cal) => ({
      id: 'j' + cal, name: 'J', day: 5,
      source: {
        kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 10000, net: true, tax: 0, start: '2026-01-01', dates: [5],
        shift: true, calendar: cal
      }
    });
    S.incomes = [mk('none'), mk('ru')];
    const none = incomeRows('2026-12').find(x => sourceRootId(x) === 'jnone');
    const ru = incomeRows('2026-12').find(x => sourceRootId(x) === 'jru');
    return { none: none && none.scheduled, ru: ru && ru.scheduled, payRu: payDateIn('2026-12', 5) };
  });
  expect(r.none).toBe('2026-12-05');
  expect(r.payRu).toBe('2026-12-04');
  expect(r.ru).toBe('2026-12-04');
});

test('S3-5: совместительство/FX/carry — ключи и валюта сохраняются', async ({ page }) => {
  const r = await probe(page, () => {
    T = '2026-07-25'; S.rucal = {};
    S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 0 }];
    S.entries = []; S.carry = []; S.rules = []; S.recur = [];
    S.incomes = [{
      id: 'side', name: 'Подработка', day: 25,
      source: {
        kind: 'side', planMode: 'auto', freq: 'monthly', basis: 'payment',
        amount: 800, net: true, tax: 0, start: '2026-01-01', dates: [25],
        shift: false, calendar: 'none', rateShare: 1, cur: 'USD'
      }
    }];
    const row = incomeRows('2026-07').find(x => sourceRootId(x) === 'side');
    const nat = incomeNativeExpected(row, '2026-07');
    const key = payKey(row);
    S.carry = [{ id: 'c1', acc: 'a1', amt: 100, from: '2026-07-01', toPayKey: key, toDate: row.scheduled }];
    return { nat, key, alive: carryTargetAlive(S.carry[0]), cur: incomeCur(row) };
  });
  expect(r.nat).toBe(800);
  expect(r.cur).toBe('USD');
  expect(r.alive).toBe(true);
  expect(r.key).toBeTruthy();
});
