const { test, expect } = require('@playwright/test');
const path = require('node:path');

const date = '2027-03-15';
const source = {
  kind: 'tk', planMode: 'auto', basis: 'month', freq: 'twice', amount: 100000,
  net: true, method: 'fixed', share: 40, dates: [25, 10], shift: false, calendar: 'ru',
  restPolicy: 'paidLeave', start: '2026-01-01', workStart: '2026-01-01',
};
const fixture = {
  v: 1, setup: 1, onb: 1, simple: false, unameAsked: 1, planAsked: 1, demo: false, cur: 'RUB',
  ui: { vacYear: 2027 }, periods: [], leaveLog: [], rucal: {}, recur: [], rules: [],
  entries: [{ id: 'existing', type: 'i', date: '2027-02-25', acc: 'main', iid: 'a', payYm: '2027-02', amt: 40000 }],
  accounts: [{ id: 'main', type: 'main', start: 10000 }],
  incomes: [
    { id: 'a', name: 'Маяк', source: { ...source, leaveYears: { 2027: 7, 2028: 39 } } },
    { id: 'b', name: 'Вектор', source: { ...source, method: 'hours', days: [1, 3], hours: 2,
      amount: 50000, fullRateSalary: 50000, leaveYears: { 2027: 0 } } },
    { id: 'gig', name: 'Фриланс', source: { ...source, kind: 'freelance', freq: 'monthly', dates: [18],
      amount: 40000, restPolicy: 'keep' } },
  ],
};

async function load(page, state = fixture) {
  await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname), r => r.abort());
  await page.route('**/index.html', async r => {
    const reply = await r.fetch(), html = await reply.text();
    const marker = '})();\n/* Новая версия на сайте:';
    await r.fulfill({ response: reply, body: html.replace(marker, () => `
window.planner = {
  open(){T='${date}'; dayTick=function(){}; closeSheet(true); NAV.sheet=false;
    S.seenVer=APP_VER; tab='plan';itab='vac';render();},
  inspect(){
    return {periods:S.periods, entries:S.entries, free:balance(),
      expected: ['2027-06','2027-07','2027-08'].flatMap(m=>incomeRows(m).map(r=>[payKey(r),r.scheduled,incomeBaseExpected(r,r.sourceYM)])),
      days: S.incomes.slice(0,2).map(s=>[leaveBalanceOf(s.id,2027),leaveBalanceOf(s.id,2028)])};
  },
  audit(fn){return Function('S','migrate','merge3','ydPack','leaveStatsOf','vacPaymentImpact','vacPaymentsImpact','incomeRows','incomeBaseExpected','sourceRootId','payKey','vacCapacity','vacPlanProblem','incomeFor','plannedItems','cashUntil','poIncome','vacEstimate','T',fn)(
    S,migrate,merge3,ydPack,leaveStatsOf,vacPaymentImpact,vacPaymentsImpact,incomeRows,incomeBaseExpected,sourceRootId,payKey,vacCapacity,vacPlanProblem,incomeFor,plannedItems,cashUntil,poIncome,vacEstimate,T);}
};
` + marker) });
  });
  await page.addInitScript(s => {
    if (!localStorage.getItem('podkopka-v1')) localStorage.setItem('podkopka-v1', JSON.stringify(s));
  }, state);
  await page.goto('/index.html');
  await page.evaluate(() => window.planner.open());
}
const inspect = page => page.evaluate(() => window.planner.inspect());

test('карточки отпусков и подбор других дат помещаются на 320–430 px', async ({ page }) => {
  const snapshot = structuredClone(fixture);
  snapshot.incomes[0].source.leaveYears = { 2027: 90, 2028: 39 };
  snapshot.periods = [
    ['zero', '2027-04-05', '2027-04-05'],
    ['short', '2027-05-10', '2027-05-16'],
    ['long', '2027-08-26', '2027-09-12'],
    ['negative', '2027-12-27', '2028-01-16'],
  ].map(([id, from, to]) => ({
    id, kind: 'vac', from, to, status: 'planned', sourceIds: ['a'], policies: { a: 'paidLeave' },
  }));
  await load(page, snapshot);

  const cards = page.locator('.vac-period');
  await expect(cards).toHaveCount(4);
  // Use exact display samples while retaining the real rendered cards and picker.
  await cards.locator('[data-diff]').evaluateAll((amounts, examples) => {
    amounts.forEach((amount, index) => {
      const [text, sign] = examples[index];
      amount.textContent = text;
      amount.dataset.diff = sign;
      amount.classList.toggle('in', sign === 'gain');
      amount.classList.toggle('out', sign === 'loss');
    });
  }, [['≈ 0 ₽', 'even'], ['≈ +1\u00a0300 ₽', 'gain'], ['≈ +10\u00a0400 ₽', 'gain'], ['≈ −18\u00a0700 ₽', 'loss']]);

  const capture = process.env.VACATION_LAYOUT_SCREENSHOTS;
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 900 });
    const issues = await cards.evaluateAll(rows => rows.flatMap(card => {
      const info = card.querySelector('.vac-period-main');
      const button = card.querySelector('[data-a=perDel]').getBoundingClientRect();
      const bounds = info.getBoundingClientRect();
      return [...info.querySelectorAll('.t, .vac-tag, .fine, [data-diff]')].flatMap(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        return button.width < 44 || text.left < bounds.left - 1 || text.right > bounds.right + 1
          || text.right > button.left - 2 ? [label.textContent] : [];
      });
    }));
    expect.soft(issues, `Границы текста и удаления при ${width} px`).toEqual([]);
    if (capture) await page.screenshot({
      path: path.join(capture, `periods-${width}.png`),
      fullPage: true,
      style: '#toast, .tabs, .vac-summary { display: none !important }',
    });
  }

  await cards.nth(1).locator('[data-a=vacMore]').click();
  await page.getByRole('button', { name: 'Подобрать другие даты' }).click();
  for (const month of await page.locator('#vac_pick_months button').all()) {
    const july = (await month.getAttribute('data-v')).endsWith('-07');
    if (((await month.getAttribute('aria-pressed')) === 'true') !== july) await month.click();
  }
  await page.getByRole('button', { name: 'Сравнить' }).click();
  const result = page.locator('.vac-result').first();
  await expect(result.getByRole('button', { name: 'Перенести' })).toBeVisible();
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('.vac-sheet').evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Подбор при ${width} px`).toBe(true);
    if (capture && width === 320) await page.screenshot({
      path: path.join(capture, 'comparison-320.png'),
      style: '#toast { display: none !important }',
    });
  }
});

test('планировщик: нулевой остаток, разный тип у двух работодателей, перенос и отмена', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await load(page);
  const initial = await inspect(page);
  await page.locator('[data-a=vacAdd]').click();
  await page.fill('#vac_f', '2027-06-14');
  await page.fill('#vac_t', '2027-06-20');
  await expect(page.locator('.vac-leave-row').filter({ hasText: 'Вектор' })).toContainText('не хватает 7 дн.');
  await expect(page.getByRole('button', { name: 'Запланировать', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Черновик', exact: true })).toBeEnabled();
  expect((await inspect(page)).periods).toHaveLength(0);
  await page.selectOption('[name=vac_pol][data-source=b]', 'prorate');
  await expect(page.getByRole('button', { name: 'Запланировать', exact: true })).toBeEnabled();
  await page.locator('[data-a=vacSaveDraft]').click();
  const draft = await inspect(page);
  expect(draft.expected).toEqual(initial.expected);
  expect(draft.days).toEqual([[7, 39], [0, 0]]);
  expect(draft.periods[0].policies).toEqual({ a: 'paidLeave', b: 'prorate', gig: 'keep' });
  await page.locator('[data-a=vacMore]').click();
  await expect(page.getByRole('heading', { name: 'Что и когда придёт' })).toBeVisible();
  await expect(page.locator('.vac-sheet details')).toHaveJSProperty('open', false);
  await page.locator('[data-a=vacConfirm]').click();
  const planned = await inspect(page);
  const id = planned.periods[0].id;
  expect(planned.days).toEqual([[0, 39], [0, 0]]);
  expect(planned.expected).not.toEqual(initial.expected);
  expect(planned.expected.filter(([key]) => key.includes('vacpay:')).map(([key]) => key)).toEqual([expect.stringContaining('a@')]);
  expect(planned.entries).toEqual(initial.entries);
  expect(planned.free).toBe(initial.free);

  await page.locator('[data-a=vacMore]').click();
  await page.getByRole('button', { name: 'Подобрать другие даты' }).click();
  for (const month of await page.locator('#vac_pick_months button').all()) {
    const july = (await month.getAttribute('data-v')).endsWith('-07');
    if (((await month.getAttribute('aria-pressed')) === 'true') !== july) await month.click();
  }
  await page.getByRole('button', { name: 'Сравнить' }).click();
  await expect(page.locator('.vac-result').first()).toBeVisible();
  await page.locator('.vac-result').first().getByRole('button', { name: 'Перенести' }).click();
  const moved = await inspect(page);
  expect(moved.periods).toHaveLength(1);
  expect(moved.periods[0]).toMatchObject({ id, from: expect.stringMatching(/^2027-07/), status: 'planned', policies: draft.periods[0].policies });
  expect(moved.expected.filter(([key]) => key.includes('vacpay:'))).toHaveLength(1);
  await page.reload();
  await page.evaluate(() => window.planner.open());
  expect((await inspect(page)).periods).toEqual(moved.periods);
  await page.locator('.vac-page [data-a=perDel]').click();
  const cancelled = await inspect(page);
  expect(cancelled.expected).toEqual(initial.expected);
  expect(cancelled.free).toBe(initial.free);
  expect(cancelled.days).toEqual(initial.days);
});

test('оценки отпусков и сводка учитывают общую выплату один раз, пересечение оставляет черновик', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const snapshot = structuredClone(fixture);
  snapshot.incomes[0].source.leaveYears[2027] = 39;
  const period = (id, from, to, status = 'planned') => ({
    id, kind: 'vac', from, to, status, sourceIds: ['a'], policies: { a: 'paidLeave' },
  });
  snapshot.periods = [
    period('first', '2027-06-07', '2027-06-08'),
    period('second', '2027-06-14', '2027-06-15'),
    period('draft', '2027-06-22', '2027-06-23', 'draft'),
    period('next-year', '2028-07-13', '2028-07-14'),
  ];
  await load(page, snapshot);

  const result = await page.evaluate(() => window.planner.audit(`
    const saved=S.periods;
    const periods=saved.filter(p=>p.status==='planned'&&p.from.startsWith('2027'));
    const total=vacPaymentsImpact(periods);
    const events=plannedItems('2027-06-01',61);
    S.periods=saved.filter(p=>!periods.includes(p));
    const ordinary=plannedItems('2027-06-01',61);
    S.periods=saved;
    const cash=rows=>cashUntil(rows,'2027-08-01',{},{}).inc;
    const signed=amount=>vacEstimate(Math.abs(amount)).replace('≈ ','≈ '+(amount>0?'+':amount<0?'−':''));
    return {total, cashDiff:cash(events)-cash(ordinary), estimates:periods.map(p=>signed(vacPaymentImpact(p).diff)),
      pay:vacEstimate(total.pay), diff:signed(total.diff)};
  `));
  expect(result.total.rows.filter(row => row.pay)).toHaveLength(2);
  expect(result.total.rows.filter(row => !row.pay)).toHaveLength(1);
  expect(result.total.diff).toBeCloseTo(result.cashDiff, 2);
  const assessments = page.locator('.vac-period-main [data-diff]');
  await expect(assessments).toHaveText(result.estimates);
  const summary = page.locator('.vac-summary');
  await expect(summary).toContainText('Ожидаемые отпускные');
  await expect(summary).toContainText(result.pay);
  await expect(summary.locator('[data-diff]')).toHaveText(result.diff);
  await expect(page.locator('[data-a=vacMore][data-id=draft] [data-diff]')).toHaveCount(0);
  expect(await page.locator('.vac-page').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

  await page.locator('[data-a=vacAdd]').click();
  await page.fill('#vac_f', '2027-06-07');
  await page.fill('#vac_t', '2027-06-08');
  await page.selectOption('[name=vac_pol][data-source=b]', 'keep');
  await expect(page.locator('#vac_prev')).toContainText('Пересекается с отпуском');
  await expect(page.getByRole('button', { name: 'Запланировать', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Черновик', exact: true }).click();
  expect((await inspect(page)).periods.filter(p => p.status === 'draft')).toHaveLength(2);
  await expect(summary).toContainText(result.pay);
});

test('миграция 1.0.63 сохраняет остаток один раз, бэкап и трёхсторонний синк сохраняют годы', async ({ page }) => {
  const snapshot = structuredClone(fixture);
  delete snapshot.incomes[0].source.leaveYears;
  snapshot.incomes[0].source.leaveBalance = 39;
  snapshot.periods = [{ id: 'old', kind: 'vac', status: 'planned', from: '2027-06-14', to: '2027-06-20',
    sourceIds: ['a'], policies: { a: 'paidLeave' } }];
  await load(page, snapshot);
  expect((await inspect(page)).days).toEqual([[32, 0], [0, 0]]);
  await page.locator('[data-a=leaveBalEdit][data-id=a]').click();
  await page.fill('#lb_val', '0');
  await expect(page.locator('#lb_short')).toContainText('Не хватает 7 дн.');
  await page.locator('[data-a=leaveBalSave]').click();
  const result = await page.evaluate(() => window.planner.audit(`
    const packed = JSON.parse(ydPack()).data;
    const base = migrate(packed), local = structuredClone(base), remote = structuredClone(base);
    local.incomes[0].source.leaveYears[2028]=39;
    remote.incomes[1].source.leaveYears[2027]=12;
    const joined=migrate(merge3(base,local,remote));
    const again=migrate(JSON.parse(JSON.stringify(joined)));
    return {a:again.incomes[0].source.leaveYears,b:again.incomes[1].source.leaveYears,p:again.periods,
      entries:again.entries, idempotent:JSON.stringify(again)===JSON.stringify(joined)};
  `));
  expect(result.a).toEqual({ 2027: 0, 2028: 39 });
  expect(result.b[2027]).toBe(12);
  expect(result.p).toEqual(snapshot.periods);
  expect(result.entries).toEqual(snapshot.entries);
  expect(result.idempotent).toBe(true);
});

test('кассовый прогноз отпуска использует даты и суммы плана, включая расчёт в январе', async ({ page }) => {
  await load(page);
  const r = await page.evaluate(() => window.planner.audit(`
    const p={id:'dec',kind:'vac',status:'planned',from:'2027-12-27',to:'2027-12-30',
      sourceIds:['a','b','gig'],policies:{a:'paidLeave',b:'prorate',gig:'keep'}};
    const impact=vacPaymentImpact(p);
    const before=JSON.stringify(S.entries);
    const ordinary=cashUntil(plannedItems('2027-12-01',61),'2028-02-01',{},{}).inc;
    S.periods=[p];
    const events=plannedItems('2027-12-01',61);
    const plannedCash=cashUntil(events,'2028-02-01',{},{}).inc;
    const budget=incomeRows('2028-01').find(x=>sourceRootId(x)==='a'&&x.slot===1);
    const expected=incomeBaseExpected(budget,budget.sourceYM);
    const dec=impact.rows.find(x=>x.key===payKey(budget));
    const overlap=vacPlanProblem({...p,id:'other'});
    const replace=vacPlanProblem(p,p.id);
    S.markSkip=['i:'+budget.id+':'+budget.sourceYM];
    const skipped=vacPaymentImpact(p);
    const skippedPlan=plannedItems('2027-12-01',61);
    S.markSkip=[];
    S.entries.push({id:'settled',iid:budget.id,payYm:budget.sourceYM,date:budget.scheduled,amt:expected,type:'i',acc:'main'});
    const after=vacPaymentImpact(p);
    const settledPay=incomeRows('2027-12').find(x=>x.vacPay&&sourceRootId(x)==='a');
    S.entries.push({id:'settled-vac',iid:settledPay.id,payYm:settledPay.sourceYM,date:settledPay.scheduled,amt:settledPay.amt,type:'i',acc:'main'});
    const movedImpact=vacPaymentImpact({...p,from:'2028-02-14',to:'2028-02-17'});
    return {impact,expected,dec,plannedCash,ordinary,duplicatePay:movedImpact.rows.some(x=>x.pay),
      event:events.find(x=>x.id===budget.id&&x.date===budget.scheduled),payout:poIncome(10,'2028-01',payKey(budget)).plan,
      actual:incomeFor(budget,budget.sourceYM),overlap,replace,settledIgnored:!after.rows.some(x=>x.key===payKey(budget)),
      skippedIgnored:!skipped.rows.some(x=>x.key===payKey(budget))&&!skippedPlan.some(x=>x.id===budget.id&&x.date===budget.scheduled),
      beforeUnchanged:before===JSON.stringify(S.entries.slice(0,-2)),cap:vacCapacity(p,p.id)};
  `));
  expect(r.dec).toMatchObject({ date: '2028-01-10', earningYM: '2027-12', amount: r.expected });
  expect(r.dec.change).toBeLessThan(0);
  expect(r.impact.rows.some(x => x.id === 'gig')).toBe(false);
  expect(r.impact.rows.filter(x => x.pay)).toHaveLength(1);
  expect(r.actual).toBe(r.expected);
  expect(r.event).toMatchObject({ date:'2028-01-10', amt:r.expected });
  expect(r.payout).toBe(r.expected);
  expect(r.plannedCash-r.ordinary).toBeCloseTo(r.impact.diff, 2);
  expect(r.overlap).toMatch(/Пересекается/);
  expect(r.replace).toBe('');
  expect(r.settledIgnored && r.beforeUnchanged).toBe(true);
  expect(r.skippedIgnored).toBe(true);
  expect(r.duplicatePay).toBe(false);
  expect(r.cap).toEqual([{ name: 'Маяк', year: 2027, days: 4, before: 7, short: 0 }]);
});
