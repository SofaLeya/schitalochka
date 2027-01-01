/**
 * Legacy bill payYm: real Plan → Payments UI at 390px.
 * New payment date defaults to today and can be changed; planned month closes via payYm.
 */
const { test, expect } = require('@playwright/test');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';

async function openApp(page, payload, clock = '2026-12-28') {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__LB={
      setT(d){T=d;save();render()},
      run(code){try{return eval('('+code+')()')}catch(e){return {__err:String(e&&e.message||e)}}}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  const base = Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
    mrate: {}, incomes: [], rules: [], rare: [], entries: [], periods: [],
    potPlans: {}, carry: [], skips: [], markSkip: [], payoutPrefs: {}, ruleZero: {},
    accounts: [{ id: 'm', name: 'Карта', type: 'main', start: 100000 }],
    recur: [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }],
  }, payload);
  await page.goto('/index.html');
  await page.evaluate(({ key, payload }) => {
    localStorage.setItem(key, JSON.stringify(payload));
  }, { key: KEY, payload: base });
  await page.reload();
  await page.waitForFunction(() => window.__LB);
  await page.evaluate(d => window.__LB.setT(d), clock);
}

function run(page, fn) {
  return page.evaluate(code => window.__LB.run(code), fn.toString()).then(x => {
    if (x && x.__err) throw new Error(x.__err);
    return x;
  });
}

async function goPayments(page) {
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  const menu = page.getByRole('group', { name: 'Разделы плана' });
  if (await menu.count()) await menu.getByRole('button', { name: 'Платежи', exact: true }).click();
  else await page.getByRole('button', { name: 'Платежи', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'К оплате' })).toBeVisible();
}

function billRow(page, date) {
  // marked block is a sibling card after .plan-bills, not inside it
  return page.locator('[data-plan-date="' + date + '"][data-bill-occurrence="ins"]');
}

async function markPaid(page, date) {
  const row = billRow(page, date);
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Оплачено', exact: true }).click();
  const sheet = page.locator('#ov .sheet');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Записать новую оплату' }).click();
  await expect(page.locator('#fm')).toBeVisible();
  await expect(page.locator('#f_date')).toHaveValue(await run(page, () => T));
  await page.locator('#fm button[type=submit]').click();
  await expect(sheet).toBeHidden({ timeout: 5000 });
}

async function linkPaid(page, date, name) {
  const row = billRow(page, date);
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Оплачено', exact: true }).click();
  const sheet = page.locator('#ov .sheet');
  await expect(sheet.getByRole('button', { name: 'Выбрать из истории' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Выбрать из истории' }).click();
  await sheet.getByRole('button', { name: new RegExp(name) }).click();
  await expect(sheet).toBeHidden({ timeout: 5000 });
}

async function unmarkPaid(page, date) {
  const fold = page.locator('[data-a=fold][data-v=planBillsMarked]');
  await expect(fold).toBeVisible();
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
  }
  const row = billRow(page, date);
  await expect(row).toBeVisible({ timeout: 10000 });
  await row.getByRole('button', { name: 'Отменить оплату', exact: true }).click();
}

function snap(page) {
  return run(page, () => {
    const e = S.entries.filter(x =>
      x.rid === 'ins' || x.id === 'manual' ||
      (x.type === 'e' && (x.note === 'Страховка' || x.note === 'Трата из выписки'))
    );
    return {
      bal: Math.round(accBalN(accById('m')) * 100) / 100,
      n: S.entries.length,
      entries: e.map(x => ({
        id: x.id, date: x.date, amt: x.amt, payYm: x.payYm || null,
        rid: x.rid || null, note: x.note, recurLinked: !!x.recurLinked,
      })),
      janDone: doneFor('rid', 'ins', '2027-01'),
      decDone: doneFor('rid', 'ins', '2026-12'),
      febDone: doneFor('rid', 'ins', '2027-02'),
      plan: plannedItems(T, 70).filter(x => x.id === 'ins').map(x => x.date),
    };
  });
}

test('UI: Dec marks Jan legacy paid — cash today, Feb stays, no dup', async ({ page }) => {
  await openApp(page, {}, '2026-12-28');
  await goPayments(page);

  // Future January row must expose Оплачено (was gated by ym<=T before unlock)
  await expect(billRow(page, '2027-01-05').getByRole('button', { name: 'Оплачено', exact: true })).toBeVisible();
  const before = await snap(page);
  expect(before.bal).toBe(100000);
  expect(before.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual(['2027-01-05']);

  await markPaid(page, '2027-01-05');
  const after = await snap(page);
  expect(after.entries).toHaveLength(1);
  expect(after.entries[0]).toMatchObject({ date: '2026-12-28', payYm: '2027-01', amt: 1200, rid: 'ins' });
  expect(after.janDone).toBe(true);
  expect(after.decDone).toBe(false);
  expect(after.febDone).toBe(false);
  expect(after.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual([]);
  expect(after.plan.filter(d => d.slice(0, 7) === '2027-02')).toEqual(['2027-02-05']);
  expect(after.bal).toBe(98800);
  expect(after.n).toBe(1);
});

test('UI: reload without reseed, edit note, reload — link and balance hold', async ({ page }) => {
  await openApp(page, {}, '2026-12-28');
  await goPayments(page);
  await markPaid(page, '2027-01-05');
  const paidId = (await snap(page)).entries[0].id;

  // Reload: do not re-seed entries — only restore clock
  await page.reload();
  await page.waitForFunction(() => window.__LB);
  await page.evaluate(() => window.__LB.setT('2026-12-28'));
  let s = await snap(page);
  expect(s.entries[0]).toMatchObject({ id: paidId, date: '2026-12-28', payYm: '2027-01', amt: 1200 });
  expect(s.janDone).toBe(true);
  expect(s.bal).toBe(98800);

  // Edit only comment via entry sheet (open existing payment, change note)
  await run(page, () => {
    const x = S.entries.find(e => e.rid === 'ins');
    sh = {
      id: x.id,
      d: Object.assign(newDraft('e'), {
        amt: String(x.amt), cat: x.cat, date: x.date, note: x.note,
        acc: x.acc, cls: x.cls || 'need', rid: x.rid, payYm: x.payYm, manual: true,
      }),
    };
    entrySheet();
    return x.id;
  });
  await expect(page.locator('#fm')).toBeVisible();
  await page.fill('#f_note', 'Страховка · правка');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();

  s = await snap(page);
  expect(s.entries[0]).toMatchObject({
    id: paidId, note: 'Страховка · правка', date: '2026-12-28', payYm: '2027-01', amt: 1200,
  });
  expect(s.janDone).toBe(true);
  expect(s.bal).toBe(98800);

  await page.reload();
  await page.waitForFunction(() => window.__LB);
  await page.evaluate(() => window.__LB.setT('2026-12-28'));
  s = await snap(page);
  expect(s.entries[0]).toMatchObject({
    note: 'Страховка · правка', date: '2026-12-28', payYm: '2027-01', amt: 1200,
  });
  expect(s.janDone).toBe(true);
  expect(s.bal).toBe(98800);
  expect(s.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual([]);
});

test('UI: cancel payment reopens Jan term and restores balance', async ({ page }) => {
  await openApp(page, {}, '2026-12-28');
  await goPayments(page);
  await markPaid(page, '2027-01-05');
  expect((await snap(page)).bal).toBe(98800);

  await unmarkPaid(page, '2027-01-05');
  const s = await snap(page);
  expect(s.janDone).toBe(false);
  expect(s.entries).toEqual([]);
  expect(s.bal).toBe(100000);
  expect(s.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual(['2027-01-05']);
});

test('UI: late Jan cash closes Dec term; Jan stays open', async ({ page }) => {
  await openApp(page, {}, '2027-01-03');
  await goPayments(page);
  // December due is overdue
  await expect(billRow(page, '2026-12-05').getByRole('button', { name: 'Оплачено', exact: true })).toBeVisible();
  await markPaid(page, '2026-12-05');
  const s = await snap(page);
  expect(s.entries[0]).toMatchObject({ date: '2027-01-03', payYm: '2026-12', amt: 1200 });
  expect(s.decDone).toBe(true);
  expect(s.janDone).toBe(false);
  expect(s.plan.filter(d => d.slice(0, 7) === '2026-12')).toEqual([]);
  expect(s.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual(['2027-01-05']);
  expect(s.bal).toBe(98800);
});

test('UI: link manual expense then unlink — expense remains, no extra row', async ({ page }) => {
  await openApp(page, {
    entries: [{
      id: 'manual', type: 'e', amt: 1200, date: '2026-12-28', note: 'Трата из выписки',
      cat: 'other', acc: 'm', cls: 'need',
    }],
  }, '2026-12-28');
  expect((await snap(page)).bal).toBe(98800);

  await goPayments(page);
  await linkPaid(page, '2027-01-05', 'Трата из выписки');
  let s = await snap(page);
  expect(s.n).toBe(1);
  expect(s.entries[0]).toMatchObject({
    id: 'manual', date: '2026-12-28', payYm: '2027-01', rid: 'ins',
    note: 'Трата из выписки', recurLinked: true, amt: 1200,
  });
  expect(s.janDone).toBe(true);
  expect(s.bal).toBe(98800);

  await unmarkPaid(page, '2027-01-05');
  s = await snap(page);
  expect(s.n).toBe(1);
  expect(s.entries[0]).toMatchObject({
    id: 'manual', date: '2026-12-28', amt: 1200, note: 'Трата из выписки',
    rid: null, payYm: null, recurLinked: false,
  });
  expect(s.janDone).toBe(false);
  expect(s.bal).toBe(98800);
  expect(s.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual(['2027-01-05']);
});

test('old entry without payYm: same-month matches; cross-month not guessed', async ({ page }) => {
  await openApp(page, {}, '2026-12-28');
  const x = await run(page, () => {
    S.entries = [{ id: 'old', type: 'e', amt: 1200, date: '2026-12-05', rid: 'ins', cat: 'other', acc: 'm' }];
    const same = doneFor('rid', 'ins', '2026-12');
    S.entries = [{ id: 'cross', type: 'e', amt: 1200, date: '2026-12-28', rid: 'ins', cat: 'other', acc: 'm' }];
    return { same, crossJan: doneFor('rid', 'ins', '2027-01'), crossDec: doneFor('rid', 'ins', '2026-12') };
  });
  expect(x.same).toBe(true);
  expect(x.crossDec).toBe(true);
  expect(x.crossJan).toBe(false);
});

test('UI: Dec on-plan + early Jan off-plan in Dec — no second-deviation plan nudge', async ({ page }) => {
  await openApp(page, {
    entries: [{
      id: 'dec', type: 'e', amt: 1200, date: '2026-12-05', note: 'Страховка',
      cat: 'other', acc: 'm', rid: 'ins', payYm: '2026-12',
    }],
  }, '2026-12-28');

  await goPayments(page);
  await billRow(page, '2027-01-05').getByRole('button', { name: 'Оплачено', exact: true }).click();
  const sheet = page.locator('#ov .sheet');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Записать новую оплату' }).click();
  await expect(page.locator('#fm')).toBeVisible();
  await page.fill('#f_amt', '1500');
  await page.locator('#fm button[type=submit]').click();
  await expect(sheet).toBeHidden({ timeout: 5000 });
  await expect(page.getByText('второй раз не как в плане')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText(/больше|меньше|Записано/);

  const x = await run(page, () => ({
    planAmt: S.recur.find(r => r.id === 'ins').amt,
    prevDec: recurFact('ins', '2026-12'),
    jan: S.entries.filter(e => recurEntryFor(e, 'ins', '2027-01')).map(e => ({
      date: e.date, amt: e.amt, payYm: e.payYm || null,
    })),
  }));
  expect(x.planAmt).toBe(1200);
  expect(x.prevDec).toBe(1200);
  expect(x.jan).toEqual([{ date: '2026-12-28', amt: 1500, payYm: '2027-01' }]);
});

test('UI: removed recurrence can be relinked to a monthly payment without stale occurrence',async({page})=>{
  await openApp(page,{entries:[{id:'manual',type:'e',cat:'other',amt:1200,date:'2026-12-28',acc:'m',
    note:'Трата из выписки',rid:'removed',recurOn:'2026-12-28',recurLinked:1,payDue:'2026-12-28'}]},'2026-12-28');
  await goPayments(page);
  await linkPaid(page,'2027-01-05','Трата из выписки');
  const result=await snap(page);
  expect(result.n).toBe(1);
  expect(result.entries[0]).toMatchObject({id:'manual',rid:'ins',payYm:'2027-01',amt:1200});
  expect(result.janDone).toBe(true);
  expect(result.decDone).toBe(false);
  expect(result.bal).toBe(98800);
  expect(await run(page,()=>S.entries[0].recurOn||null)).toBe(null);
  await unmarkPaid(page,'2027-01-05');
  const undone=await snap(page);
  expect(undone.n).toBe(1);
  expect(undone.entries[0].rid).toBe(null);
  expect(undone.bal).toBe(98800);
});

for (const from of ['2025-01-01','2025-02-01']){
  test('pending: active month with old planFrom '+from,async({page})=>{
    // Earlier months with no receipts must not prevent a current one. An older
    // real receipt also stays eligible beyond the inferred 24-month window.
    await openApp(page,{planFrom:from,accounts:[{id:'m',name:'Карта',type:'main',start:0},{id:'save',name:'Цель',type:'save',start:0}],
      incomes:[{id:'salary',name:'Зарплата',amt:1000,day:25,acc:'m'}],
      rules:[{id:'r',name:'Цель',amt:400,day:25,acc:'save'}],
      recur:[],entries:[{id:'now',iid:'salary',payYm:'2027-01',date:'2027-01-25',amt:1000,cat:'salary',type:'i',acc:'m'},
        {id:'old',iid:'salary',payYm:'2025-02',date:'2025-02-25',amt:1000,cat:'salary',type:'i',acc:'m'}]},'2027-01-25');
    const before=await run(page,()=>({rows:pendingPayouts().map(p=>({ym:p.ym,occ:p.occ||'',sum:p.sum})),balance:balance()}));
    expect(before.rows.filter(p=>p.ym==='2027-01')).toEqual([{ym:'2027-01',occ:'salary@2027-01#25',sum:400}]);
    expect(before.rows.some(p=>p.ym==='2025-02'&&p.occ==='salary@2025-02#25')).toBe(true);
    expect(before.rows.some(p=>p.ym==='2025-01')).toBe(false);
    expect(before.rows.length).toBeLessThanOrEqual(26);
    expect(before.balance).toBe(2000);
  });
}

test('older confirmed receipt remains pending, unrelated old missed rule does not reappear',async({page})=>{
  await openApp(page,{planFrom:'2020-01-01',accounts:[{id:'m',name:'Карта',type:'main',start:0},{id:'save',name:'Цель',type:'save',start:0}],
    incomes:[{id:'salary',name:'Зарплата',amt:1000,day:25,acc:'m'}],
    rules:[{id:'r',name:'Цель',amt:400,day:25,acc:'save'},{id:'miss',name:'Иное',amt:100,day:10,acc:'save'}],
    recur:[],entries:[{id:'old',iid:'salary',payYm:'2021-01',date:'2021-01-25',amt:1000,cat:'salary',type:'i',acc:'m'}]},'2027-01-25');
  const pending=await run(page,()=>pendingPayouts());
  expect(pending.filter(p=>p.ym<'2025-02')).toEqual([expect.objectContaining({ym:'2021-01',day:25,occ:'salary@2021-01#25',sum:400})]);
  expect(pending.some(p=>p.ym==='2027-01'&&p.day===25)).toBe(true);
});
