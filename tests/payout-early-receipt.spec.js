const {test,expect}=require('@playwright/test');
const TODAY='2026-12-29',KEY='podkopka-v1';
test.use({timezoneId:'Europe/Moscow'});
const fixture=(extra={})=>({
  v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:500,planFrom:TODAY,
  accounts:[{id:'a',type:'main',name:'Карта А',start:5000},{id:'b',type:'other',live:true,name:'Карта Б',start:2000},{id:'k',type:'save',name:'Копилка',start:0}],
  incomes:[{id:'early',name:'Зарплата А',amt:2400,day:5,scheduled:'2026-12-30',sourceYM:'2027-01',acc:'b'},
    {id:'later',name:'Зарплата Б',amt:5000,day:5,scheduled:'2026-12-30',sourceYM:'2027-01',acc:'a'}],
  rules:[{id:'r',name:'Копилка',amt:2400,day:5,acc:'k'}],
  entries:[{id:'receipt',type:'i',cat:'salary',amt:1500,date:TODAY,acc:'b',iid:'early',payYm:'2027-01'}],
  recur:[],carry:[],skips:[],ruleZero:{},payoutPrefs:{'src:early':{mode:'all',allRest:'rules',shortfallPolicy:'none'}},...extra
});
async function open(page,state,date=TODAY){
  await page.setViewportSize({width:390,height:740});
  await page.clock.setFixedTime(new Date(date+'T12:00:00+03:00'));
  await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,'window.__early={pending:()=>pendingPayouts(),key:(id,period)=>payKey(incomeRowsForPeriod(period).find(r=>r.id===id)),bal:()=>[accBal(accById("a")),accBal(accById("b")),accBal(accById("k"))]};\n'+marker)});
  });
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  await page.goto('/index.html');await page.waitForFunction(()=>window.__early);
}
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
const pending=page=>page.evaluate(()=>window.__early.pending());
const pot=async page=>{await page.locator('[data-a=tab][data-v=plan]').click();await page.getByRole('button',{name:'Копилки',exact:true}).click()};
test('досрочная фактическая выплата января: только её сумма, её карта и текущая дата перевода',async({page})=>{
  await open(page,fixture());
  const key=await page.evaluate(()=>window.__early.key('early','2027-01'));
  expect(await pending(page)).toEqual([expect.objectContaining({occ:key,day:5,ym:'2027-01',date:TODAY,from:'b',received:1500})]);
  await expect(page.locator('[data-a=planPendingOpen]')).toBeVisible();
  await pot(page);
  await page.locator('.pot-configured-pending .pending-action').click();
  await expect(page.locator('#ov .payout-sheet')).toBeVisible();
  await expect(page.locator('#po_inc')).toHaveValue('1500');
  await expect(page.locator('#po_from')).toHaveValue('b');
  await expect(page.locator('#po_title')).toContainText('29');
  const before=await stored(page);
  await page.locator('#ov [data-a=poDo]').click();
  await expect(page.locator('#ov .payout-sheet')).toHaveCount(0);
  const after=await stored(page);
  expect(after.entries.filter(e=>e.type==='i')).toEqual(before.entries.filter(e=>e.type==='i'));
  expect(after.entries.filter(e=>e.type==='t')).toEqual([expect.objectContaining({amt:1500,payYm:'2027-01',date:TODAY,payKey:key,from:'b',to:'k',rule:'r'})]);
  expect((await pending(page)).filter(p=>p.occ===key)).toHaveLength(0);
  await expect(page.locator('.pot-configured-history')).toBeVisible();
  await page.reload();await page.waitForFunction(()=>window.__early);
  expect((await pending(page)).filter(p=>p.occ===key)).toHaveLength(0);
  expect((await stored(page)).entries).toEqual(after.entries);
});
test('ожидаемая ещё не полученная выплата не превращается в готовую раскладку',async({page})=>{
  await open(page,fixture({entries:[]}));
  expect(await pending(page)).toEqual([]);
  await expect(page.locator('[data-a=planPendingOpen]')).toHaveCount(0);
});
test('Пришло из плана сразу открывает раскладку, отмена сохраняет один приход',async({page})=>{
  await open(page,fixture({entries:[]}));
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Доходы',exact:true}).click();
  await page.locator('[data-a=incMonthDetail]').click();
  await page.locator('.income-payment').filter({hasText:'Зарплата А'}).getByRole('button',{name:'Пришло',exact:true}).click();
  await expect(page.locator('.dlg .msg')).toContainText('Сколько пришло');
  await page.locator('.dlg input').fill('1500');
  await page.locator('.dlg .yes').click();
  await expect(page.locator('#ov .payout-sheet')).toBeVisible();
  await expect(page.locator('#po_inc')).toHaveValue('1500');
  await expect(page.locator('#po_from')).toHaveValue('b');
  await page.locator('#ov [data-a=close]').click();
  expect((await stored(page)).entries).toEqual([expect.objectContaining({type:'i',iid:'early',payYm:'2027-01',amt:1500,date:TODAY,acc:'b'})]);
  expect(await pending(page)).toHaveLength(1);
});
test('досрочная выплата в том же месяце не дублирует раскладку после наступления срока',async({page})=>{
  const st=fixture({
    incomes:[{id:'early',name:'Зарплата А',amt:1000,day:30,scheduled:'2026-12-30',sourceYM:'2026-12',acc:'b'}],
    rules:[{id:'r',name:'Копилка',amt:1000,day:30,acc:'k'}],
    entries:[{id:'receipt',type:'i',cat:'salary',amt:1000,date:TODAY,acc:'b',iid:'early',payYm:'2026-12'}]
  });
  await open(page,st);
  const ready=await pending(page);expect(ready).toEqual([expect.objectContaining({day:30,ym:'2026-12',date:TODAY,from:'b',received:1000})]);
  await pot(page);await page.locator('.pot-configured-pending .pending-action').click();
  await page.locator('#ov [data-a=poDo]').click();
  await expect(page.locator('#ov .payout-sheet')).toHaveCount(0);
  const after=await stored(page);expect(after.entries.filter(e=>e.type==='t')).toHaveLength(1);
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00+03:00'));
  await page.reload();await page.waitForFunction(()=>window.__early);
  expect(await pending(page)).toEqual([]);
  expect((await stored(page)).entries).toEqual(after.entries);
});
test('фактическая запись с будущей датой не даёт преждевременно распределить деньги',async({page})=>{
  const st=fixture();st.entries[0].date='2026-12-30';
  await open(page,st);expect(await pending(page)).toEqual([]);
});
test('пропуск досрочной выплаты сохраняется и не воскресает в плановый день',async({page})=>{
  await open(page,fixture());
  const ready=(await pending(page))[0];
  await pot(page);
  await page.locator('.pot-configured-pending .pending-title').click();
  await page.locator('.pot-configured-pending [data-a=skipP]').click();
  expect(await pending(page)).toEqual([]);
  const after=await stored(page);
  expect(after.entries).toHaveLength(1);
  expect(after.skips).toContain('pot:'+ready.occ);
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00+03:00'));
  await page.reload();await page.waitForFunction(()=>window.__early);
  expect(await pending(page)).toEqual([]);
});
