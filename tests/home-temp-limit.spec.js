const { test, expect } = require('@playwright/test');
const KEY='podkopka-v1';
const MARKER='})();\n/* Новая версия на сайте:';
const today='2026-12-25';
const temp=(v=1324,until='2027-02-09')=>({v,from:today,until,ordinary:2500});
function profile(extra={}){
  return {
    v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:2500,
    dayLimitTemp:temp(),planFrom:'2026-12-01',
    accounts:[{id:'main',name:'Карта',type:'main',start:9508}],
    incomes:[
      {id:'pay',name:'Зарплата',amt:50000,day:25,scheduled:today,sourceYM:'2026-12',acc:'main'},
      {id:'next',name:'Следующая выплата',amt:20000,day:10,scheduled:'2027-01-10',sourceYM:'2027-01',acc:'main'},
    ],
    recur:[{id:'bill',name:'Платёж',amt:410,day:25,cat:'other',acc:'main'}],
    rules:[],entries:[],carry:[],skips:[],ruleZero:{},
    ...extra
  };
}
async function open(page,state,day=today){
  await page.setViewportSize({width:390,height:740});
  await page.clock.setFixedTime(new Date(day+'T12:00:00'));
  await page.route(u=>! /^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text();
    if(!html.includes(MARKER))throw new Error('marker missing');
    const probe=`window.__HL={read(){var pd=S.simple?null:perDay(),spent=Math.max(0,dayNet(T).v);return {pd,spent,left:homeTodayLeft(pd,spent),tomorrow:homeTomorrowBudget(pd),lim:dayLimit(),balance:balance()}},money(v){return money(v)}};\n`;
    await route.fulfill({response,body:html.replace(MARKER,probe+MARKER)});
  });
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  await page.goto('/index.html');await page.waitForFunction(()=>window.__HL);
}
async function data(page){return page.evaluate(()=>window.__HL.read())}
async function hero(page,amount){
  const tile=page.getByRole('button',{name:/На сегодня/});
  await expect(tile.locator('b')).toHaveText(await page.evaluate(v=>window.__HL.money(v),amount));
  return tile;
}
async function details(page,amount,tomorrow){
  const tile=await hero(page,amount);
  await tile.click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.locator('[data-wallet-section=today] .wd-big')).toHaveText(await page.evaluate(v=>window.__HL.money(v),amount));
  const line=dialog.locator('[data-wallet-section=income] .wd-row').filter({hasText:/На завтра|Доступно завтра/});
  await expect(line.locator('b')).toHaveText(tomorrow==null?'Ждём доход':await page.evaluate(v=>window.__HL.money(v),tomorrow));
  await dialog.getByRole('button',{name:'Закрыть'}).click();
}
async function replaceState(page,fn){
  const raw=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  fn(raw);
  await page.evaluate(r=>localStorage.setItem('podkopka-v1',JSON.stringify(r)),raw);
  await page.reload();await page.waitForFunction(()=>window.__HL);
}
const received={id:'real-pay',type:'i',amt:50000,date:today,acc:'main',iid:'pay',payYm:'2026-12',cat:'salary'};
const purchase=(amt)=>({id:'food',type:'e',amt,date:today,cat:'food',acc:'main',note:'Покупка'});
test('Кошелёк: день ожидаемой зарплаты — доступно 9098, но временный лимит 1324',async({page})=>{
  await open(page,profile());
  const a=await data(page);
  expect(a.pd.waitingToday).toBeTruthy();expect(a.balance).toBe(9508);
  expect(a.pd.val).toBe(9098);expect(a.left).toBe(1324);expect(a.tomorrow).toBeNull();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  await details(page,1324,null);
  await page.reload();await page.waitForFunction(()=>window.__HL);
  await hero(page,1324);
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
  expect(after.entries).toEqual(before.entries);expect(after.accounts).toEqual(before.accounts);
  await replaceState(page,r=>delete r.dayLimitTemp);
  const ordinary=await data(page);expect(ordinary.pd.waitingToday).toBeTruthy();expect(ordinary.left).toBe(9098);
  await details(page,9098,null);
});
test('Лимит учитывает траты и свободные деньги; 0 — действительное ограничение',async({page})=>{
  await open(page,profile({entries:[purchase(400)]}));
  let r=await data(page);expect(r.spent).toBe(400);expect(r.left).toBe(924);await hero(page,924);
  await replaceState(page,s=>{s.accounts[0].start=600;s.entries=[]});
  r=await data(page);expect(r.pd.val).toBe(190);expect(r.left).toBe(190);await hero(page,190);
  await replaceState(page,s=>{s.accounts[0].start=9508;s.entries=[purchase(2000)]});
  r=await data(page);expect(r.left).toBe(0);await hero(page,0);
  await replaceState(page,s=>{s.entries=[];s.dayLimitTemp=temp(0)});
  r=await data(page);expect(r.pd.waitingToday).toBeTruthy();expect(r.left).toBe(0);await details(page,0,null);
});
test('После прихода зарплаты потолок остаётся сегодня и завтра; завтра после срока — обычный бюджет',async({page})=>{
  await open(page,profile({entries:[received]}));
  let r=await data(page);expect(r.pd.waitingToday).toBeFalsy();expect(r.left).toBe(1324);expect(r.tomorrow).toBe(1324);
  await details(page,1324,1324);
  await replaceState(page,s=>{s.dayLimitTemp=temp(0)});
  await details(page,0,0);
  await replaceState(page,s=>{s.dayLimitTemp=temp(1324,today)});
  r=await data(page);expect(r.left).toBe(1324);expect(r.tomorrow).toBeGreaterThan(1324);
  await details(page,1324,r.tomorrow);
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'));
  await page.reload();await page.waitForFunction(()=>window.__HL);
  expect((await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')))).dayLimitTemp).toBeFalsy();
  r=await data(page);await hero(page,r.left);
  const expired=JSON.stringify(r);
  await replaceState(page,s=>delete s.dayLimitTemp);
  expect(JSON.stringify(await data(page))).toBe(expired);
});
test('Простой режим: временный нулевой лимит не становится «не задан», обычный завтра возвращается',async({page})=>{
  await open(page,profile({simple:true,incomes:[],recur:[],dayLimitTemp:temp(0,today)}));
  const r=await data(page);expect(r.pd).toBeNull();expect(r.left).toBe(0);expect(r.tomorrow).toBe(2500);
  await details(page,0,2500);
});
