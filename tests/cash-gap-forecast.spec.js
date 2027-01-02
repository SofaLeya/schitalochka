const { test, expect } = require('@playwright/test');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';

async function openApp(page, state, { width = 390, clock = '2026-12-30' } = {}) {
  await page.setViewportSize({ width, height: width === 320 ? 640 : 740 });
  await page.clock.setFixedTime(new Date(clock + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `var cgCounters={forecast:0,collect:0,ordinary:0};\n    var originalForecast=cashGapForecast,originalCollect=cashGapCollect,originalOrdinary=cashGapOrdinaryLimit;\n    cashGapForecast=function(){cgCounters.forecast++;return originalForecast.apply(this,arguments)};\n    cashGapCollect=function(){cgCounters.collect++;return originalCollect.apply(this,arguments)};\n    cashGapOrdinaryLimit=function(){cgCounters.ordinary++;return originalOrdinary.apply(this,arguments)};\n    window.__CG={\n      counts(){return {...cgCounters}},\n      resetCounts(){cgCounters={forecast:0,collect:0,ordinary:0}},\n      adopt(state){var raw=JSON.stringify(state);localStorage.setItem(KEY,raw);window.dispatchEvent(new StorageEvent('storage',{key:KEY,newValue:raw}))},
      diskInit(dev,base){
        ydSet({tok:'test',prov:'yd',dev,mod:base?'m0':undefined,chg:0,sent:0,bk:T});
        if(base)ydBaseSet(base);
        ydDir=async()=>{};ydDaily=async()=>{};
        ydMeta=async()=>await window.mockDisk('meta');
        ydDownload=async()=>await window.mockDisk('main');
        ydUpload=async(path,body)=>await window.mockDisk('put',path===YD.file?'main':dev,JSON.parse(body));
        ydListDevPacks=async()=>(await window.mockDisk('list')).map(path=>({path}));
        ydDownloadPath=async path=>await window.mockDisk('get',path);
      },
      peerEdit(){S.entries.push({id:'B-only',date:T,type:'e',cat:'other',amt:37,acc:'main',upd:Date.now()});save()},
      async syncDisk(){clearTimeout(YD.t);await ydRequestSync();return {st:YD.st,msg:YD.msg,dirty:ydDirty(),base:ydBase(),local:JSON.parse(localStorage.getItem(KEY))}},
      forecast(){return cashGapForecast()},
      outlook(a){return vupsenPurchaseOutlook(a)},
      ask(q){return Vupsen.ask(q)},
      chatOutlook(a){return vupsenChatOutlookHtml(a)},
      recalc(){return cashGapRecalcProposal()},
      term(d){var f=cashGapForecast();return cashGapTermProposal(d,f.temp,f.temp?null:f.rec)},
      testLimit(v,until,stopAt){var c=cashGapContext();return cashGapWalk({from:T,until,v},stopAt?cashGapScopeContext(c,stopAt):c).min},
      missingRate(c){CUR[c][2]=0;RT=null;if(S.mrate)delete S.mrate[c];render();return recurRateMissing(c)},
      date(){return T},
      cutoff(f){return cashGapExplanationCutoff(f)},
      dateLabel(d){return dlabel(d)},
      money(v){return money(v)},
      walk(){return cashGapWalk(null)},
      limit(){return dayLimit()},
      ordinary(){return cashGapOrdinaryLimit()},
      bal(){return balance()},
      items(){return plannedItems(T,61).filter(e=>e.kind==='in').map(e=>[e.date,e.id,e.amt])},
      limitAt(d){return dayLimitAt(d)},
      planLimit(){return planInfo().v},
      merge(b,l,r){return merge3State(b,l,r)},
      budget(){return planBudgetOverview()},
      card(){var was=S.simple;S.simple=false;var h=cashGapCardHtml();S.simple=was;return h},
      setTemp(t){S.dayLimitTemp=t;saveLocal();render()},
      snap(){return JSON.stringify({entries:S.entries,accounts:S.accounts,dayLimit:S.dayLimit,temp:S.dayLimitTemp||null,rules:S.rules,recur:S.recur,incomes:S.incomes})}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(state));
  }, { key: KEY, state });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__CG);
}

function baseState(extra) {
  return Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 2000 }],
    incomes: [
      { id: 'dec', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2026-12-10', sourceYM: '2026-12', acc: 'main' },
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    recur: [{ id: 'rent', name: 'Аренда', amt: 35000, day: 15, cat: 'rent' }],
    rules: [{ id: 'pot', name: 'Отпуск', acc: 'save', amt: 3000, day: 10 }],
    entries: [
      { id: 'decgot', type: 'i', amt: 40000, date: '2026-12-10', acc: 'main', iid: 'dec', payYm: '2026-12', cat: 'salary', note: 'Зарплата' },
      { id: 'got', type: 'i', amt: 40000, date: '2026-12-30', acc: 'main', iid: 'sal', payYm: '2027-01', cat: 'salary', note: 'Зарплата' },
      { id: 'rentNov', type: 'e', amt: 35000, date: '2026-11-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-11' },
      { id: 'rentDec', type: 'e', amt: 35000, date: '2026-12-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-12' },
    ],
    carry: [], skips: [], ruleZero: {},
  }, extra || {}, extra && extra.accounts ? {} : {});
}

async function openPlan(page, expanded=true) {
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  const card=page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toBeVisible();
  const toggle=card.locator('[data-a=cashGapToggle]');
  if((await toggle.getAttribute('aria-expanded'))!==String(expanded))await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded',String(expanded));
}

test('зарплата 10 января пришла 30 декабря: разрыв до маленького аванса', async ({ page }) => {
  const state = baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 1500 },
    ],
  });
  await openApp(page, state);
  const before = await page.evaluate(() => window.__CG.snap());
  const f = await page.evaluate(() => window.__CG.forecast());
  const ins = await page.evaluate(() => window.__CG.items());
  expect(ins.some(([date, id]) => id === 'sal' && date === '2027-01-10')).toBeFalsy();
  expect(ins.some(([date, id]) => id === 'adv' && date === '2027-01-25')).toBeTruthy();
  expect(ins.some(([date, id]) => id === 'feb' && date === '2027-02-10')).toBeTruthy();
  expect(f.gap).toBeTruthy();
  expect(f.gapDate >= '2026-12-30' && f.gapDate <= '2027-01-25').toBeTruthy();
  expect(f.need).toBeGreaterThan(0);
  expect(f.gapDate <= '2027-01-15').toBeTruthy();
  expect(f.reserve).toBeFalsy();
  expect(f.leave).toBe(0);
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('не хватит');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card.getByText('Аренда', {exact:false})).toHaveCount(0);
  await card.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:'Как посчитано'})).toBeVisible();
  const blocks=dialog.locator('.cash-gap-explain-block');
  await expect(blocks).toHaveCount(4);
  const cutoff=f.rec?f.rec.until:f.gap?f.walk.minDate:f.walk.end;
  const endBal=f.walk.at[cutoff];
  const inc=f.walk.events.filter(e=>e&&e.date>='2026-12-30'&&e.date<=cutoff&&e.kind==='in'&&!e.uncertain&&+e.amt>0).reduce((sum,e)=>sum+(+e.amt||0),0);
  const expected=await page.evaluate(values=>values.map(v=>window.__CG.money(v)),[f.walk.start,inc,f.walk.start+inc-endBal,Math.abs(endBal)]);
  await expect(blocks.locator('.cash-gap-explain-amount')).toHaveText(expected);
  const dateLabel=await page.evaluate(d=>window.__CG.dateLabel(d),cutoff);
  for(const name of ['Есть сейчас','Придёт','Уйдёт',(endBal<0?'Не хватит ':'Останется ')+dateLabel]) await expect(blocks.getByText(name,{exact:true})).toBeVisible();
  if(endBal>=0) await expect(dialog).toContainText('деньги могут закончиться раньше');
  else await expect(dialog).not.toContainText('Даже если в конце плюс');
  await expect(dialog.locator('details.cash-gap-break')).toHaveCount(3);
  await expect(dialog.locator('details[open]')).toHaveCount(0);
  await expect(dialog.getByText('Аренда',{exact:false}).first()).toBeHidden();
  await expect(dialog).not.toContainText('Резерв и снижение лимита');
  await expect(dialog.locator('.cash-gap-explain-help')).toContainText('Деньги закончатся');
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  await expect(dialog).toHaveCount(0);
  if (f.rec) {
    await expect(card).toContainText('Снизить лимит с');
    await expect(card).toContainText('в день');
    await expect(card.getByRole('button', { name: 'Применить лимит' })).toBeVisible();
  } else {
    await expect(card.getByText('нулевом дневном лимите', { exact: false })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Применить лимит' })).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.__CG.snap())).toBe(before);
});

test('если денег достаточно, предупреждения о разрыве нет', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 120000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  expect(f.gap).toBeFalsy();
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('свободных денег хватит');
  await expect(card.getByRole('button', { name: 'Применить лимит' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('уже оплаченный платёж не вычитается повторно', async ({ page }) => {
  const unpaid = baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 20000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  });
  await openApp(page, unpaid);
  const beforePay = await page.evaluate(() => window.__CG.forecast());
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.entries.push({ id: 'paid', type: 'e', amt: 35000, date: '2026-12-30', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2027-01' });
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  const afterPay = await page.evaluate(() => window.__CG.forecast());
  const bal = await page.evaluate(() => window.__CG.bal());
  expect(bal).toBe(20000 + 40000 + 40000 - 35000 - 35000 - 35000);
  const rentStillPlanned = afterPay.walk.events.some(e => e.kind === 'out' && e.id === 'rent' && e.date === '2027-01-15');
  expect(rentStillPlanned).toBeFalsy();
  expect(afterPay.walk.start).toBe(bal);
  expect(beforePay.walk.events.some(e => e.id === 'rent')).toBeTruthy();
});

test('несколько счетов и доходов, досрочный приход и частичная выплата', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 3000 },
      { id: 'otp', name: 'ОТП', type: 'other', live: true, start: 4000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 8000 },
    ],
    incomes: [
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'job', name: 'Подработка', amt: 12000, day: 20, scheduled: '2027-01-20', acc: 'otp' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    incomes: [
      { id: 'dec', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2026-12-10', sourceYM: '2026-12', acc: 'main' },
      { id: 'sal', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-01-10', sourceYM: '2027-01', acc: 'main' },
      { id: 'job', name: 'Подработка', amt: 12000, day: 20, scheduled: '2027-01-20', acc: 'otp' },
      { id: 'adv', name: 'Аванс', amt: 8000, day: 25, scheduled: '2027-01-25', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 40000, day: 10, scheduled: '2027-02-10', acc: 'main' },
    ],
    entries: [
      { id: 'decgot', type: 'i', amt: 40000, date: '2026-12-10', acc: 'main', iid: 'dec', payYm: '2026-12', cat: 'salary' },
      { id: 'got', type: 'i', amt: 40000, date: '2026-12-30', acc: 'main', iid: 'sal', payYm: '2027-01', cat: 'salary' },
      { id: 'part', type: 'i', amt: 5000, date: '2026-12-30', acc: 'otp', iid: 'job', payYm: '2027-01', cat: 'salary' },
      { id: 'rentNov', type: 'e', amt: 35000, date: '2026-11-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-11' },
      { id: 'rentDec', type: 'e', amt: 35000, date: '2026-12-15', acc: 'main', rid: 'rent', cat: 'rent', note: 'Аренда', payYm: '2026-12' },
    ],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  const bal = await page.evaluate(() => window.__CG.bal());
  expect(bal).toBe(3000 + 4000 + 40000 + 40000 + 5000 - 35000 - 35000);
  const job = f.walk.events.filter(e => e.kind === 'in' && e.id === 'job');
  expect(job).toHaveLength(1);
  expect(job[0].amt).toBe(7000);
  expect(f.walk.events.some(e => e.kind === 'in' && e.id === 'sal')).toBeFalsy();
  expect(f.walk.start).toBe(bal);
});

test('изменение плана пересчитывает прогноз, просмотр ничего не записывает', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }));
  const first = await page.evaluate(() => window.__CG.forecast());
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.accounts[0].start = 80000;
    raw.recur = raw.recur.map(r => r.id === 'rent' ? Object.assign({}, r, { amt: 10000 }) : r);
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  const second = await page.evaluate(() => window.__CG.forecast());
  expect(second.walk.min).toBeGreaterThan(first.walk.min);
  expect(second.gap).toBeFalsy();
  await openPlan(page);
  const snap = await page.evaluate(() => window.__CG.snap());
  await page.getByRole('region', { name: 'Хватит ли денег' }).click();
  expect(await page.evaluate(() => window.__CG.snap())).toBe(snap);
});

test('временный лимит только после подтверждения, reload/sync и восстановление', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 25000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    recur: [{ id: 'rent', name: 'Аренда', amt: 20000, day: 15, cat: 'rent' }],
    rules: [],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  const rec=f.rec;
  expect(rec && rec.limit >= 0 && rec.until).toBeTruthy();
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toContainText('Снизить лимит с');
  await expect(card).toContainText(String(rec.limit));
  const apply = card.getByRole('button', { name: 'Применить лимит' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(apply).toBeVisible();
  await card.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  const endBal=f.walk.at[rec.until],parts=f.walk.partsAt[rec.until];
  const allIns=f.walk.events.filter(e=>e.kind==='in'&&!e.uncertain&&e.date>='2026-12-30'&&e.date<=f.walk.end&&+e.amt>0);
  expect(allIns.some(e=>e.date>rec.until)).toBeTruthy();
  const inc=allIns.filter(e=>e.date<=rec.until).reduce((sum,e)=>sum+e.amt,0);
  expect(parts.bills+parts.saves+parts.life).toBeCloseTo(f.walk.start+inc-endBal,2);
  const expected=await page.evaluate(v=>v.map(x=>window.__CG.money(x)),[f.walk.start,inc,f.walk.start+inc-endBal,Math.abs(endBal),parts.bills,parts.saves,parts.life]);
  await expect(dialog.locator('.cash-gap-explain-amount')).toHaveText(expected.slice(0,4));
  await expect(dialog.locator('.cash-gap-explain > p.fine').first()).toHaveText('До '+await page.evaluate(d=>window.__CG.dateLabel(d),rec.until));
  await expect(dialog.locator('.cash-gap-break > summary')).toHaveText(['Платежи '+expected[4],'Копилки '+expected[5],'На жизнь '+expected[6]]);
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  const before = await page.evaluate(() => window.__CG.snap());
  const ordinaryLive = await page.evaluate(() => window.__CG.limit());
  await apply.click();
  await expect(page.getByRole('button', { name: 'Отмена' })).toBeVisible();
  await page.getByRole('button', { name: 'Отмена' }).click();
  expect(await page.evaluate(() => window.__CG.snap())).toBe(before);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(ordinaryLive);
  await apply.click();
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  const temp = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp);
  expect(temp && temp.v === rec.limit && temp.until === rec.until).toBeTruthy();
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  const packed = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
  await page.evaluate(raw => localStorage.setItem('podkopka-v1', raw), packed);
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  await openPlan(page);
  await expect(page.getByRole('region', { name: 'Хватит ли денег' })).toContainText(/временный лимит/i);
  const current=await page.evaluate(()=>window.__CG.forecast());
  expect(current.gap).toBeFalsy();expect(temp.until<current.walk.end).toBeTruthy();
  await page.getByRole('button',{name:'Как посчитано'}).click();
  const activeDialog=page.getByRole('dialog'),endAt=current.walk.at[temp.until];
  const activeInc=current.walk.events.filter(e=>e.kind==='in'&&!e.uncertain&&e.date>='2026-12-30'&&e.date<=temp.until&&+e.amt>0).reduce((a,e)=>a+e.amt,0);
  expect(current.walk.events.some(e=>e.kind==='in'&&!e.uncertain&&e.date>temp.until&&e.date<=current.walk.end)).toBeTruthy();
  const activeAmounts=await page.evaluate(v=>v.map(x=>window.__CG.money(x)),[current.walk.start,activeInc,current.walk.start+activeInc-endAt,Math.abs(endAt)]);
  await expect(activeDialog.locator('.cash-gap-explain-amount')).toHaveText(activeAmounts);
  const activeDate=await page.evaluate(d=>window.__CG.dateLabel(d),temp.until);
  await expect(activeDialog).toContainText('До '+activeDate+' · конец временного лимита');
  await expect(activeDialog.getByText((endAt<0?'Не хватит ':'Останется ')+activeDate,{exact:true})).toBeVisible();
  await activeDialog.getByRole('button',{name:'Закрыть'}).click();
  await page.clock.setFixedTime(new Date(temp.until + 'T12:00:00'));
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(temp.v);
  const next = new Date(temp.until + 'T12:00:00');
  next.setDate(next.getDate() + 1);
  await page.clock.setFixedTime(next);
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp || null)).toBeFalsy();
  expect(await page.evaluate(() => window.__CG.limit())).not.toBe(temp.v);
  expect(await page.evaluate(() => window.__CG.limit())).toBeGreaterThan(0);
});

test('мобильный экран 320: текст разрыва читается без горизонтальной прокрутки', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 2000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
  }), { width: 320 });
  await openPlan(page);
  const card = page.getByRole('region', { name: 'Хватит ли денег' });
  await expect(card).toBeVisible();
  await expect(card).toContainText(/хватит|не хватит/);
  await card.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByText('Есть сейчас',{exact:true})).toBeVisible();
  await expect(dialog.locator('details.cash-gap-break')).toHaveCount(3);
  await expect(dialog.locator('details[open]')).toHaveCount(0);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  const box = await card.boundingBox();
  expect(box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const apply = card.getByRole('button', { name: 'Применить лимит' });
  if (await apply.count()) {
    const btn = await apply.boundingBox();
    expect(btn.height).toBeGreaterThanOrEqual(44);
  }
});

function isolated(extra) {
  return Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 0, simple: true, planFrom: '2026-12-30',
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 100 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    incomes: [], recur: [], rules: [], entries: [], carry: [], skips: [], ruleZero: {},
    rare: [{ id: 'rare0', name: 'Резерв плана', amt: 1200000, cat: 'other' }],
  }, extra || {});
}

test('просроченный неподтверждённый доход не становится сегодняшними деньгами', async ({ page }) => {
  await openApp(page, isolated({
    incomes: [{ id: 'late', name: 'Зарплата', amt: 10000, day: 20, scheduled: '2026-12-20', sourceYM: '2026-12', acc: 'main' }],
    entries: [{ id: 'part', type: 'i', amt: 4000, date: '2026-12-21', acc: 'main', iid: 'late', payYm: '2026-12', cat: 'salary' }],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  const bal = await page.evaluate(() => window.__CG.bal());
  expect(bal).toBe(4100);
  expect(f.walk.start).toBe(4100);
  expect(f.walk.events.filter(e => e.kind === 'in' && e.id === 'late' && e.date === '2026-12-30')).toHaveLength(0);
  expect(f.walk.events.filter(e => e.kind === 'in' && e.id === 'late' && !e.uncertain)).toHaveLength(0);
  expect(f.uncertain).toHaveLength(1);
  expect(f.uncertain[0].amt).toBe(6000);
  expect(f.uncertain[0].date).toBe('2026-12-20');
  expect(f.walk.at['2026-12-30']).toBe(4100);
  expect(f.walk.endBal).toBe(4100);
  const html = await page.evaluate(() => window.__CG.card());
  expect(html).toContain('Уточни поступления (1)');
  // The missing remainder is now intentionally visible as an excluded payout,
  // never counted in today's balance or the forecast (assertions above).
  expect(html).toContain('Зарплата · 20 декабря · 6 000');
  expect(html).toContain('они не учтены в прогнозе');
  const excluded=await page.evaluate(()=>{const t=document.createElement('template');t.innerHTML=window.__CG.card();return t.content.querySelector('.cash-gap-uncertain-row').textContent});
  expect(excluded).toContain('6 000\u00a0₽');
  expect(excluded).toContain('Остаток частичной выплаты');
  expect(await page.evaluate(() => window.__CG.bal())).toBe(4100);
});

test('взнос из выплаты считается вместе с приходом: 100 + 10000 − 5000 = 5100', async ({ page }) => {
  await openApp(page, isolated({
    incomes: [
      { id: 'pay', name: 'Зарплата', amt: 10000, day: 30, scheduled: '2026-12-30', acc: 'main' },
      { id: 'jan', name: 'Зарплата', amt: 10000, day: 29, scheduled: '2027-01-29', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 10000, day: 26, scheduled: '2027-02-26', acc: 'main' },
    ],
    rules: [{ id: 'pot', name: 'Отпуск', acc: 'save', amt: 5000, day: 30 }],
  }), { clock: '2026-12-29' });
  const walk = await page.evaluate(() => window.__CG.walk());
  expect(walk.start).toBe(100);
  expect(walk.at['2026-12-29']).toBe(100);
  expect(walk.at['2026-12-30']).toBe(5100);
  expect(walk.min).toBe(100);
  expect(walk.min).not.toBe(-4900);
  expect(walk.events.some(e => e.kind === 'in' && e.date === '2026-12-30' && e.amt === 10000)).toBeTruthy();
  expect(walk.events.some(e => e.rule && e.date === '2026-12-30' && e.amt === 5000)).toBeTruthy();
  expect(walk.endBal).toBe(15100);
});

test('сегодняшний взнос не пропускается, если выплата в плане на сегодня', async ({ page }) => {
  await openApp(page, isolated({
    incomes: [
      { id: 'pay', name: 'Зарплата', amt: 10000, day: 30, scheduled: '2026-12-30', acc: 'main' },
      { id: 'jan', name: 'Зарплата', amt: 10000, day: 29, scheduled: '2027-01-29', acc: 'main' },
      { id: 'feb', name: 'Зарплата', amt: 10000, day: 26, scheduled: '2027-02-26', acc: 'main' },
    ],
    rules: [{ id: 'pot', name: 'Отпуск', acc: 'save', amt: 5000, day: 30 }],
  }));
  const walk = await page.evaluate(() => window.__CG.walk());
  expect(walk.at['2026-12-30']).toBe(5100);
  expect(walk.min).toBe(100);
  expect(walk.events.some(e => e.rule && e.date === '2026-12-30' && e.amt === 5000)).toBeTruthy();
  expect(walk.endBal).toBe(15100);
});

test('вся выплата в копилки: остаток частичного прихода 6000 не свободный', async ({ page }) => {
  await openApp(page, isolated({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 100 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    incomes: [{ id: 'pay', name: 'Зарплата', amt: 10000, day: 31, scheduled: '2026-12-31', acc: 'main' }],
    payAllSave: { 31: 'rules' },
    entries: [{ id: 'part', type: 'i', amt: 4000, date: '2026-12-30', acc: 'main', iid: 'pay', payYm: '2026-12', cat: 'salary' }],
  }));
  const f = await page.evaluate(() => window.__CG.forecast());
  expect(await page.evaluate(() => window.__CG.bal())).toBe(4100);
  const rest = f.walk.events.filter(e => e.kind === 'in' && e.id === 'pay');
  expect(rest).toHaveLength(1);
  expect(rest[0].amt).toBe(6000);
  expect(rest[0].allSave).toBeTruthy();
  expect(f.walk.at['2026-12-31']).toBe(4100);
  expect(f.walk.endBal).toBe(4100);
});

test('резерв только с выплаты до нехватки, lifePayoutLeft=0 не равен всей сумме', async ({ page }) => {
  await openApp(page, isolated({
    simple:false,
    planFrom: '2027-01-01',
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 1000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    incomes: [
      { id: 'early', name: 'Аванс', amt: 3000, day: 12, scheduled: '2027-01-12', acc: 'main' },
      { id: 'late', name: 'Зарплата', amt: 20000, day: 25, scheduled: '2027-01-25', acc: 'main' },
    ],
    rules: [{ id: 'pot', name: 'Отпуск', acc: 'save', amt: 3000, day: 12 }],
    recur: [{ id: 'rent', name: 'Аренда', amt: 8000, day: 15, cat: 'rent' }],
  }), { clock: '2027-01-05' });
  const f = await page.evaluate(() => window.__CG.forecast());
  expect(f.gap).toBeTruthy();
  expect(f.gapDate).toBe('2027-01-15');
  expect(f.need).toBe(7000);
  expect(f.reserve && f.reserve.pay.date).toBe('2027-01-12');
  expect(f.reserve.left).toBe(0);
  expect(f.leave).toBe(0);
  expect(f.reserveShort).toBeTruthy();
  const html = await page.evaluate(() => window.__CG.card());
  expect(html).not.toContain('Резерва недостаточно');
  expect(html).toContain('15 января');
  expect(html).not.toContain('25 января');
  await openPlan(page);
  await page.getByRole('region',{name:'Хватит ли денег'}).getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  const help=dialog.locator('.cash-gap-explain-help');
  await expect(help).toContainText('Резерва недостаточно');
  await expect(help).toContainText('15 января');
  await expect(help).toContainText('12 января');
  await expect(help).not.toContainText('25 января');
  await dialog.getByRole('button',{name:'Закрыть'}).click();
});

test('dayLimitAt: 600 на 2 дня и 1000 на следующие 5 дают 6200, ноль это 0 ₽', async ({ page }) => {
  await openApp(page, isolated({
    simple: true,
    incomes: [],
    dayLimit: 1000,
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 5000 }],
  }));
  await page.evaluate(() => {
    window.__CG.setTemp({ v: 600, from: '2026-12-30', until: '2026-12-31', ordinary: 1000 });
  });
  const sum = await page.evaluate(() => {
    let s = 0;
    const days = ['2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05'];
    days.forEach(d => { s += window.__CG.limitAt(d); });
    return { s, d0: window.__CG.limitAt('2026-12-30'), d2: window.__CG.limitAt('2027-01-01'), live: window.__CG.limit() };
  });
  expect(sum.live).toBe(600);
  expect(sum.d0).toBe(600);
  expect(sum.d2).toBe(1000);
  expect(sum.s).toBe(6200);
  await page.evaluate(() => {
    window.__CG.setTemp({ v: 0, from: '2026-12-30', until: '2026-12-31', ordinary: 1000 });
  });
  expect(await page.evaluate(() => window.__CG.limit())).toBe(0);
  expect(await page.evaluate(() => window.__CG.budget())).toContain('0 ₽');
  expect(await page.evaluate(() => window.__CG.budget())).not.toContain('Не задано');
});

test('временный лимит: отмена, ручная смена плана, reload и merge3', async ({ page }) => {
  await openApp(page, baseState({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 25000 },
      { id: 'save', name: 'Отпуск', type: 'save', start: 0 },
    ],
    recur: [{ id: 'rent', name: 'Аренда', amt: 20000, day: 15, cat: 'rent' }],
    rules: [],
  }));
  const rec = await page.evaluate(() => window.__CG.forecast().rec);
  expect(rec && rec.until).toBeTruthy();
  await openPlan(page);
  const apply = page.getByRole('button', { name: 'Применить лимит' });
  await apply.click();
  await page.getByRole('button', { name: 'Отмена' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp || null)).toBeFalsy();
  await apply.click();
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  const local = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(local.dayLimitTemp.v).toBe(rec.limit);
  const merged = await page.evaluate((localState) => {
    const base = JSON.parse(JSON.stringify(localState));
    delete base.dayLimitTemp;
    const peer = JSON.parse(JSON.stringify(base));
    peer.entries = peer.entries.concat([{ id: 'peer-e', type: 'e', amt: 10, cat: 'cafe', date: '2026-12-30', acc: 'main', upd: 50 }]);
    return window.__CG.merge(base, localState, peer);
  }, local);
  expect(merged.dayLimitTemp && merged.dayLimitTemp.v).toBe(rec.limit);
  expect(merged.entries.some(e => e.id === 'peer-e')).toBeTruthy();
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('podkopka-v1'));
    raw.dayLimit = 1800;
    raw.incomes = [];
    raw.simple = true;
    localStorage.setItem('podkopka-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => window.__CG.limit())).toBe(rec.limit);
  const until = await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp.until);
  const afterUntil = new Date(until + 'T12:00:00');
  afterUntil.setDate(afterUntil.getDate() + 1);
  const afterIso = [afterUntil.getFullYear(), String(afterUntil.getMonth() + 1).padStart(2, '0'), String(afterUntil.getDate()).padStart(2, '0')].join('-');
  expect(await page.evaluate(d => window.__CG.limitAt(d), afterIso)).toBe(1800);
  await page.clock.setFixedTime(new Date(rec.until + 'T12:00:00'));
  const next = new Date(rec.until + 'T12:00:00');
  next.setDate(next.getDate() + 1);
  await page.clock.setFixedTime(next);
  await page.reload();
  await page.waitForFunction(() => window.__CG);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp || null)).toBeFalsy();
  expect(await page.evaluate(() => window.__CG.limit())).toBe(1800);
});

for(const width of [320,390]){
  test('компактная карточка: неизбежная нехватка, детали и неподтверждённый доход ('+width+')', async ({page}) => {
    await openApp(page, isolated({
      simple:false,dayLimit:200,rare:[],
      incomes:[{id:'late',name:'Подработка с очень длинным названием',amt:100,day:20,scheduled:'2026-12-20',sourceYM:'2026-12',acc:'main'}],
      recur:[{id:'bill',name:'Обязательный платёж с очень длинным названием',amt:10000,day:31,cat:'rent'}],
      planFrom:'2026-12-01',
    }), {width});
    const f=await page.evaluate(()=>window.__CG.forecast());
    expect(f.uncertain).toHaveLength(1);
    expect(f.hard).toBeTruthy();
    await openPlan(page,false);
    const card=page.getByRole('region',{name:'Хватит ли денег'}),compact=card.locator('.cash-gap-compact'),full=card.locator('.cash-gap-full');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(compact.getByText('Уточни поступления (1)', {exact:true})).toBeVisible();
    await expect(compact).toContainText('Даже без трат');
    await expect(full).toBeHidden();
    await card.locator('[data-a=cashGapToggle]').click();
    await expect(compact).toBeHidden();
    await expect(full).toBeVisible();
    await expect(full.getByText('Даже при нулевом дневном лимите', {exact:false})).toBeVisible();
    await expect(full.getByText('Уточни поступления (1): они не учтены в прогнозе.', {exact:true})).toBeVisible();
    const cardRubles=await card.evaluate(el=>el.textContent.match(/\d[^\S\r\n]₽/g)||[]);
    expect(cardRubles.length).toBeGreaterThan(0);
    expect(cardRubles.every(value=>value.endsWith('\u00a0₽'))).toBeTruthy();
    await expect(card.getByRole('button',{name:'Применить лимит'})).toHaveCount(0);
    await card.getByRole('button',{name:'Как посчитано'}).click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.locator('details.cash-gap-break')).toHaveCount(3);
  await expect(dialog.locator('details[open]')).toHaveCount(0);
    const amounts=await dialog.locator('.cash-gap-explain-amount').allTextContents();
    expect(amounts).toHaveLength(4);
    expect(amounts.every(value=>value.endsWith('\u00a0₽'))).toBeTruthy();
    expect(f.walk.at[f.rec?f.rec.until:f.walk.minDate]).toBeLessThan(0);
    await expect(dialog.locator('.cash-gap-explain-block').filter({hasText:'Не хватит'}).locator('.cash-gap-explain-value > span')).toHaveText('= −');
    await expect(dialog).not.toContainText('Даже если в конце плюс');
    await expect(dialog.getByText('Не учтено:',{exact:true})).toBeVisible();
    await expect(dialog).toContainText(await page.evaluate(()=>window.__CG.money(window.__CG.forecast().uncertain[0].amt)));
    await expect(dialog).toContainText('Подработка с очень длинным названием');
    await expect(dialog.getByText('Обязательный платёж с очень длинным названием',{exact:false}).first()).toBeHidden();
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await dialog.getByRole('button',{name:'Закрыть'}).click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  });
}

test('Как посчитано: повторно не считает; snapshot обновляется при синхронизации, смене даты и reload', async ({page}) => {
  test.setTimeout(120000);
  const history=Array.from({length:1200},(_,i)=>({id:'perf-'+i,type:'e',date:'2026-'+String(1+Math.floor(i/120)).padStart(2,'0')+'-'+String(1+i%28).padStart(2,'0'),amt:10,acc:'main',cat:'other',note:'Трата'}));
  const state=baseState({
    accounts:[{id:'main',name:'Карта',type:'main',start:37000},{id:'save',name:'Отпуск',type:'save',start:0}],
    recur:[{id:'rent',name:'Аренда',amt:20000,day:15,cat:'rent'}],rules:[],
    entries:[...baseState().entries,...history],
  });
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await openApp(page,state);
  await page.evaluate(()=>window.__CG.resetCounts());
  await openPlan(page);
  const counts=await page.evaluate(()=>window.__CG.counts());
  expect(counts.forecast).toBeGreaterThanOrEqual(1);
  expect(counts.collect).toBe(counts.forecast);
  expect(counts.ordinary).toBe(counts.forecast);
  const card=page.getByRole('region',{name:'Хватит ли денег'});
  const dialog=page.getByRole('dialog');
  const openWithoutRecompute=async()=>{
    const measured=await page.evaluate(()=>{
      const before=window.__CG.counts(),started=performance.now();
      document.querySelector('.cash-gap [data-a=cashGapExplain]').click();
      return {before,after:window.__CG.counts(),ms:performance.now()-started};
    });
    expect(measured.after).toEqual(measured.before);
    await expect(dialog.getByRole('heading',{name:'Как посчитано'})).toBeVisible();
    console.log('cash-gap open at 4x slowdown: '+measured.ms.toFixed(1)+' ms');
  };
  for(let i=0;i<2;i++){
    await openWithoutRecompute();
    await dialog.getByRole('button',{name:'Закрыть'}).click();
  }
  const oldBalance=await page.evaluate(()=>window.__CG.bal());
  const old=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  old.accounts[0].start+=11111;
  await page.evaluate(raw=>window.__CG.adopt(raw),old);
  const afterSync=await page.evaluate(()=>window.__CG.counts());
  expect(afterSync.forecast).toBeGreaterThan(counts.forecast);
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(oldBalance+11111);
  const freshBalance=await page.evaluate(()=>window.__CG.money(window.__CG.bal()));
  await openWithoutRecompute();
  await expect(dialog.locator('.cash-gap-explain-amount').first()).toHaveText(freshBalance);
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await card.getByRole('button',{name:'Как посчитано'}).click();
  expect(await page.evaluate(()=>window.__CG.date())).toBe('2026-12-31');
  await expect(dialog.locator('.cash-gap-explain > p.fine').first()).toHaveText(/^До /);
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  await page.reload();
  await page.waitForFunction(()=>window.__CG);
  await openPlan(page);
  await openWithoutRecompute();
  await expect(dialog.locator('.cash-gap-explain-amount').first()).toHaveText(freshBalance);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
});
test('просроченный рубль: в объяснении есть конкретная выплата, дата и сумма', async ({page})=>{
  await openApp(page,isolated({simple:false,planFrom:'2026-11-01',incomes:[{id:'late-ruble',name:'ОТП · аванс',amt:1978,day:20,scheduled:'2026-11-20',sourceYM:'2026-11',acc:'main'}],entries:[{id:'partial',type:'i',amt:1977,date:'2026-11-20',acc:'main',iid:'late-ruble',payYm:'2026-11',cat:'salary'}]}));
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.uncertain).toHaveLength(1);
  expect(f.uncertain[0].amt).toBe(1);
  await openPlan(page);
  await page.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('ОТП · аванс · 20 ноября · 1 ₽');
  await expect(dialog).toContainText('Уточни в Доходах');
  await expect(dialog.getByRole('button',{name:'Остаток не ожидаю'})).toHaveCount(1);
});

test('остаток частичной выплаты закрывается без денег и обратим: баланс, записи, sync/reload', async ({page})=>{
  const state=isolated({
    simple:false,planFrom:'2026-11-01',
    accounts:[{id:'main',name:'Карта',type:'main',start:1000},{id:'save',name:'Копилка',type:'save',start:0}],
    incomes:[
      {id:'late-ruble',name:'ОТП · аванс',amt:1978,day:20,scheduled:'2026-11-20',sourceYM:'2026-11',acc:'main'},
      {id:'other',name:'Другая выплата',amt:300,day:20,scheduled:'2026-11-20',sourceYM:'2026-11',acc:'main'},
      {id:'unreceived',name:'Не поступила',amt:500,day:20,scheduled:'2026-12-20',sourceYM:'2026-12',acc:'main'},
      {id:'future',name:'Будущая выплата',amt:1978,day:20,scheduled:'2027-01-20',sourceYM:'2027-01',acc:'main'}
    ],
    entries:[
      {id:'partial',type:'i',amt:1977,date:'2026-11-20',acc:'main',iid:'late-ruble',payYm:'2026-11',cat:'salary'},
      {id:'other-partial',type:'i',amt:299,date:'2026-11-20',acc:'main',iid:'other',payYm:'2026-11',cat:'salary'},
      {id:'distribution',type:'t',amt:1978,date:'2026-11-20',from:'main',to:'save',note:'Разложено'},
    ],
  });
  await openApp(page,state);
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.uncertain.find(e=>e.id==='late-ruble').amt).toBe(1);
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  const before=await read(),balanceBefore=await page.evaluate(()=>window.__CG.bal());
  const moneyData=raw=>raw.entries.map(({upd,cashGapFinal,...row})=>row);
  await openPlan(page);
  await page.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.locator('#ov .sheet');
  const target=dialog.locator('p').filter({hasText:'ОТП · аванс'}).locator('xpath=following-sibling::button[1]');
  await target.click();
  await page.getByRole('dialog').filter({hasText:'Больше не ждёшь остаток'}).getByRole('button',{name:'Отмена'}).click();
  expect(moneyData(await read())).toEqual(moneyData(before));
  expect((await read()).entries.find(e=>e.id==='partial').cashGapFinal).toBeFalsy();
  await target.click();
  await page.getByRole('dialog').filter({hasText:'Больше не ждёшь остаток'}).getByRole('button',{name:'Не ожидаю'}).click();
  await expect(dialog).not.toContainText('ОТП · аванс');
  const after=await read();
  expect(after.entries.find(e=>e.id==='partial').cashGapFinal).toBeTruthy();
  expect(moneyData(after)).toEqual(moneyData(before));
  expect(after.accounts).toEqual(before.accounts);
  expect(after.incomes).toEqual(before.incomes);
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(balanceBefore);
  let revised=await page.evaluate(()=>window.__CG.forecast());
  expect(revised.uncertain.some(e=>e.id==='late-ruble')).toBeFalsy();
  expect(revised.uncertain.some(e=>e.id==='other')).toBeTruthy();
  expect(revised.uncertain.some(e=>e.id==='unreceived')).toBeTruthy();
  expect(revised.walk.events.some(e=>e.id==='future')).toBeTruthy();
  await expect(dialog.getByText('Не поступила',{exact:false})).toBeVisible();
  expect(await dialog.getByRole('button',{name:'Остаток не ожидаю'}).count()).toBe(1);
  const remote=JSON.parse(JSON.stringify(before));
  remote.entries.find(e=>e.id==='partial').note='Уточнённая заметка';
  const merged=await page.evaluate(([b,l,r])=>window.__CG.merge(b,l,r),[before,after,remote]);
  expect(merged.entries.find(e=>e.id==='partial').cashGapFinal).toEqual(after.entries.find(e=>e.id==='partial').cashGapFinal);
  await page.getByRole('button',{name:'Отменить',exact:true}).click();
  await expect(dialog).toContainText('ОТП · аванс');
  expect((await read()).entries.find(e=>e.id==='partial').cashGapFinal).toBeNull();
  await target.click();
  await page.getByRole('dialog').filter({hasText:'Больше не ждёшь остаток'}).getByRole('button',{name:'Не ожидаю'}).click();
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  await page.reload();await page.waitForFunction(()=>window.__CG);
  revised=await page.evaluate(()=>window.__CG.forecast());
  expect(revised.uncertain.some(e=>e.id==='late-ruble')).toBeFalsy();
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(balanceBefore);
  const edited=await read();
  edited.entries.find(e=>e.id==='partial').amt=1976;
  await page.evaluate(raw=>window.__CG.adopt(raw),edited);
  expect((await page.evaluate(()=>window.__CG.forecast())).uncertain.find(e=>e.id==='late-ruble').amt).toBe(2);
});

test('пересчёт активного лимита после перевода из копилки: безопасное повышение, отмена и обычный план',async({page})=>{
  const today='2026-12-30',until='2027-01-15';
  const state=isolated({
    simple:false,dayLimit:1000,rare:[],
    dayLimitTemp:{v:100,from:today,until,ordinary:1000},
    accounts:[{id:'main',name:'Карта',type:'main',start:2000},{id:'save',name:'Копилка',type:'save',start:20000}],
    entries:[{id:'food',type:'e',amt:200,date:today,cat:'food',acc:'main',note:'Покупка'}],
    planDayHistory:{'2026-12-29':777},
  });
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  const noTemp=raw=>JSON.stringify({entries:raw.entries,accounts:raw.accounts,rules:raw.rules,recur:raw.recur,incomes:raw.incomes,dayLimit:raw.dayLimit,history:raw.planDayHistory['2026-12-29']});
  await openApp(page,state,{width:320});
  await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'});
  const recalc=card.getByRole('button',{name:'Пересчитать лимит'});
  const transfer=async(id,amt)=>{
    const raw=await read();
    raw.entries.push({id,type:'t',amt,date:today,from:'save',to:'main',note:'Из копилки'});
    await page.evaluate(r=>window.__CG.adopt(r),raw);
  };
  await transfer('transfer-1',6000);
  expect(await page.evaluate(()=>window.__CG.forecast().gap)).toBeFalsy();
  await expect(recalc).toBeVisible();
  const before=await read(),balanceBefore=await page.evaluate(()=>window.__CG.bal());
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.status).toBe('change');expect(p.limit).toBe(470);expect(p.until).toBe(until);
  expect(await page.evaluate(p=>window.__CG.testLimit(p.limit,p.until,p.until),p)).toBeGreaterThanOrEqual(-0.5);
  expect(await page.evaluate(p=>window.__CG.testLimit(p.limit+1,p.until,p.until),p)).toBeLessThan(-0.5);
  await recalc.click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Сейчас: 100 ₽');
  await expect(dialog).toContainText('Новая безопасная сумма: 470 ₽');
  expect(await dialog.evaluate(el=>el.textContent.includes('470\u00a0₽'))).toBeTruthy();
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect((await read()).dayLimitTemp).toEqual(before.dayLimitTemp);
  await recalc.click();
  await dialog.getByRole('button',{name:'Применить',exact:true}).click();
  await expect(card).toContainText('470 ₽');
  const raised=await read();
  expect(raised.dayLimitTemp.v).toBe(470);expect(raised.dayLimitTemp.until).toBe(until);
  expect(noTemp(raised)).toBe(noTemp(before));
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(balanceBefore);
  await page.reload();await page.waitForFunction(()=>window.__CG);
  await openPlan(page);await expect(card).toContainText('470 ₽');
  await recalc.click();await expect(page.getByRole('status')).toContainText('Лимит не изменился');
  await transfer('transfer-2',10000);
  const restoreBefore=await read(),restoreBalance=await page.evaluate(()=>window.__CG.bal());
  const p2=await page.evaluate(()=>window.__CG.recalc());
  expect(p2.status).toBe('restore');expect(p2.limit).toBe(1000);
  await recalc.click();await expect(dialog).toContainText('Обычный план на сегодня: 1 000 ₽');
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect((await read()).dayLimitTemp.v).toBe(470);
  await recalc.click();await dialog.getByRole('button',{name:'Вернуть обычный'}).click();
  await expect(recalc).toHaveCount(0);
  const restored=await read();expect(restored.dayLimitTemp).toBeFalsy();
  expect(noTemp(restored)).toBe(noTemp(restoreBefore));
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(restoreBalance);
  expect(restored.dayLimit).toBe(1000);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
test('нехватка после срока не продлевает текущий лимит и не запрещает восстановить обычный',async({page})=>{
  const today='2026-12-30',until='2027-01-02';
  const state=isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:20000}],
    dayLimitTemp:{v:700,from:today,until,ordinary:1000}});
  await openApp(page,state);
  await openPlan(page);
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.status).toBe('restore');expect(p.end).toBe(until);expect(p.limit).toBe(1000);
  expect(p.later.need).toBeGreaterThan(0);
  const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card).toContainText('После временного лимита');
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('До 2 января включительно');
  await expect(dialog).toContainText('Это отдельный период');
  await expect(dialog).not.toContainText('Срок надо продлить');
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  let raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(raw.dayLimitTemp).toEqual(state.dayLimitTemp);
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await dialog.getByRole('button',{name:'Вернуть обычный'}).click();
  raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(raw.dayLimitTemp).toBeFalsy();expect(raw.dayLimit).toBe(1000);
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(20000);
});
test('пересчёт: 0 — безопасный действительный лимит, дефицит и истечение не обещают прибавку',async({page})=>{
  const state=isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:0}],
    dayLimitTemp:{v:500,from:'2026-12-30',until:'2027-02-28',ordinary:1000}});
  await openApp(page,state);
  await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),recalc=card.getByRole('button',{name:'Пересчитать лимит'}),dialog=page.getByRole('dialog');
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.status).toBe('change');expect(p.limit).toBe(0);
  await recalc.click();await expect(dialog).toContainText('Новая безопасная сумма: 0 ₽');
  await dialog.getByRole('button',{name:'Применить',exact:true}).click();
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  const zero=await read();expect(zero.dayLimitTemp.v).toBe(0);
  const changed=await read();changed.recur=[{id:'bill',name:'Платёж',amt:1000,day:30,cat:'other',acc:'main'}];
  await page.evaluate(r=>window.__CG.adopt(r),changed);
  const p2=await page.evaluate(()=>window.__CG.recalc());expect(p2.status).toBe('hard');expect(p2.deficit).toBeGreaterThan(0);
  await recalc.click();await expect(dialog).toContainText('Безопасного лимита нет');
  await expect(dialog.getByRole('button',{name:'Применить',exact:true})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Понятно'}).click();
  expect((await read()).dayLimitTemp.v).toBe(0);
  await page.clock.setFixedTime(new Date('2027-03-01T12:00:00'));await page.reload();await page.waitForFunction(()=>window.__CG);
  await openPlan(page);await expect(recalc).toHaveCount(0);
  expect((await read()).dayLimitTemp).toBeFalsy();
});
test('пересчёт не считает неподтверждённый доход и отказывается при неизвестном курсе',async({page})=>{
  const state=isolated({simple:false,dayLimit:1000,rare:[],planFrom:'2026-11-01',accounts:[{id:'main',name:'Карта',type:'main',start:10000}],
    dayLimitTemp:{v:100,from:'2026-12-30',until:'2027-02-28',ordinary:1000},
    incomes:[{id:'late',name:'Неподтверждённый доход',amt:100000,day:20,scheduled:'2026-12-20',sourceYM:'2026-12',acc:'main'}]});
  await openApp(page,state);await openPlan(page);
  const recalc=page.getByRole('button',{name:'Пересчитать лимит'});
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.status).not.toBe('restore');expect(p.uncertain).toBe(1);
  // No unsupported increase: hypothetical limit must be safe excluding this past income.
  if(p.status==='change')expect(await page.evaluate(p=>window.__CG.testLimit(p.limit,p.until,p.until),p)).toBeGreaterThanOrEqual(-0.5);
  const raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  raw.recur=[{id:'fx',name:'Валютный платёж',amt:100,day:15,cur:'EUR',cat:'other',acc:'main'}];
  await page.evaluate(r=>window.__CG.adopt(r),raw);
  // All supported currencies have a built-in rough estimate; explicitly simulate
  // the otherwise guarded missing-rate case without changing production rates.
  expect(await page.evaluate(()=>window.__CG.missingRate('EUR'))).toBeTruthy();
  expect((await page.evaluate(()=>window.__CG.recalc())).status).toBe('fx');
  await recalc.click();
  await expect(page.getByRole('status')).toContainText('Нет курса валюты');
  expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')))).dayLimitTemp.v).toBe(100);
});

test('полный режим: динамический обычный лимит выше месячного — не снимаем безопасный временный',async({page})=>{
  const today='2026-12-30',until='2027-01-15';
  await openApp(page,isolated({simple:false,rare:[],dayLimit:1000,planFrom:'2026-12-01',
    accounts:[{id:'main',name:'Карта',type:'main',start:40000}],
    dayLimitTemp:{v:100,from:today,until,ordinary:350},
    incomes:[
      {id:'dec-pay',name:'Зарплата',amt:10000,day:30,scheduled:today,sourceYM:'2026-12',acc:'main'},
      {id:'jan-pay',name:'Следующая выплата',amt:10000,day:10,scheduled:'2027-01-10',sourceYM:'2027-01',acc:'main'},
    ],
    entries:[{id:'receipt',type:'i',amt:10000,date:today,acc:'main',iid:'dec-pay',payYm:'2026-12',cat:'salary'}]
  }));
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.actualOrdinary).toBeGreaterThan(p.ordinary);
  expect(await page.evaluate(p=>window.__CG.testLimit(p.ordinary,p.end,p.end),p)).toBeGreaterThanOrEqual(-0.5);
  expect(await page.evaluate(p=>window.__CG.testLimit(p.actualOrdinary,p.end,p.end),p)).toBeLessThan(-0.5);
  expect(p.status).toBe('change');expect(p.limit).toBeLessThanOrEqual(p.ordinary);
  expect(p.until).toBe(until);
  expect(await page.evaluate(p=>window.__CG.testLimit(p.limit,p.until,p.until),p)).toBeGreaterThanOrEqual(-0.5);
  await openPlan(page);
  await page.getByRole('button',{name:'Пересчитать лимит'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('button',{name:'Вернуть обычный'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Применить',exact:true}).click();
  const raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(raw.dayLimitTemp.v).toBe(p.limit);expect(raw.dayLimitTemp.until).toBe(until);
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(50000);
});

for(const width of [320,390])test('расшифровка сумм из того же прогноза и до конца лимита '+width+'px',async({page})=>{
  const today='2026-12-30',until='2027-02-09';
  await openApp(page,baseState({
    planFrom:today,dayLimit:1200,dayLimitTemp:{from:today,until,v:600},
    accounts:[{id:'main',name:'Карта',type:'main',start:500000},{id:'save',name:'Копилка поездок',type:'save',start:10000}],
    incomes:[{id:'sal',name:'Частичная выплата',amt:10000,day:10,scheduled:'2027-01-10',sourceYM:'2027-01',acc:'main'},{id:'adv',name:'Аванс',amt:5000,day:25,scheduled:'2027-01-25',sourceYM:'2027-01',acc:'main'},{id:'later',name:'Выплата за границей периода',amt:20000,day:10,scheduled:'2027-02-10',sourceYM:'2027-02',acc:'main'}],
    recur:[{id:'phone',name:'Телефон',amt:410,day:5,cat:'other'},{id:'chat',name:'ИИ',amt:2399,day:20,cat:'other'},{id:'paid',name:'Уже оплачено',amt:700,day:15,cat:'other'},{id:'fromPot',name:'Оплата из копилки',amt:900,day:22,cat:'other',acc:'save'},{id:'skipBill',name:'Пропущенный платёж',amt:200,day:23,cat:'other'}],
    rules:[{id:'pot',name:'Поездка',amt:1000,day:25,acc:'save'},{id:'skippedPot',name:'Пропущенный взнос',amt:300,day:10,acc:'save'}],
    entries:[{id:'got',type:'i',iid:'sal',payYm:'2027-01',amt:1000,date:today,acc:'main',cat:'salary'},{id:'bill',type:'e',rid:'paid',payYm:'2027-01',amt:700,date:today,acc:'main',cat:'other'},{id:'life',type:'e',amt:100,date:today,acc:'main',cat:'food'}],
    markSkip:['r:skipBill:2027-01'],ruleZero:{'skippedPot|2027-01':1},
    payoutPrefs:{'day:25':{mode:'all',allRest:'save'}},
    carry:[{id:'carry',acc:'save',amt:500,from:'2026-12-25',toPayKey:'day:25|2027-01',toDate:'2027-01-25',note:'перенос'}]
  }),{width,clock:today});
  const f=await page.evaluate(()=>window.__CG.forecast()),cutoff=await page.evaluate(x=>window.__CG.cutoff(x),f);
  expect(f.gap).toBeFalsy();expect(cutoff).toBe(until);
  // Compare exact underlying applied rows with the existing totals, before opening anything.
  const ledger=f.walk.ledger.filter(x=>x.date>=today&&x.date<=until);
  const sum=kind=>ledger.filter(x=>x.kind===kind).reduce((n,x)=>n+Math.round(x.amt*100),0);
  const totals=f.walk.partsAt[until];
  expect(sum('bill')).toBe(321900);
  expect(sum('bill')).toBe(Math.round(totals.bills*100));
  expect(sum('save')).toBe(Math.round(totals.saves*100));
  expect(sum('life')).toBe(Math.round(totals.life*100));
  expect(ledger.some(x=>x.extra)).toBeTruthy();
  expect(ledger.some(x=>x.carry)).toBeTruthy();
  expect(ledger.some(x=>x.partial&&x.kind==='in')).toBeTruthy();
  expect(ledger.some(x=>['Оплата из копилки','Уже оплачено','Пропущенный платёж','Пропущенный взнос','Выплата за границей периода'].includes(x.name.replace(/^→\s*/,'')))).toBeFalsy();
  await openPlan(page);
  await page.getByRole('button',{name:'Как посчитано'}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.locator('.cash-gap-break[open]')).toHaveCount(0);
  await expect(dialog.locator('#cash-gap-in-details')).toBeHidden();
  const before=await page.evaluate(()=>window.__CG.snap());
  for(const kind of ['bill','save','life']){
    const detail=dialog.locator('.cash-gap-break[data-kind="'+kind+'"]');
    await detail.locator('summary').click();
    await expect(detail.locator('.cash-gap-break-body')).toBeVisible();
    const actual=await detail.locator('[data-cents]').evaluateAll(nodes=>nodes.reduce((n,e)=>n+Number(e.dataset.cents),0));
    expect(actual).toBe(sum(kind));
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    if(kind==='bill'){
      await expect(detail).toContainText('Телефон');await expect(detail).toContainText('ИИ');
      const dates=await detail.locator('[data-date]').evaluateAll(nodes=>nodes.map(e=>e.dataset.date).sort());
      expect(dates).toEqual(['2027-01-05','2027-01-20','2027-02-05']);
    }
    if(kind==='save')await expect(detail).toContainText('Копилка поездок');
    if(kind==='life')await expect(detail).toContainText('Остаток на сегодня');
    await detail.locator('summary').click();
    await expect(detail.locator('.cash-gap-break-body')).toBeHidden();
  }
  const done=await page.evaluate(()=>{
    const before=window.__CG.counts(),button=document.querySelector('[data-a=cashGapBreakIncome]');
    button.click();return {before,after:window.__CG.counts()}
  });
  expect(done.after).toEqual(done.before);
  const incomeDetails=dialog.locator('#cash-gap-in-details');
  await expect(incomeDetails).toBeVisible();
  expect(await incomeDetails.locator('[data-cents]').evaluateAll(nodes=>nodes.reduce((n,e)=>n+Number(e.dataset.cents),0))).toBe(sum('in'));
  await expect(incomeDetails).toContainText('Частичная выплата');
  await expect(incomeDetails).not.toContainText('Выплата за границей периода');
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
});

test('47 дней текущего лимита: поздняя нехватка 6867 не уменьшает ставку на 147 ₽',async({page})=>{
  const today='2026-12-25',until='2027-02-09';
  await openApp(page,isolated({simple:false,dayLimit:3800,rare:[],planFrom:today,
    accounts:[{id:'main',name:'Карта',type:'main',start:51141}],
    entries:[{id:'earlyCash',type:'i',cat:'salary',amt:57420,date:today,acc:'main',note:'Досрочный приход'},{id:'spent',type:'e',cat:'food',amt:527,date:today,acc:'main'}],
    dayLimitTemp:{v:1324,from:today,until,ordinary:3800}}),{clock:today,width:320});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.walk.start).toBe(108034);expect(f.walk.partsAt[until].life).toBe(61701);
  expect(f.gap).toBeFalsy();expect(f.later).toMatchObject({gap:true,need:6867,minDate:'2027-02-23'});
  expect(await page.evaluate(()=>window.__CG.testLimit(1177,'2027-02-09'))).toBeGreaterThanOrEqual(-0.5);
  expect(await page.evaluate(()=>window.__CG.testLimit(1178,'2027-02-09'))).toBeLessThan(-0.5);
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.status).toBe('change');expect(p.limit).toBe(2309);expect(p.until).toBe(until);
  expect(await page.evaluate(()=>window.__CG.testLimit(2309,'2027-02-09','2027-02-09'))).toBeGreaterThanOrEqual(-0.5);
  expect(await page.evaluate(()=>window.__CG.testLimit(2310,'2027-02-09','2027-02-09'))).toBeLessThan(-0.5);
  await openPlan(page);const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card.locator('.cash-gap-ok')).toContainText('до срока хватит');
  await expect(card.locator('.cash-gap-status > b')).toContainText('1 324 ₽/день до 9 фев.');
  await expect(card.locator('.cash-gap-later')).toContainText('6 867 ₽');
  await card.getByRole('button',{name:'Как посчитано'}).click();
  const sheet=page.getByRole('dialog');await expect(sheet.locator('.cash-gap-explain > p.fine').first()).toHaveText('До 9 февраля · конец временного лимита');
  await expect(sheet.locator('.cash-gap-break[data-kind=life] summary')).toContainText('61 701 ₽');
  await expect(sheet.locator('.cash-gap-later')).toContainText('6 867 ₽');
  await sheet.getByRole('button',{name:'Закрыть'}).click();
  const before=await page.evaluate(()=>window.__CG.snap());
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await expect(sheet).toContainText('2 309 ₽');
  await expect(sheet).toContainText('Это отдельный период');
  await sheet.getByRole('button',{name:'Оставить старый'}).click();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await sheet.getByRole('button',{name:'Применить',exact:true}).click();
  const raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(raw.dayLimitTemp).toMatchObject({v:2309,until});
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(108034);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('нехватка внутри текущего срока остаётся видимой в том же периоде',async({page})=>{
  const today='2026-12-30',until='2027-01-02';
  await openApp(page,isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:1600}],
    dayLimitTemp:{v:700,from:today,until,ordinary:1000}}));
  const f=await page.evaluate(()=>window.__CG.forecast());expect(f.gap).toBeTruthy();expect(f.need).toBe(1200);
  const p=await page.evaluate(()=>window.__CG.recalc());expect(p.status).toBe('change');expect(p.limit).toBe(400);expect(p.until).toBe(until);
  await openPlan(page);const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card.locator('.cash-gap-short').first()).toContainText('не хватит');
  await card.getByRole('button',{name:'Как посчитано'}).click();
  await expect(page.getByRole('dialog').locator('.cash-gap-explain > p.fine').first()).toHaveText('До 2 января · конец временного лимита');
});

for(const width of [320,390])test('ручная дата первого лимита и изменения срока без автоматического сохранения '+width+'px',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:2600}],
    entries:[{id:'used',type:'e',cat:'food',amt:400,date:today,acc:'main'}]}),{width});
  const f=await page.evaluate(()=>window.__CG.forecast());expect(f.rec).toBeTruthy();
  await openPlan(page);const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  const before=await page.evaluate(()=>window.__CG.snap());
  await card.getByRole('button',{name:'Применить лимит'}).click();
  const date=dialog.locator('#cash-gap-term-date'),yes=dialog.getByRole('button',{name:'Применить',exact:true});
  await expect(date).toHaveValue(f.rec.until);
  await expect(date).toHaveAttribute('min',today);await expect(date).toHaveAttribute('max',f.walk.end);
  await date.fill('2026-12-29');await expect(yes).toBeDisabled();
  await expect(dialog).toContainText('Выбери дату');
  await date.fill('2027-03-01');await expect(yes).toBeDisabled();
  await date.fill('2026-12-31');await expect(yes).toBeDisabled();
  await expect(dialog).toContainText('Временный лимит не нужен');
  await expect(dialog).toContainText('Это отдельный период');
  await date.fill('2027-01-01');await expect(yes).toBeEnabled();
  await expect(dialog).toContainText('866 ₽');
  await date.fill('2027-01-02');await expect(dialog).toContainText('650 ₽');
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await expect(yes).toBeInViewport();
  await dialog.getByRole('button',{name:'Отмена'}).click();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await card.getByRole('button',{name:'Применить лимит'}).click();await date.fill('2027-01-02');
  await yes.click();await expect(card).toContainText('650 ₽');
  expect((await read()).dayLimitTemp).toMatchObject({v:650,until:'2027-01-02'});
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await expect(date).toHaveValue('2027-01-02');
  await date.fill('2027-01-01');await expect(dialog).toContainText('866 ₽');
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect((await read()).dayLimitTemp).toMatchObject({v:650,until:'2027-01-02'});
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await date.fill('2027-01-03');await expect(dialog).toContainText('520 ₽');
  expect((await read()).dayLimitTemp.until).toBe('2027-01-02');
  await yes.click();expect((await read()).dayLimitTemp).toMatchObject({v:520,until:'2027-01-03'});
  await page.reload();await page.waitForFunction(()=>window.__CG);
  await openPlan(page);await expect(card).toContainText('520 ₽');
  await card.getByRole('button',{name:'Как посчитано'}).click();
  await expect(dialog.locator('.cash-gap-explain > p.fine').first()).toHaveText('До 3 января · конец временного лимита');
  await dialog.getByRole('button',{name:'Закрыть'}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('выбранный срок перепроверяется при изменении баланса и смене даты',async({page})=>{
  const today='2026-12-30',until='2027-01-02';
  await openApp(page,isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:2600}],
    dayLimitTemp:{v:650,from:today,until,ordinary:1000}}));await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await dialog.locator('input[type=date]').fill('2027-01-03');
  const updated=await read();updated.accounts[0].start=1000;
  await page.evaluate(r=>window.__CG.adopt(r),updated);
  await dialog.getByRole('button',{name:'Применить'}).click();
  await expect(dialog).toHaveCount(0);await expect(page.getByRole('status')).toContainText('Данные изменились');
  expect((await read()).dayLimitTemp.until).toBe(until);
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await dialog.locator('input[type=date]').fill('2027-01-03');
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await dialog.getByRole('button',{name:'Применить'}).click();
  await expect(dialog).toHaveCount(0);expect((await read()).dayLimitTemp.until).toBe(until);
});

test('при выбранном сроке даже ноль не покрывает обязательный платёж — нельзя применить',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:100}],
    dayLimitTemp:{v:0,from:today,until:today,ordinary:1000},recur:[{id:'bill',name:'Платёж',amt:500,day:31,cat:'other',acc:'main'}]}));await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await dialog.locator('input[type=date]').fill('2026-12-31');
  await expect(dialog).toContainText('Даже без повседневных трат');
  await expect(dialog.getByRole('button',{name:'Применить'})).toBeDisabled();
  await expect(dialog).toContainText('400 ₽');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp.until)).toBe(today);
});

test('нет курса после выбранной короткой даты: можно открыть изменение срока',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({simple:false,dayLimit:1000,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:2200}],
    dayLimitTemp:{v:300,from:today,until:'2027-01-31',ordinary:1000},
    recur:[{id:'fx',name:'Валютный платёж',amt:100,day:15,cur:'EUR',cat:'other',acc:'main'}]}));
  expect(await page.evaluate(()=>window.__CG.missingRate('EUR'))).toBeTruthy();await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  await expect(card).toContainText('нет курса валюты');
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await expect(dialog.getByRole('button',{name:'Применить'})).toBeDisabled();
  await dialog.locator('input[type=date]').fill('2027-01-02');
  await expect(dialog.getByRole('button',{name:'Применить'})).toBeEnabled();
  await expect(dialog).toContainText('550 ₽');
  await expect(dialog).toContainText('После этого срока нет курса валюты');
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).dayLimitTemp.until)).toBe('2027-01-31');
});

/* Synthetic future cycles: no user's personal amounts or records. */
const futureToday='2026-12-25',futureUntil='2027-02-09';
function futureCycles(extra={}){
  const pay=(id,amt,day,scheduled,sourceYM)=>({id,name:id,amt,day,scheduled,sourceYM:sourceYM||scheduled.slice(0,7),acc:'main'});
  const bill=(id,amt,first)=>({id,name:id,amt,day:+first.slice(8),repeat:{n:1,unit:'year',first},acc:'main',cat:'other'});
  return isolated({simple:false,rare:[],planFrom:'2027-02-01',dayLimit:3800,
    accounts:[{id:'main',name:'Карта',type:'main',start:70000},{id:'save',name:'Копилка',type:'save',start:0}],
    incomes:[pay('salary-a',10000,10,'2027-02-10'),pay('all-save',2000,15,'2027-02-15'),pay('salary-b',5000,20,'2027-02-20'),pay('tail-pay',6000,2,'2027-03-02')],
    rules:[{id:'save-a',name:'Копилка А',amt:2000,day:10,acc:'save'},{id:'save-b',name:'Копилка Б',amt:1000,day:15,acc:'save'}],
    payoutPrefs:{'day:15':{mode:'all',allRest:'rules'}},
    recur:[bill('payment-a',1000,'2027-02-12'),bill('payment-b',1000,'2027-02-21')],
    dayLimitTemp:{v:1461,from:futureToday,until:futureUntil,ordinary:3800},...extra});
}
const periodsOf=async page=>(await page.evaluate(()=>window.__CG.forecast())).later.periods.filter(p=>!p.bridge);
for(const width of [320,390])test('после лимита бюджет по полным циклам выплат, без обрезания хвоста '+width,async({page})=>{
  const st=futureCycles();
  st.incomes.unshift({id:'dec-pay',name:'Декабрьская выплата',amt:120040,day:25,scheduled:futureToday,sourceYM:'2026-12',acc:'main'});
  st.entries.push({id:'dec-paid',type:'i',cat:'salary',amt:120040,date:futureToday,acc:'main',iid:'dec-pay',payYm:'2026-12',nobal:true});
  await openApp(page,st,{clock:futureToday,width});
  const before=await page.evaluate(()=>window.__CG.snap());
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.ordinary).toBe(3800);
  expect(f.gap).toBeFalsy();expect(f.walk.partsAt[futureUntil].life).toBe(47*1461);
  expect(f.later.periods).toEqual([
    expect.objectContaining({from:'2027-02-10',until:'2027-02-19',days:10,income:12000,bills:1000,saves:4000,rate:700}),
    expect.objectContaining({from:'2027-02-20',until:'2027-03-01',days:10,income:5000,bills:1000,saves:0,rate:400}),
  ]);
  expect(f.walk.end).toBe('2027-02-23');
  expect(f.walk.partsAt['2027-02-19'].life-f.walk.partsAt[futureUntil].life).toBe(7000);
  expect(f.walk.partsAt['2027-02-23'].life-f.walk.partsAt['2027-02-19'].life).toBe(1600);
  expect(f.later.gap).toBeFalsy();
  await openPlan(page);const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card).toContainText('700 ₽/день');await expect(card).toContainText('400 ₽/день');
  await card.locator('[data-a=cashGapView][data-v=later]').click();
  await expect(card.locator('#cash-gap-later')).toBeVisible();
  await card.locator('.cash-gap-future-period').first().locator('summary').click();
  await expect(card).toContainText('Поступит 12 000 ₽');await expect(card).toContainText('копилки 4 000 ₽');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  const raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(raw.dayLimitTemp).toEqual(st.dayLimitTemp);expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await page.reload();await page.waitForFunction(()=>window.__CG);
  expect((await periodsOf(page)).map(p=>p.rate)).toEqual([700,400]);
});
test('частичная досрочная выплата и пропорциональный резерв редких трат не раздувают будущую ставку',async({page})=>{
  await openApp(page,futureCycles({entries:[{id:'partial',type:'i',cat:'salary',amt:3000,date:futureToday,acc:'main',iid:'salary-a',payYm:'2027-02'}],rare:[{id:'rare',name:'Резерв',amt:36480,cat:'other'}]}),{clock:futureToday});
  const periods=await periodsOf(page);
  expect(periods[0]).toMatchObject({income:9000,bills:1000,saves:4000,rate:300,days:10});
  expect(periods[0].rare).toBeCloseTo(1000,5);
  expect(periods[1]).toMatchObject({rate:300,days:10});
});
test('нулевой будущий бюджет и обязательный платёж показываются отдельно от срока активного лимита',async({page})=>{
  const st=futureCycles();st.accounts[0].start=47*1461;st.recur[0].amt=9000;
  await openApp(page,st,{clock:futureToday});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.gap).toBeFalsy();expect(f.later.periods[0].rate).toBe(0);
  expect(f.later).toMatchObject({gap:true,gapDate:'2027-02-12',firstNeed:1000});
  await openPlan(page);const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card).toContainText('на жизнь не остаётся');await expect(card).toContainText('1 000 ₽');
  await expect(card).not.toContainText('свободных денег хватит');
  expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')))).dayLimitTemp).toEqual(st.dayLimitTemp);
});
test('платёж утром в день зарплаты не прячется за будущим средним бюджетом',async({page})=>{
  const st=futureCycles();st.accounts[0].start=47*1461;st.recur[0].repeat.first='2027-02-10';st.recur[0].day=10;
  await openApp(page,st,{clock:futureToday});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.later.periods[0].rate).toBe(700);
  expect(f.later).toMatchObject({gap:true,gapDate:'2027-02-10',firstNeed:1000});
});
test('расчёт цикла использует реальные даты сдвинутых выплат, даже если конец лимита внутри цикла',async({page})=>{
  const st=futureCycles({rules:[],recur:[],incomes:[{id:'early',name:'Раньше',amt:11000,day:10,scheduled:'2027-02-08',sourceYM:'2027-02',acc:'main'},{id:'holiday',name:'Сдвиг',amt:11000,day:20,scheduled:'2027-02-19',sourceYM:'2027-02',acc:'main'},{id:'tail',name:'Следующая',amt:7000,day:2,scheduled:'2027-03-02',sourceYM:'2027-03',acc:'main'}]});
  await openApp(page,st,{clock:futureToday});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.later.periods[0]).toMatchObject({from:'2027-02-08',visibleFrom:'2027-02-10',until:'2027-02-18',days:11,rate:1000});
  expect(f.later.periods[1]).toMatchObject({from:'2027-02-19',until:'2027-03-01',days:11,rate:1000});
  const p=await page.evaluate(()=>window.__CG.term('2027-02-12'));
  expect(p.later.periods[0]).toMatchObject({from:'2027-02-08',visibleFrom:'2027-02-13',rate:1000});
});
test('нет курса у платежа внутри полного хвостового цикла за пределом 60 дней — его ставка неполна',async({page})=>{
  const st=futureCycles();st.recur.push({id:'fx-tail',name:'Валютный платёж',amt:100,day:28,cur:'EUR',acc:'main',repeat:{n:1,unit:'year',first:'2027-02-28'},cat:'other'});
  await openApp(page,st,{clock:futureToday});
  expect(await page.evaluate(()=>window.__CG.missingRate('EUR'))).toBeTruthy();
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.scopeFx).toBeFalsy();expect(f.later.fxGap).toBeTruthy();expect(f.later.periods[1].fxGap).toBeTruthy();
  await openPlan(page);await expect(page.getByRole('region',{name:'Хватит ли денег'}).locator('.cash-gap-later')).toContainText('нет курса валюты');
});

for(const width of [320,390])test('компактный прогноз раскрывается клавиатурой, сохраняет состояние при новом render '+width,async({page},testInfo)=>{
  const st=futureCycles();await openApp(page,st,{clock:futureToday,width});
  await openPlan(page,false);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),toggle=card.locator('[data-a=cashGapToggle]'),body=card.locator('#cash-gap-full');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(body).toBeHidden();
  await expect(toggle).toContainText('Хватит до 9 февраля · 1 461 ₽/день');
  await expect(toggle).toContainText('от 400 ₽/день');
  await expect(card.getByRole('button',{name:'Пересчитать лимит'})).toHaveCount(0);
  const compact=await card.boundingBox(),tap=await toggle.boundingBox();
  expect(tap.height).toBeGreaterThanOrEqual(44);expect(compact.height).toBeLessThan(180);
  const original=await page.evaluate(()=>window.__CG.snap()),counts=await page.evaluate(()=>window.__CG.counts());
  await toggle.focus();await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(body).toBeVisible();
  await expect(card.getByRole('button',{name:'Пересчитать лимит'})).toBeVisible();
  await expect(card.getByRole('button',{name:'Изменить срок'})).toBeVisible();
  await expect(card.getByRole('button',{name:'Как посчитано'})).toBeVisible();
  await expect(body.locator('.cash-gap-later')).toContainText('700 ₽/день');
  const expanded=await card.boundingBox();expect(expanded.height).toBeGreaterThan(compact.height);
  await toggle.evaluate(b=>b.blur());await card.evaluate(e=>e.scrollIntoView({block:'center'}));await card.screenshot({path:testInfo.outputPath('now.png')});
  expect(expanded.height).toBeLessThan(330);
  await expect(card.locator('#cash-gap-now')).toBeVisible();await expect(card.locator('#cash-gap-later')).toBeHidden();
  const later=card.locator('[data-a=cashGapView][data-v=later]'),now=card.locator('[data-a=cashGapView][data-v=now]');
  await later.click();await expect(later).toHaveAttribute('aria-pressed','true');await expect(now).toHaveAttribute('aria-pressed','false');
  await expect(card.locator('#cash-gap-later')).toBeVisible();await expect(card.locator('#cash-gap-now')).toBeHidden();
  await expect(card.getByRole('button',{name:'Пересчитать лимит'})).toHaveCount(0);
  await later.evaluate(b=>b.blur());await card.evaluate(e=>e.scrollIntoView({block:'center'}));await card.screenshot({path:testInfo.outputPath('later.png')});
  expect((await card.boundingBox()).height).toBeLessThan(360);
  await expect(card.locator('.cash-gap-future-period').first()).toBeVisible();
  expect(await later.evaluate(b=>b.getBoundingClientRect().height>=44)).toBeTruthy();
  expect(await page.evaluate(()=>window.__CG.counts())).toEqual(counts);
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(original);
  await page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('podkopka-v1'));raw.accounts[0].start+=100;window.__CG.adopt(raw)});
  await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(body).toBeVisible();
  await expect(later).toHaveAttribute('aria-pressed','true');await expect(card.locator('#cash-gap-later')).toBeVisible();
  await now.click();await expect(card.getByRole('button',{name:'Пересчитать лимит'})).toBeVisible();
  await toggle.focus();await toggle.press('Space');await expect(body).toBeHidden();
  await page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('podkopka-v1'));raw.accounts[0].start+=100;window.__CG.adopt(raw)});
  await expect(toggle).toHaveAttribute('aria-expanded','false');await expect(body).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  await page.reload();await page.waitForFunction(()=>window.__CG);await openPlan(page,false);
  await expect(body).toBeHidden();expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')))).dayLimitTemp).toEqual(st.dayLimitTemp);
});
test('свёрнутый прогноз показывает низкий и нулевой будущий бюджет, а также реальную недостачу',async({page})=>{
  const st=futureCycles();st.recur[0].amt=7600;await openApp(page,st,{clock:futureToday});
  await openPlan(page,false);
  const toggle=page.locator('[data-a=cashGapToggle]');
  await expect(toggle).toContainText('40 ₽/день');
  await expect(toggle.locator('.cash-gap-compact')).toContainText('Хватит до 9 февраля');
  await page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('podkopka-v1'));raw.recur[0].amt=9000;raw.accounts[0].start=47*1461;window.__CG.adopt(raw)});
  await expect(toggle).toContainText('0 ₽/день');await expect(toggle).toContainText('на жизнь не остаётся');await expect(toggle.locator('.cash-gap-compact')).not.toContainText('Хватит');
  await expect(toggle).toContainText('не хватит 1 000 ₽');await expect(toggle).toContainText('12 февраля');
  await page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('podkopka-v1'));raw.accounts[0].start=100;window.__CG.adopt(raw)});
  await expect(toggle).toContainText('Не хватит');await expect(toggle).toContainText('1 461 ₽/день');
  await expect(page.locator('#cash-gap-full')).toBeHidden();
});
test('свёрнутый прогноз с неточным курсом и неподтверждённым поступлением не маскирует предупреждения',async({page})=>{
  const st=futureCycles();
  st.incomes.push({id:'overdue',name:'Не отмечено',amt:1000,day:24,scheduled:'2026-12-24',sourceYM:'2026-12',acc:'main'});
  st.recur.push({id:'fx-tail',name:'Валютный платёж',amt:100,day:28,cur:'EUR',acc:'main',repeat:{n:1,unit:'year',first:'2027-02-28'},cat:'other'});
  await openApp(page,st,{clock:futureToday});
  expect(await page.evaluate(()=>window.__CG.missingRate('EUR'))).toBeTruthy();
  await openPlan(page,false);
  const toggle=page.locator('[data-a=cashGapToggle]');
  await expect(toggle).toContainText('Уточни поступления (1)');
  await expect(toggle).toContainText('После срока: нет курса валюты');
  await page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('podkopka-v1'));raw.recur.find(x=>x.id==='fx-tail').repeat.first='2027-01-28';window.__CG.adopt(raw)});
  await expect(toggle).toContainText('Нет курса валюты');await expect(toggle).toContainText('1 461 ₽/день');
  await expect(page.locator('#cash-gap-full')).toBeHidden();
});

test('Сейчас / Потом: риск остаётся на неактивной вкладке; переключение не меняет прогноз или лимит',async({page},testInfo)=>{
  const st=futureCycles();st.accounts[0].start=47*1461;st.recur[0].amt=9000;
  await openApp(page,st,{clock:futureToday,width:320});await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),later=card.locator('[data-a=cashGapView][data-v=later]'),now=card.locator('[data-a=cashGapView][data-v=now]');
  await expect(now).toHaveAttribute('aria-pressed','true');await expect(later).toBeVisible();await expect(later).toContainText('1 000 ₽');await expect(later).toContainText('12 февраля');
  const before=await page.evaluate(()=>window.__CG.snap()),counts=await page.evaluate(()=>window.__CG.counts());
  await card.evaluate(e=>e.scrollIntoView({block:'center'}));await card.screenshot({path:testInfo.outputPath('risk-now.png')});
  await later.click();await expect(card.locator('#cash-gap-later')).toBeVisible();
  await later.evaluate(e=>e.blur());await card.evaluate(e=>e.scrollIntoView({block:'center'}));await card.screenshot({path:testInfo.outputPath('risk-later.png')});
  await expect(card.locator('#cash-gap-later')).toContainText('на жизнь не остаётся');await expect(card.locator('#cash-gap-later')).toContainText('12 февраля');
  await expect(card.locator('.cash-gap-future-period').first().locator('summary')).toBeVisible();
  await card.locator('.cash-gap-future-period').first().locator('summary').click();await expect(card.locator('.cash-gap-future-period').first().locator('.cash-gap-break-body')).toBeVisible();
  await now.click();await expect(card.locator('#cash-gap-later')).toBeHidden();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);expect(await page.evaluate(()=>window.__CG.counts())).toEqual(counts);
  await expect(card.getByRole('button',{name:'Пересчитать лимит'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});


// Synthetic June profile: the ordinary monthly budget is not the cash-flow
// ceiling of an already selected temporary period.
function activeAboveMonthly(rate=1000, extra={}){
  const today='2027-06-02',until='2027-06-07';
  return isolated({simple:false,rare:[],planFrom:today,dayLimit:100,
    accounts:[{id:'main',name:'Карта',type:'main',start:3200}],
    incomes:[{id:'pay',name:'Выплата',amt:4000,day:4,scheduled:'2027-06-04',sourceYM:'2027-06',acc:'main'}],
    recur:[{id:'bill',name:'Платёж',amt:600,day:6,acc:'main',cat:'other'}],
    entries:[{id:'spent',type:'e',amt:200,date:today,acc:'main',cat:'food'}],
    dayLimitTemp:{v:rate,from:today,until,ordinary:100},...extra});
}
test('выше месячного плана: безопасный действующий лимит сохраняется и при изменении срока',async({page})=>{
  const st=activeAboveMonthly();
  await openApp(page,st,{clock:'2027-06-02'});
  await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  const before=await page.evaluate(()=>window.__CG.snap());
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(p.ordinary).toBe(100);
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(3000);
  // 3000 + 4000 - 600 - (6*1000 - 200) = 600.
  expect(await page.evaluate(()=>window.__CG.testLimit(1000,'2027-06-07','2027-06-07'))).toBe(600);
  expect(p).toMatchObject({status:'same',limit:1000,until:'2027-06-07'});
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await expect(page.getByRole('status')).toContainText('Текущий лимит безопасен по прогнозу');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await card.getByRole('button',{name:'Изменить срок'}).click();
  const date=dialog.locator('input[type=date]'),yes=dialog.getByRole('button',{name:'Применить',exact:true});
  await expect(yes).toBeDisabled();
  await date.fill('2027-06-06');
  await expect(dialog).toContainText('1 000 ₽');
  await expect(yes).toBeEnabled();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await card.getByRole('button',{name:'Изменить срок'}).click();
  await date.fill('2027-06-09');
  // 8 days: (3000+4000-600+200)/8 = 825.
  await expect(dialog).toContainText('825 ₽');
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await yes.click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(saved.dayLimitTemp).toMatchObject({v:825,until:'2027-06-09'});
  const after=await page.evaluate(()=>JSON.parse(window.__CG.snap()));
  const old=JSON.parse(before);delete old.temp;delete after.temp;
  expect(after).toEqual(old);
});
test('выше месячного плана: действительный дефицит снижает лимит только до безопасной суммы',async({page})=>{
  await openApp(page,activeAboveMonthly(1400),{clock:'2027-06-02'});
  const before=await page.evaluate(()=>window.__CG.snap());
  const p=await page.evaluate(()=>window.__CG.recalc());
  expect(await page.evaluate(()=>window.__CG.testLimit(1400,'2027-06-07','2027-06-07'))).toBeLessThan(0);
  // (3000+4000-600+200)/6 = 1100. Before the payout, two days
  // consume only 2000, so no earlier cash gap limits this number.
  expect(p).toMatchObject({status:'change',limit:1100,until:'2027-06-07'});
  expect(p.limit).toBeGreaterThan(p.ordinary);
  expect(await page.evaluate(()=>window.__CG.testLimit(1100,'2027-06-07','2027-06-07'))).toBe(0);
  expect(await page.evaluate(()=>window.__CG.testLimit(1101,'2027-06-07','2027-06-07'))).toBeLessThan(-0.5);
  await openPlan(page);
  const card=page.getByRole('region',{name:'Хватит ли денег'}),dialog=page.getByRole('dialog');
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await expect(dialog).toContainText('1 100 ₽');
  await dialog.getByRole('button',{name:'Оставить старый'}).click();
  expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  await card.getByRole('button',{name:'Пересчитать лимит'}).click();
  await dialog.getByRole('button',{name:'Применить',exact:true}).click();
  const after=await page.evaluate(()=>JSON.parse(window.__CG.snap()));
  expect(after.temp).toMatchObject({v:1100,until:'2027-06-07'});
  const old=JSON.parse(before);delete old.temp;delete after.temp;
  expect(after).toEqual(old);
});

for(const [currency,bill,need] of [['EUR',10.49,0.49],['EUR',10.50,0.50],['EUR',10.51,0.51],['RUB',10.01,0.01]]){
  test('minor-unit cash shortfall '+currency+' '+need+' is a real deficit in forecast, detail and proposal',async({page})=>{
    const today='2026-12-30';
    await openApp(page,isolated({cur:currency,simple:false,rare:[],dayLimit:0,
      accounts:[{id:'main',name:'Карта',type:'main',start:10,cur:currency}],
      recur:[{id:'bill',name:'Платёж',amt:bill,day:30,cat:'other',acc:'main',cur:currency}],
      dayLimitTemp:{v:0,from:today,until:today,ordinary:0}}),{clock:today,width:390});
    const before=await page.evaluate(()=>window.__CG.snap());
    const f=await page.evaluate(()=>window.__CG.forecast());
    expect(f).toMatchObject({gap:true,need,firstNeed:need,gapDate:today,scopeEnd:today});
    expect(f.walk.at[today]).toBe(-need);
    expect(await page.evaluate(()=>window.__CG.recalc())).toMatchObject({status:'hard',deficit:need,date:today});
    expect(await page.evaluate(d=>window.__CG.term(d),today)).toMatchObject({status:'hard',deficit:need});
    await openPlan(page);
    const card=page.getByRole('region',{name:'Хватит ли денег'}),amount=need.toFixed(2).replace('.',',')+' '+(currency==='EUR'?'€':'₽');
    await expect(card.locator('.cash-gap-short').first()).toContainText(amount);
    await expect(card.locator('.cash-gap-ok')).toHaveCount(0);
    await card.getByRole('button',{name:'Как посчитано'}).click();
    await expect(page.getByRole('dialog')).toContainText(amount);
    await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click();
    await card.getByRole('button',{name:'Пересчитать лимит'}).click();
    await expect(page.getByRole('dialog')).toContainText(amount);
    await expect(page.getByRole('dialog').getByRole('button',{name:'Понятно'})).toBeVisible();
    expect(await page.evaluate(()=>window.__CG.snap())).toBe(before);
  });
}
test('exact cent balance is solvent despite floating point tail',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({cur:'EUR',simple:false,rare:[],dayLimit:0,
    accounts:[{id:'main',name:'Карта',type:'main',start:0.30,cur:'EUR'}],
    recur:[{id:'a',name:'A',amt:0.10,day:30,cat:'other',acc:'main',cur:'EUR'},{id:'b',name:'B',amt:0.20,day:30,cat:'other',acc:'main',cur:'EUR'}],
    dayLimitTemp:{v:0,from:today,until:today,ordinary:0}}),{clock:today});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.gap).toBe(false);expect(f.need).toBe(0);expect(Math.abs(f.walk.at[today])).toBe(0);
  expect((await page.evaluate(()=>window.__CG.recalc())).status).not.toBe('hard');
});
test('purchase forecast and assistant do not turn one kopeck shortage into zero',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({cur:'RUB',simple:false,rare:[],dayLimit:0,
    accounts:[{id:'main',name:'Карта',type:'main',start:10}],
    incomes:[{id:'sal',name:'Выплата',day:2,amt:100,scheduled:'2027-01-02',sourceYM:'2027-01',acc:'main'}],
    recur:[{id:'a',name:'Платёж',amt:9.01,day:30,cat:'other',acc:'main'}],
    dayLimitTemp:{v:0,from:today,until:'2027-01-01',ordinary:0}}),{clock:today});
  const outlook=await page.evaluate(()=>window.__CG.outlook(1));
  expect(outlook).toMatchObject({ok:true,gap:true,need:0.01,needText:'0,01 ₽'});
  const answer=await page.evaluate(()=>window.__CG.ask('Могу купить за 1 ₽?'));
  expect(answer.reasons).toContain('forecast-gap');
  expect(answer.text).toContain('не хватит 0,01 ₽');
});
test('ordinary forecast without temp limit still reports a half-euro deficit exactly',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({cur:'EUR',simple:false,rare:[],dayLimit:0,
    accounts:[{id:'main',name:'Карта',type:'main',start:10,cur:'EUR'}],
    recur:[{id:'a',name:'Платёж',amt:10.50,day:30,cat:'other',acc:'main',cur:'EUR',repeat:{n:1,unit:'year',first:today}}]}),{clock:today});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f).toMatchObject({gap:true,need:0.50,firstNeed:0.50,gapDate:today});
  await openPlan(page);
  await expect(page.getByRole('region',{name:'Хватит ли денег'}).locator('.cash-gap-short').first()).toContainText('0,50 €');
});
test('combined purchase forecast keeps the first and maximum minor-unit deficits on their own dates',async({page})=>{
  const today='2026-12-30';
  await openApp(page,isolated({cur:'RUB',simple:false,rare:[],dayLimit:0,
    accounts:[{id:'main',name:'Карта',type:'main',start:10}],
    incomes:[{id:'sal',name:'Выплата',day:2,amt:100,scheduled:'2027-01-02',sourceYM:'2027-01',acc:'main'}],
    recur:[{id:'a',name:'Платёж',amt:9.01,day:30,cat:'other',acc:'main'},
      {id:'b',name:'Платёж 2',amt:0.02,day:31,cat:'other',acc:'main'}],
    dayLimitTemp:{v:0,from:today,until:'2027-01-01',ordinary:0}}),{clock:today});
  const outlook=await page.evaluate(()=>window.__CG.outlook(1));
  expect(outlook).toMatchObject({ok:true,gap:true,gapDate:today,minDate:'2026-12-31',firstNeed:0.01,need:0.03,firstNeedText:'0,01 ₽',needText:'0,03 ₽'});
  const answer=await page.evaluate(()=>window.__CG.ask('Могу купить за 1 ₽?'));
  expect(answer.amounts).toMatchObject({firstNeed:0.01,need:0.03});
  expect(answer.text).toContain('не хватит 0,01 ₽ (30 декабря)');
  expect(answer.text).toContain('Максимальная нехватка 0,03 ₽ (31 декабря)');
  const chat=await page.evaluate(a=>{const el=document.createElement('div');el.innerHTML=window.__CG.chatOutlook(a);return el.textContent.replace(/\u00a0/g,' ')},answer);
  expect(chat.replace(/\u00a0/g,' ')).toContain('не хватит 0,01 ₽ (30 декабря)');
  expect(chat.replace(/\u00a0/g,' ')).toContain('Максимальная нехватка 0,03 ₽ (31 декабря)');
});

test('safe temporary plan: overdue partial payout shows exact source/date/remainder, confirms, cancels and undoes directly on card',async({page})=>{
  const long='Очень длинное название источника выплат, который не помещался в карточку';
  const state=isolated({
    simple:false,dayLimit:500,planFrom:'2026-12-01',rare:[],
    dayLimitTemp:{v:500,from:'2026-12-30',until:'2027-01-15',ordinary:500},
    accounts:[{id:'main',name:'Карта',type:'main',start:100000}],
    incomes:[
      {id:'late',name:long,amt:2472,day:29,scheduled:'2026-12-29',sourceYM:'2026-12',acc:'main'},
      {id:'late2',name:'Другая частичная',amt:300,day:30,scheduled:'2026-12-30',sourceYM:'2026-12',acc:'main'},
      {id:'none',name:'Целиком не поступила',amt:90,day:31,scheduled:'2026-12-31',sourceYM:'2026-12',acc:'main'}
    ],
    entries:[
      {id:'got',type:'i',amt:1612,date:'2026-12-29',acc:'main',iid:'late',payYm:'2026-12',cat:'salary'},
      {id:'got2',type:'i',amt:200,date:'2026-12-30',acc:'main',iid:'late2',payYm:'2026-12',cat:'salary'}
    ]
  });
  await openApp(page,state,{clock:'2027-01-02',width:320});
  const f=await page.evaluate(()=>window.__CG.forecast());
  expect(f.gap).toBeFalsy();expect(f.temp.v).toBe(500);
  expect(f.uncertain.find(e=>e.id==='late').amt).toBe(860);
  await openPlan(page,false);
  const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card.locator('.cash-gap-compact')).toContainText(long);
  await expect(card.locator('.cash-gap-compact')).toContainText('29 декабря 2026');
  await expect(card.locator('.cash-gap-compact')).toContainText('860 ₽');
  await card.locator('[data-a=cashGapToggle]').click();
  const panel=card.locator('.cash-gap-uncertain'),row=panel.locator('.cash-gap-uncertain-row').filter({hasText:long});
  await expect(row).toBeVisible();await expect(row).toContainText('Остаток частичной выплаты');
  expect(await row.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
  await panel.locator('summary').click();
  const none=panel.locator('.cash-gap-uncertain-row').filter({hasText:'Целиком не поступила'});
  await expect(none).toBeVisible();await expect(none.getByRole('button',{name:'Остаток не ожидаю'})).toHaveCount(0);
  await expect(none.getByRole('button',{name:'Уточнить в доходах'})).toBeVisible();
  await none.getByRole('button',{name:'Уточнить в доходах'}).click();
  const payment=page.locator('#ov .income-detail-sheet');
  await expect(payment).toContainText('Целиком не поступила');
  await expect(payment).toContainText('90 ₽');
  await payment.getByRole('button',{name:'Закрыть список выплат'}).click();
  expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
  const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  const before=await current(),balance=await page.evaluate(()=>window.__CG.bal());
  await row.getByRole('button',{name:'Остаток не ожидаю'}).click();
  let confirm=page.getByRole('dialog').filter({hasText:'Больше не ждёшь остаток'});
  await expect(confirm).toContainText('860 ₽');
  await confirm.getByRole('button',{name:'Отмена'}).click();
  expect((await current()).entries.find(e=>e.id==='got').cashGapFinal).toBeFalsy();
  await row.getByRole('button',{name:'Остаток не ожидаю'}).click();
  await confirm.getByRole('button',{name:'Не ожидаю'}).click();
  await expect(panel).not.toContainText(long);
  expect((await current()).entries.find(e=>e.id==='got').cashGapFinal).toBeTruthy();
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(balance);
  expect((await current()).dayLimitTemp).toEqual(before.dayLimitTemp);
  expect((await page.evaluate(()=>window.__CG.forecast())).uncertain.find(e=>e.id==='late')).toBeFalsy();
  await page.getByRole('button',{name:'Отменить',exact:true}).click();
  await expect(panel).toContainText(long);
  expect((await current()).entries.find(e=>e.id==='got').cashGapFinal).toBeNull();
  expect(await page.evaluate(()=>window.__CG.bal())).toBe(balance);
  expect((await current()).dayLimitTemp).toEqual(before.dayLimitTemp);
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.demo=true;window.__CG.adopt(s)});
  await expect(page.locator('[data-a=cashGapFinal]')).toHaveCount(0);
  await expect(page.locator('.cash-gap-uncertain [data-a=planNavigate]')).toHaveCount(0);
});

for(const first of ['A','B'])test('cloud cancellation survives stale shadow, independent offline spend and new device: '+first+' syncs first',async({browser})=>{
  const today='2027-03-15',temp={from:today,until:'2027-03-18',ordinary:1000,v:700};
  const seed=isolated({simple:false,dayLimit:1000,dayLimitTemp:temp,planFrom:today,rare:[],accounts:[{id:'main',name:'Карта',type:'main',start:20000}]});
  const contexts=[],store={},read=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  let version=0,brokenShadow=false;
  async function device(id,state){
    const c=await browser.newContext({serviceWorkers:'block'});contexts.push(c);const page=await c.newPage();
    await page.exposeFunction('mockDisk',(op,key,payload)=>{
      if(op==='meta')return {modified:'m'+version};
      if(op==='main')return store.main;
      if(op==='list')return Object.keys(store).filter(k=>k!=='main');
      if(op==='get'){if(brokenShadow)throw Error('offline shadow');return store[key]}
      if(op==='put'){store[key]=payload;if(key==='main')version++;return true}
      throw Error(op);
    });
    await openApp(page,state,{clock:today});
    return page;
  }
  try{
    const a=await device('A',seed),base=await read(a),b=await device('B',base);
    for(const k of ['A','B','main'])store[k]={data:structuredClone(base)};
    // Both clients make their edits offline. Confirm through the real Plan dialog.
    await b.evaluate(()=>window.__CG.peerEdit());
    await openPlan(a);await a.getByRole('button',{name:'Пересчитать лимит'}).click();
    await a.getByRole('dialog').getByRole('button',{name:'Вернуть обычный'}).click();
    expect((await read(a)).dayLimitTemp).toBeFalsy();
    for(const [id,p] of [['A',a],['B',b]])await p.evaluate(([id,base])=>window.__CG.diskInit(id,base),[id,base]);
    if(first==='B'){
      brokenShadow=true;const stopped=await b.evaluate(()=>window.__CG.syncDisk());brokenShadow=false;
      expect(stopped.st).toBe('err');expect(version).toBe(0);
    }
    for(const p of (first==='A'?[a,b,a]:[b,a,b])){
      if(first==='A'&&p===b){
        const blocked=await b.evaluate(async()=>{
          const write=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k==='podkopka-v1')throw Error('quota');return write.call(this,k,v)};
          try{return await window.__CG.syncDisk()}finally{Storage.prototype.setItem=write}
        });
        expect(blocked.st).toBe('err');expect(blocked.dirty).toBe(true);
        expect(blocked.local.dayLimitTemp.v).toBe(700);expect(blocked.local.entries.filter(e=>e.id==='B-only')).toHaveLength(1);
      }
      const r=await p.evaluate(()=>window.__CG.syncDisk());
      if(p===a)expect(r.base.dayLimitTemp).toBeFalsy();
      expect(r.st,r.msg).toBe('ok');expect(r.dirty).toBe(false);
    }
    const c=await device('C',isolated({rare:[],accounts:[{id:'a1',type:'main',name:'Основная карта',start:0}]}));
    await c.evaluate(()=>window.__CG.diskInit('C',null));
    const r=await c.evaluate(()=>window.__CG.syncDisk());
    expect(r.st,r.msg).toBe('ok');expect(r.local.dayLimitTemp).toBeFalsy();expect(r.local.entries.filter(e=>e.id==='B-only')).toHaveLength(1);
    expect(await c.evaluate(()=>window.__CG.limit())).toBe(1000);
    await c.reload();expect((await read(c)).dayLimitTemp).toBeFalsy();expect((await read(c)).entries.filter(e=>e.id==='B-only')).toHaveLength(1);
  }finally{await Promise.all(contexts.map(c=>c.close()))}
});
