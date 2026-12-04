const { test, expect } = require('@playwright/test');
const { startIncome, continueIncome } = require('./helpers/income-editor');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('Income shift probe marker not found');
    await route.fulfill({ response, body: html.replace(marker, 'window.__shiftProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__shiftProbe());
}

test('monthly salary without shift: Dec 10 and Jan 10; with shift: Dec 10 and Dec 30, no Jan duplicate', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.rucal = {};
    S.entries = [];
    S.rules = [];
    S.recur = [];
    const base = {
      kind: 'other',
      freq: 'monthly',
      basis: 'payment',
      amount: 1200,
      net: true,
      tax: 0,
      start: '2026-11-01',
      dates: [10],
      interval: 1,
      unit: 'days',
      quantity: 1,
      share: 50,
      days: [1, 2, 3, 4, 5],
      hours: 8,
      method: 'days',
      secondId: ''
    };
    S.incomes = [{ id: 'sal', name: 'Зарплата', day: 10, amt: 1200, source: { ...base, shift: false } }];
    const off = {
      dec: incomeRows('2026-12').map(r => [r.scheduled, r.nominal, r.sourceYM, r.amt]),
      jan: incomeRows('2027-01').map(r => [r.scheduled, r.nominal, r.sourceYM, r.amt])
    };
    S.incomes[0].source.shift = true;
    const on = {
      dec: incomeRows('2026-12').map(r => [r.scheduled, r.nominal, r.sourceYM, r.amt]),
      jan: incomeRows('2027-01').map(r => [r.scheduled, r.nominal, r.sourceYM, r.amt])
    };
    // Mark Dec receipt of the shifted January payout — must not reappear in January.
    const shifted = on.dec.find(r => r[2] === '2027-01');
    S.entries.push({ id: 'got', iid: shifted ? incomeRows('2026-12').find(r => r.sourceYM === '2027-01').id : 'x', type: 'i', date: '2026-12-30', amt: 1200, payYm: '2027-01' });
    const afterPay = {
      decLeft: plannedItems('2026-12-01', 45).filter(e => e.kind === 'in' && e.id && String(e.id).indexOf('sal') === 0).map(e => [e.date, e.ym]),
      janRows: incomeRows('2027-01').filter(r => !doneFor('iid', r.id, '2027-01') && !incomeReceived(r, '2027-01').length).map(r => r.scheduled)
    };
    return { off, on, afterPay };
  });
  expect(x.off.dec).toEqual([['2026-12-10', '2026-12-10', '2026-12', 1200]]);
  expect(x.off.jan).toEqual([['2027-01-10', '2027-01-10', '2027-01', 1200]]);
  expect(x.on.dec).toEqual([
    ['2026-12-10', '2026-12-10', '2026-12', 1200],
    ['2026-12-30', '2027-01-10', '2027-01', 1200]
  ]);
  expect(x.on.jan).toEqual([]);
  expect(x.afterPay.janRows).toEqual([]);
  expect(x.afterPay.decLeft.some(r => r[1] === '2027-01')).toBe(false);
});

test('income wizard: visible shift settings and preview shows original date', async ({ page }) => {
  await probe(page, () => {
    T = '2026-12-01';
    S.rucal = {};
    S.entries = [];
    S.rules = [];
    S.recur = [];
    S.incomes = [];
    sh = { id: null, k: 'i', d: { name: '', day: '', amt: '' } };
    incomeSourceSheet();
  });
  await startIncome(page);
  await expect(page.locator('#is_kind')).toBeVisible();
  await expect(page.locator('#is_taxmode')).toBeVisible();
  await expect(page.locator('#is_taxbox')).toBeHidden();
  await page.fill('#is_name', 'Зарплата');
  await page.fill('#is_amount', '1200');
  await continueIncome(page);
  await page.selectOption('#is_freq', 'monthly');
  await page.fill('#is_first', '10');
  await page.locator('.income-date-options summary').click();
  await expect(page.locator('#is_shiftbox')).toBeVisible();
  await expect(page.locator('#is_shiftbox')).toContainText('Если день выплаты — выходной или праздник');
  await expect(page.locator('#is_shifthint')).toContainText('Деньги ожидаются в указанную дату');
  await page.locator('#income-part-extras summary').click();
  await expect(page.locator('#is_planMode')).toBeVisible();
  await expect(page.locator('#is_preview')).toContainText(/10 декабря/);
  await page.locator('[data-a=isShift][data-v="1"]').click();
  await expect(page.locator('#is_shift')).toBeChecked();
  await expect(page.locator('#is_shifthint')).toContainText(/по выбранному календарю/i);
  await expect(page.locator('#is_preview')).toContainText(/перенесено с/);
  await expect(page.locator('#is_preview')).toContainText(/30 декабря/);
  await expect(page.locator('#is_info')).toContainText(/две выплаты/);
  await page.locator('#fm button[type=submit]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).incomes[0].source.shift);
  expect(saved).toBe(true);
});

test('new source defaults shift off; existing source keeps shift on', async ({ page }) => {
  const x = await probe(page, () => {
    T = '2026-12-01';
    S.incomes = [{
      id: 'old',
      name: 'Старая',
      day: 10,
      amt: 1000,
      source: {
        kind: 'other', freq: 'monthly', basis: 'payment', amount: 1000, net: true, tax: 0,
        start: '2026-01-01', dates: [10], interval: 1, unit: 'days', quantity: 1, share: 50,
        days: [1, 2, 3, 4, 5], hours: 8, method: 'days', shift: true, secondId: ''
      }
    }];
    sh = { id: null, k: 'i', d: { name: '', day: '', amt: '' } };
    incomeSourceSheet();
    const fresh = !!document.getElementById('is_shift').checked;
    closeSheet();
    sh = { id: 'old', k: 'i', d: S.incomes[0] };
    incomeSourceSheet();
    const kept = !!document.getElementById('is_shift').checked;
    return { fresh, kept };
  });
  expect(x).toEqual({ fresh: false, kept: true });
});
