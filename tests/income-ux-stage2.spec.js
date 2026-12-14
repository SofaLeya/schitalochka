const { test, expect } = require('@playwright/test');
const { waitSheetReady } = require('./helpers/ui-audit');
const { startIncome, continueIncome, openIncomeSection } = require('./helpers/income-editor');

test.use({ locale: 'ru-RU' });

async function seed(page, extra = {}) {
  await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('Income UX fixture marker missing');
    const script = 'window.__stage2Seed = ' + seedState.toString() + ';\n';
    await route.fulfill({ response, body: html.replace(marker, script + marker) });
  });
  await page.goto('/index.html');
  await page.evaluate(extra => window.__stage2Seed(extra), extra);
  await page.locator('#tabs [data-v=plan]').click();
  await page.locator('[data-a=itab][data-v=inc]').click();
}

function seedState(extra) {
  T = '2026-11-20';
  S = migrate({
    cur: 'RUB', onb: 1, setup: 1, seenVer: APP_VER, demo: false, simple: false,
    accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 0 },
      { id: 'save', name: 'Подушка', type: 'save', start: 0 }],
    planFrom: '2026-11-01', rules: [], recur: [], periods: [], entries: [], incomes: [],
    ...extra,
  });
  S.ui = { hideVacations: false };
  S.rucal = {};
  S.nopet = true;
  S.g2L = 1;
  closeSheet(true);
  tab = 'home';
  itab = 'near';
  incomeViewMonth = null;
  save();
  render();
  window.__stage2Read = () => {
    const strip = v => JSON.parse(JSON.stringify(v, (k, val) => k === 'upd' ? undefined : val));
    return {
      incomes: strip(S.incomes), entries: strip(S.entries), periods: strip(S.periods),
      leaveLog: strip(S.leaveLog), rules: strip(S.rules), payoutPrefs: strip(S.payoutPrefs),
      carry: strip(S.carry), accounts: strip(S.accounts),
    };
  };
  window.__stage2Rows = months => months.map(month => incomeRows(month).map(row => ({
    id: row.id, key: row.occKey, date: row.scheduled, amount: row.amt, earning: row.earningYM,
  })));
}

function stored() {
  const source = {
    kind: 'tk', basis: 'month', planMode: 'auto', freq: 'twice', amount: 80000, net: false, tax: 13,
    cur: 'EUR', days: [1, 3, 5], hours: 5, method: 'hours', share: 45, rateShare: 0.6,
    start: '2026-01-01', dates: [25, 10], secondId: 'balance', shift: true, calendar: 'ru',
    acc: 'a1', leaveDaysYear: 31, leaveBalance: 17, leaveBalanceAdj: 2, restPolicy: 'paidLeave',
    bonuses: [{ id: 'bonus-key', name: 'Премия', kind: 'once', payDate: '2027-01-21',
      amount: 1000, amountType: 'fixed', confirmed: true, metadata: { kept: true } }],
    stats: { windowMonths: 5, metric: 'median', affectBudget: true, metadata: { kept: true } },
    advance: { mode: 'pct', value: 30, metadata: 'keep' },
    overrides: { 'mayak@2027-01#custom': { date: '2027-01-30', sourceYM: '2027-01', nominal: '2027-01-29',
      amt: 410, note: 'Особая выплата', pinned: true, metadata: 'keep' } },
    imported: { external: [1, 2, 3] },
  };
  return {
    incomes: [{ id: 'mayak', name: 'Маяк', amt: 69600, day: 25, cur: 'EUR', source, legacy: 'keep' },
      { id: 'balance', sourceParent: 'mayak', name: 'Остаток', amt: 100, day: 10 }],
    entries: [{ id: 'received', iid: 'balance', payYm: '2026-11', amt: 1000, oa: 10, oc: 'EUR',
      date: '2026-11-10', type: 'i', acc: 'a1', cat: 'salary' }],
    periods: [{ id: 'vac', kind: 'vac', status: 'planned', from: '2026-12-01', to: '2026-12-02', sourceIds: ['mayak'] }],
    rules: [{ id: 'reserve', name: 'Подушка', amt: 1400, acc: 'save', day: 25 }],
    payoutPrefs: {
      'day:25': { mode: 'all', allRest: 'save' },
      'src:mayak': { surplusPolicy: 'rules', shortfallPolicy: 'carryNext', carryTo: { kind: 'occurrence', id: 'mayak@2027-01#0' } },
      'occ:mayak@2027-01#0': { shortfallPolicy: 'ask' },
    },
  };
}

const addIncome = page => page.getByRole('button', { name: 'Добавить доход', exact: true }).click();
const closeEditor = page => page.getByRole('button', { name: 'Закрыть форму дохода' });
const state = page => page.evaluate(() => window.__stage2Read());

async function chooseWorkStart(page, date) {
  await page.locator('#is_workStartPick').click();
  const calendar = page.locator('#pk');
  const month = Number(date.slice(5, 7)) - 1;
  await calendar.locator('[data-k=t]').click();
  await calendar.locator('[data-m="' + month + '"]').click();
  await calendar.locator('[data-d="' + date + '"]').click();
}

test('wizard keeps draft and estimates the first partial month for an employee', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 320, height: 680 });
  await addIncome(page);
  await startIncome(page, 'tk');
  await page.fill('#is_name', 'Сотрудник');
  await page.fill('#is_amount', '21000');
  await page.selectOption('#is_ratePreset', '0.5');
  await expect(page.locator('#is_rateShare')).toHaveValue('0.5');
  await expect(page.locator('#is_rateShare')).toBeHidden();
  await page.selectOption('#is_ratePreset', 'custom');
  await page.fill('#is_rateShare', '0,6');
  await page.selectOption('#is_ratePreset', '0.5');
  await continueIncome(page);
  await chooseWorkStart(page, '2026-11-20');
  await page.selectOption('#is_freq', 'twice');
  await page.fill('#is_first', '25');
  await page.fill('#is_second', '10');
  await expect(page.locator('#is_payperiod')).toContainText('в следующем месяце');
  await expect(page.locator('#is_preview')).toContainText('10 декабря');
  await expect(page.locator('#is_preview')).toContainText('окончательный расчёт');
  await page.locator('[data-a=incomeBack]').click();
  await expect(page.locator('#is_amount')).toHaveValue('21000');
  await expect(page.locator('#is_ratePreset')).toHaveValue('0.5');
  await continueIncome(page);
  await expect(page.locator('#is_workStart')).toHaveValue('2026-11-20');
  await expect(page.locator('#is_workStartValue')).toHaveText('20.11.2026');
  await expect(page.locator('#is_second')).toHaveValue('10');
  await continueIncome(page);
  await expect(page.getByRole('button', { name: /Сотрудник/ })).toBeVisible();
  const data = await state(page);
  expect(data.incomes[0].source).toMatchObject({ workStart: '2026-11-20', payrollSchedule: 'dateOrder', rateShare: 0.5 });
  const [nov, dec] = await page.evaluate(() => window.__stage2Rows(['2026-11', '2026-12']));
  expect(nov).toEqual([]);
  expect(dec.find(payment => payment.date === '2026-12-10')).toMatchObject({ date: '2026-12-10', earning: '2026-11', amount: 7350 });
});

test('same-month remainder and a new-year remainder use the correct earning month and keep slot keys', async ({ page }) => {
  const fixture = stored();
  fixture.periods = [];
  fixture.incomes[0].source = {
    kind: 'tk', basis: 'month', freq: 'twice', planMode: 'auto', amount: 21000, net: true, tax: 0,
    days: [1, 2, 3, 4, 5], hours: 8, method: 'days', dates: [10, 25], start: '2026-11-20',
    workStart: '2026-11-20', payrollSchedule: 'dateOrder', calendar: 'none', secondId: 'balance', shift: false,
  };
  await seed(page, fixture);
  const [nov] = await page.evaluate(() => window.__stage2Rows(['2026-11']));
  expect(nov).toEqual([{ id: 'balance', key: 'mayak@2026-11#1', date: '2026-11-25', earning: '2026-11', amount: 7000 }]);
  await page.locator('[data-a=editPlan][data-id=mayak]').click();
  await openIncomeSection(page, 'dates');
  await page.fill('#is_first', '25');
  await page.fill('#is_second', '10');
  await chooseWorkStart(page, '2026-12-21');
  await continueIncome(page);
  const [jan] = await page.evaluate(() => window.__stage2Rows(['2027-01']));
  expect(jan.find(payment => payment.id === 'balance')).toMatchObject({ id: 'balance', key: 'mayak@2027-01#1', date: '2027-01-10', earning: '2026-12', amount: 8217 });
  expect((await state(page)).incomes[1].sourceParent).toBe('mayak');
});

test('unknown tax, amount and schedule never create expected payments', async ({ page }) => {
  await seed(page);
  await addIncome(page);
  await startIncome(page, 'own');
  await page.selectOption('#is_kind', 'ip');
  await page.fill('#is_name', 'ИП');
  await page.fill('#is_amount', '10000');
  await page.selectOption('#is_taxmode', 'gross');
  await expect(page.locator('#is_tax')).toHaveValue('');
  await expect(page.locator('#is_netPreview')).toContainText('Прогноза пока нет');
  await continueIncome(page);
  await page.selectOption('#is_freq', 'monthly');
  await page.fill('#is_first', '25');
  await continueIncome(page);

  await addIncome(page);
  await startIncome(page, 'own');
  await page.selectOption('#is_kind', 'freelance');
  await page.fill('#is_name', 'Фриланс');
  await continueIncome(page);
  await page.selectOption('#is_freq', 'monthly');
  await page.fill('#is_first', '25');
  await continueIncome(page);

  await addIncome(page);
  await startIncome(page, 'side');
  await page.fill('#is_name', 'Подработка');
  await page.fill('#is_amount', '3000');
  await continueIncome(page);
  await expect(page.locator('#is_freq')).toHaveValue('irregular');
  await continueIncome(page);

  await addIncome(page);
  await startIncome(page, 'tk');
  await page.fill('#is_name', 'Сотрудник без графика');
  await page.fill('#is_amount', '50000');
  await continueIncome(page);
  await chooseWorkStart(page, '2026-11-20');
  await page.selectOption('#is_freq', 'twice');
  await page.fill('#is_first', '25');
  await page.fill('#is_second', '10');
  await page.selectOption('#is_workPattern', 'unknown');
  await expect(page.locator('#is_preview')).toContainText('когда будет известен рабочий график');
  await continueIncome(page);

  const actual = await state(page);
  expect(actual.incomes[0].source).toMatchObject({ kind: 'ip', amount: 10000, net: false, tax: null });
  expect(actual.incomes[1].source.amount).toBe(0);
  expect(actual.incomes[2].source.freq).toBe('irregular');
  expect(actual.incomes[3].source.workDaysUnknown).toBe(true);
  expect(await page.evaluate(() => window.__stage2Rows(['2026-11', '2026-12']))).toEqual([[], []]);
});

test('saving leave, dated expectations and real payout preferences updates only the selected section', async ({ page }) => {
  await seed(page, stored());
  const before = await state(page);
  await page.locator('[data-a=editPlan][data-id=mayak]').click();
  await expect(page.locator('[data-a=incomeSection][data-v=dates]')).toContainText('Аванс 25-го');
  await expect(page.locator('[data-a=incomeSection][data-v=bonus]')).toContainText('Премия');
  await openIncomeSection(page, 'leave');
  await expect(page.locator('#is_leavebox')).toContainText('во вкладке «Отпуска»');
  await page.selectOption('#is_restPolicy', 'keep');
  await continueIncome(page);
  const leave = await state(page);
  expect(leave).toEqual({
    ...before, incomes: [{ ...before.incomes[0], source: { ...before.incomes[0].source, restPolicy: 'keep' } }, before.incomes[1]],
  });

  await openIncomeSection(page, 'dates');
  await page.locator('[data-a=ovEdit]').click();
  await page.fill('#is_ov_amt', '450');
  await page.locator('[data-a=ovSave]').click();
  await continueIncome(page);
  const dates = await state(page);
  const previous = leave.incomes[0];
  const key = 'mayak@2027-01#custom';
  expect(dates).toEqual({ ...leave, incomes: [{
    ...previous, source: { ...previous.source, overrides: { [key]: { ...previous.source.overrides[key], amt: 450 } } },
  }, leave.incomes[1]] });

  await openIncomeSection(page, 'savings');
  await expect(page.locator('#income-part-savings')).toContainText('Подушка');
  await page.selectOption('#is_svShortfall', 'proportional');
  await continueIncome(page);
  expect(await state(page)).toEqual({ ...dates, payoutPrefs: {
    ...dates.payoutPrefs, 'src:mayak': { ...dates.payoutPrefs['src:mayak'], shortfallPolicy: 'proportional' },
  } });
});

test('closing or leaving an unsaved section asks and discarding never mutates bonus data', async ({ page }) => {
  await seed(page, stored());
  const before = await state(page);
  await page.locator('[data-a=editPlan][data-id=mayak]').click();
  await openIncomeSection(page, 'bonus');
  await page.locator('[data-a=bonusDel]').click();
  await closeEditor(page).click();
  const confirm = page.locator('.dlg');
  await expect(confirm).toContainText('Изменения будут потеряны');
  await confirm.getByRole('button', { name: 'Продолжить ввод' }).click();
  await expect(page.locator('#income-part-bonus')).toBeVisible();
  await page.goBack();
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Не сохранять' }).click();
  await expect(page.locator('#ov')).toBeHidden();
  expect(await state(page)).toEqual(before);
  await expect(page.locator('[data-a=editPlan][data-id=mayak]')).toBeVisible();
});

test('mobile editor fits 320–430px', async ({ page }, testInfo) => {
  const example = stored();
  example.incomes[0].cur = example.incomes[0].source.cur = 'RUB';
  await seed(page, example);
  async function checkLayout(width, name) {
    await expect(page.locator('#ov .income-editor-sheet')).toBeVisible();
    await waitSheetReady(page);
    const layout = await page.evaluate(() => {
      const sheet = document.querySelector('.income-editor-sheet');
      const visibleButtons = [...sheet.querySelectorAll('button')].filter(el => el.getClientRects().length);
      return {
        outside: sheet.scrollWidth > sheet.clientWidth + 1,
        small: visibleButtons.filter(el => el.offsetHeight < 44 || el.offsetWidth < 44).map(el => el.id || el.dataset.a || el.textContent),
      };
    });
    expect(layout).toEqual({ outside: false, small: [] });
    if (process.env.INCOME_STAGE2_SCREENSHOTS && [320, 430].includes(width)) {
      await expect(page.locator('#toast')).toBeHidden();
      await page.screenshot({ path: testInfo.outputPath(name + '-' + width + '.png'), animations: 'disabled' });
    }
  }
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: width === 320 ? 680 : 870 });
    await addIncome(page);
    await checkLayout(width, '1-income-type');
    await startIncome(page, 'tk');
    await page.fill('#is_name', 'Новая работа');
    await page.fill('#is_amount', '70000');
    await page.selectOption('#is_ratePreset', '0.5');
    await checkLayout(width, '2-income-amount');
    await continueIncome(page);
    await chooseWorkStart(page, '2026-11-20');
    await page.selectOption('#is_freq', 'twice');
    await page.fill('#is_first', '25');
    await page.fill('#is_second', '10');
    await checkLayout(width, '3-income-schedule');
    await closeEditor(page).click();
    await page.getByRole('button', { name: 'Не сохранять', exact: true }).click();
    await page.locator('[data-a=editPlan][data-id=mayak]').click();
    await checkLayout(width, '4-source-overview');
    await openIncomeSection(page, 'savings');
    await checkLayout(width, '5-source-savings');
    await closeEditor(page).click();
  }
});

test('hourly payroll for a part-time monthly salary uses the applicable hours norm', async ({ page }) => {
  const example = stored();
  example.entries = [];
  example.periods = [];
  example.incomes[0].source = {
    kind: 'tk', basis: 'month', freq: 'twice', planMode: 'auto', amount: 22000, net: true, tax: 0,
    days: [1, 2, 3, 4, 5], hours: 4, rateShare: 0.5, method: 'hours', dates: [10, 25], start: '2026-09-20',
    workStart: '2026-09-20', payrollSchedule: 'dateOrder', calendar: 'none', secondId: 'balance', shift: false,
  };
  await seed(page, example);
  const [sep, oct] = await page.evaluate(() => window.__stage2Rows(['2026-09', '2026-10']));
  expect(sep.map(r => r.amount)).toEqual([8000]);
  expect(oct.reduce((total, row) => total + row.amount, 0)).toBe(22000);

  await page.locator('[data-a=editPlan][data-id=mayak]').click();
  await openIncomeSection(page, 'pay');
  await page.fill('#is_fullRate', '44000');
  await continueIncome(page);
  const [sepFullRate, octFullRate] = await page.evaluate(() => window.__stage2Rows(['2026-09', '2026-10']));
  expect(sepFullRate.map(r => r.amount)).toEqual([8000]);
  expect(octFullRate.reduce((total, row) => total + row.amount, 0)).toBe(22000);
});

test.describe('income editor on a 320px phone', () => {
  test.use({ locale: 'en-US', viewport: { width: 320, height: 568 } });

  test('shows a Russian start date and keeps the last fields above the action bar', async ({ page }, testInfo) => {
    await seed(page, stored());
    await addIncome(page);
    await startIncome(page, 'tk');
    await page.fill('#is_name', 'Сотрудник');
    await page.fill('#is_amount', '60000');
    await continueIncome(page);
    const date = page.locator('#is_workStartValue');
    await expect(date).toHaveText('ДД.ММ.ГГГГ');
    await chooseWorkStart(page, '2026-11-20');
    await expect(date).toHaveText('20.11.2026');
    await page.locator('#is_workStartPick').click();
    await page.locator('#pk [data-k=clear]').click();
    await expect(date).toHaveText('ДД.ММ.ГГГГ');
    await chooseWorkStart(page, '2026-11-20');
    await page.selectOption('#is_freq', 'twice');
    await page.fill('#is_first', '25');
    await page.fill('#is_second', '10');

    async function checkLastField(selector) {
      await waitSheetReady(page);
      const field = page.locator(selector);
      const bar = page.locator('.income-editor-actions');
      const originalBar = await bar.boundingBox();
      const bounds = await field.evaluate(el => {
        const body = el.closest('.income-editor-body');
        body.scrollTop = body.scrollHeight;
        const fieldRect = el.getBoundingClientRect();
        const bodyRect = body.getBoundingClientRect();
        const footerRect = body.nextElementSibling.getBoundingClientRect();
        const hit = document.elementFromPoint(fieldRect.x + fieldRect.width / 2, fieldRect.y + fieldRect.height / 2);
        return {
          scrolls: body.scrollTop > 0,
          fieldExposed: fieldRect.top >= bodyRect.top && fieldRect.bottom <= footerRect.top && el.contains(hit),
        };
      });
      expect(bounds).toEqual({ scrolls: true, fieldExposed: true });
      expect(await bar.boundingBox()).toEqual(originalBar);
      await field.click();
      await expect(page.locator('#pk')).toBeVisible();
      await page.keyboard.press('Escape');
    }

    await page.locator('#income-part-extras summary').click();
    await checkLastField('#is_acc');
    await page.locator('[data-a=incomeBack]').click();
    await continueIncome(page);
    await expect(date).toHaveText('20.11.2026');
    await continueIncome(page);
    const saved = await state(page);
    expect(saved.incomes.find(income => income.name === 'Сотрудник').source.workStart).toBe('2026-11-20');

    await page.locator('[data-a=editPlan][data-id=mayak]').click();
    await openIncomeSection(page, 'savings');
    await checkLastField('#is_svCarry');
    if (process.env.INCOME_STAGE2_SCREENSHOTS) {
      await expect(page.locator('#toast')).toBeHidden();
      await page.screenshot({ path: testInfo.outputPath('6-source-savings-scrolled-320.png'), animations: 'disabled' });
    }
    await page.selectOption('#is_svCarry', 'nextLife');
    await continueIncome(page);
    expect((await state(page)).payoutPrefs['src:mayak'].carryTo).toEqual({ kind: 'nextLife' });
  });
});
