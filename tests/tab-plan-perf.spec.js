const {test,expect}=require('@playwright/test');
test('wallet and plan use a fresh, shared set of calculations after a payment',async({page})=>{
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',dayLimit:1200,dayLimitTemp:{v:800,from:'2027-01-19',until:'2027-02-15',ordinary:1200},planFrom:'2026-03-01',planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'m',name:'Карта',type:'main',start:100000},{id:'s',name:'Копилка',type:'save',start:2000}],incomes:[{id:'w',name:'Работа',day:25,amt:45000,acc:'m'}],recur:[{id:'r',name:'Связь',day:21,amt:500,acc:'m'}],rules:[{id:'z',acc:'s',amt:1000,day:25}],carry:[],skips:[],entries:Array.from({length:200},(_,i)=>({id:'e'+i,type:'e',cat:'other',amt:10,acc:'m',date:new Date(Date.UTC(2027,0,19-i)).toISOString().slice(0,10)}))};
  await page.clock.setFixedTime(new Date('2027-01-19T13:00:00+03:00'));
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,`
      window.calls={months:[],events:[],wallet:[]};let overview=planOverviewData,items=plannedItems,home=viewHome;
      viewHome=function(){let start=calls.events.length;try{return home.apply(this,arguments)}finally{calls.wallet.push(calls.events.length-start)}};
      planOverviewData=function(m){calls.months.push(m);return overview.apply(this,arguments)};
      plannedItems=function(from,days){calls.events.push(from+':'+days);return items.apply(this,arguments)};
      window.receiveFixture=()=>{S.entries.push({id:'received',iid:'w',payYm:'2027-01',date:T,type:'i',cat:'salary',amt:45000,acc:'m'});saveLocal()};
    `+marker)});
  });
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},seed);
  await page.goto('/index.html');
  const nav=async v=>{await page.evaluate(()=>window.calls={months:[],events:[],wallet:[]});await page.locator('#tabs [data-v="'+v+'"]').click();return await page.evaluate(()=>calls)};
  const before=await nav('plan');expect(before.months.length).toBeGreaterThan(0);expect(new Set(before.months).size).toBe(before.months.length);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});await expect(next).toContainText('25 января');
  const wallet=await nav('home');expect(wallet.wallet.length).toBeGreaterThan(0);expect(wallet.wallet.every(n=>n===1)).toBe(true);
  await page.evaluate(()=>receiveFixture());
  const after=await nav('plan');expect(new Set(after.months).size).toBe(after.months.length);
  await expect(next).toContainText('Работа');await expect(next).not.toContainText('25 января');
  const fresh=await nav('home');expect(fresh.wallet.length).toBeGreaterThan(0);expect(fresh.wallet.every(n=>n>=1)).toBe(true);
  await expect(page.locator('.balrow .big')).toHaveText(/143\s*000\s*₽/);
});
