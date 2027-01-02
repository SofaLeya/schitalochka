const {test,expect}=require('@playwright/test');
const KEY='podkopka-v1';
test('improved tab navigation reuses detached calculation results and never stale finances',async({page})=>{
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',dayLimit:1200,dayLimitTemp:{v:800,from:'2027-01-19',until:'2027-02-15',ordinary:1200},planFrom:'2026-03-01',planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'m',name:'Карта',type:'main',start:70000},{id:'s',name:'Копилка',type:'save',start:2000},{id:'fx',name:'Евро',type:'other',live:true,cur:'EUR',start:100}],incomes:[{id:'w',name:'Работа',day:25,amt:45000,acc:'m'}],recur:[{id:'r',name:'Связь',day:21,amt:500,acc:'m'}],rules:[{id:'z',acc:'s',amt:1000,day:25}],carry:[],skips:[],entries:Array.from({length:200},(_,i)=>({id:'e'+i,type:'e',cat:'other',amt:10,acc:'m',date:new Date(Date.UTC(2027,0,19-i)).toISOString().slice(0,10)}))};
  await page.clock.setFixedTime(new Date('2027-01-19T13:00:00+03:00'));
  await page.route(u=>!['127.0.0.1','localhost'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    expect(html).toContain(marker);
    await route.fulfill({response,body:html.replace(marker,`
      window.calls={gap:0,pending:0,events:0};
      let gap=cashGapForecast,pending=buildPendingManualPayouts,events=buildPlannedItems;
      cashGapForecast=function(){calls.gap++;return gap.apply(this,arguments)};
      buildPendingManualPayouts=function(){calls.pending++;return pending.apply(this,arguments)};
      buildPlannedItems=function(){calls.events++;return events.apply(this,arguments)};
      window.deepPerf={
        capture:()=>({f:JSON.stringify(cashGapRendered&&cashGapRendered.forecast),text:document.querySelector('#app').innerText}),
        fresh:()=>render(),
        raw:()=>JSON.stringify(S),
        receipt:()=>{S.entries.push({id:'received',iid:'w',payYm:'2027-01',date:T,type:'i',cat:'salary',amt:45000,acc:'m'});saveLocal()},
        limit:()=>{S.dayLimitTemp.v=500},
        rates:()=>{RT={base:'RUB',r:{eur:.005},date:T}},
        importCopy:async()=>{let b=JSON.parse(JSON.stringify(S));b.accounts[0].start+=9000;return applyBackup(b,{confirmed:true})}
      };
    `+marker)});
  });
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1')){localStorage.setItem('podkopka-v1',JSON.stringify(s));localStorage.setItem('sch-rates',JSON.stringify({base:'RUB',r:{eur:.01},date:'2027-01-19'}))}},seed);
  await page.goto('/index.html');
  const nav=async v=>{await page.evaluate(()=>window.calls={gap:0,pending:0,events:0});await page.locator('#tabs [data-v="'+v+'"]').click();return await page.evaluate(()=>calls)};
  const balanced=async()=>{const a=await page.evaluate(()=>deepPerf.capture());await page.evaluate(()=>deepPerf.fresh());expect(await page.evaluate(()=>deepPerf.capture())).toEqual(a)};
  const warm=async()=>{await nav('home');await nav('plan');await nav('home');return await nav('plan')};
  expect((await warm()).gap).toBe(0);expect((await nav('home')).pending).toBe(0);
  await page.evaluate(()=>deepPerf.receipt());expect((await nav('plan')).gap).toBeGreaterThan(0);await expect(page.getByRole('region',{name:'Ближайшая выплата'})).not.toContainText('25 января');await balanced();
  await nav('home');await page.evaluate(()=>deepPerf.limit());expect((await nav('plan')).gap).toBeGreaterThan(0);await balanced();
  await nav('home');await page.evaluate(()=>deepPerf.rates());expect((await nav('plan')).gap).toBeGreaterThan(0);await balanced();
  await nav('home');await page.evaluate(k=>{let s=JSON.parse(localStorage.getItem(k));s.accounts[0].start+=1200;const n=JSON.stringify(s);localStorage.setItem(k,n);window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:n}))},KEY);
  expect((await nav('plan')).gap).toBeGreaterThan(0);await balanced();
  await nav('home');await page.clock.setFixedTime(new Date('2027-01-20T13:00:00+03:00'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  expect((await nav('plan')).gap).toBeGreaterThan(0);await balanced();
  await nav('hist');expect((await nav('plan')).gap).toBeGreaterThan(0);
  await nav('home');expect(await page.evaluate(()=>deepPerf.importCopy())).toBe(true);
  await page.waitForFunction(()=>window.deepPerf);expect((await nav('plan')).gap).toBeGreaterThan(0);await balanced();
});
