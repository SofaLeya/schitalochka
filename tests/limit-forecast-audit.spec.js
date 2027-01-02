const {test,expect}=require('@playwright/test');
const T='2026-12-31', next='2027-01-01', end='2027-01-04';
const temp=(v,from=T,until=end)=>({v,from,until});
const acct=start=>[{id:'main',name:'Карта',type:'main',start}];
async function open(page,extra){
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:100,accounts:acct(10000),planFrom:'2026-12-01',entries:[],incomes:[],recur:[],rules:[],carry:[],skips:[],ruleZero:{},...extra};
  await page.clock.setFixedTime(new Date(T+'T12:00:00'));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html$/,async r=>{
    const res=await r.fetch(),html=await res.text(),marker='})();\n/* Новая версия на сайте:';
    expect(html).toContain(marker);
    await r.fulfill({response:res,body:html.replace(marker,`window.auditLimit={
      dated:d=>[dayLimitAt(d),cashGapLimitAt(d)], chat:q=>Vupsen.ask(q),
      rec:()=>cashGapRecalcProposal(), forecast:()=>cashGapForecast(), sim:v=>vupsenPurchaseOutlook(v),
      tomorrow:()=>homeTomorrowBudget(perDay()), probeTomorrow:pd=>homeTomorrowBudget(pd), read:()=>vupsenFinanceRead()
    };\n`+marker)});});
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},seed);
  await page.goto('/index.html');await page.waitForFunction(()=>window.auditLimit);
}
for(const [name,start,ref,original,amount,need] of [
  ['unlinked',1500,700,null,400,200],['linked-today',1500,800,T,400,200],
  ['kopecks',1999.99,.01,null,400,.01],['linked-yesterday',1500,800,'2026-12-30',400,0]
])test('refund purchase: '+name,async({page})=>{
  await open(page,{mrate:{EUR:100},dayLimit:1000,dayLimitTemp:temp(1000,T,next),accounts:acct(start),incomes:[{id:'salary',name:'Зарплата',amt:10000,day:2,scheduled:'2027-01-02',sourceYM:'2027-01',acc:'main'}],
    entries:[...(original?[{id:'orig',type:'e',cat:'food',amt:100,date:original,acc:'main'}]:[]),{id:'r',type:'i',cat:'refund',for:original?'orig':'none',amt:ref,date:T,acc:'main'}]});
  const result=await page.evaluate(a=>({w:auditLimit.sim(a),answer:auditLimit.chat('Могу купить вещь за '+a+'?')}),amount);
  expect(result.w.need).toBe(need);expect(result.w.gap).toBe(need>0);
  if(name==='unlinked'){const fx=await page.evaluate(()=>auditLimit.chat('Могу купить за 4 €?'));expect(fx.amounts.purchase).toBe(400);expect(fx.amounts.need).toBe(200)}
  if(need>0){expect(result.w.gapDate).toBe(next);expect(JSON.stringify(result.answer)).toContain('не хватит')}
});
test('future start survives reload and applies only on inclusive dates',async({page})=>{
  await open(page,{simple:true,dayLimitTemp:temp(1000,next,end)});
  const values=await page.evaluate(()=>[auditLimit.read().limit,...['2026-12-31','2027-01-01','2027-01-04','2027-01-05'].map(d=>auditLimit.dated(d))]);
  expect(values).toEqual([100,[100,100],[1000,1000],[1000,1000],[100,100]]);
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText(/100\s*₽/);
  await page.clock.setFixedTime(new Date(next+'T12:00:00'));await page.reload();
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText(/1\s?000\s*₽/);
});
for(const [balance,ordinary,old,want] of [[300,0,100,60],[650,100,150,130],[649.99,100,150,129]])
test('zero-spend proof and highest safe limit: '+balance,async({page})=>{
  await open(page,{accounts:acct(balance),dayLimit:ordinary,dayLimitTemp:temp(old)});
  const r=await page.evaluate(()=>{const key='podkopka-v1',before=localStorage.getItem(key),f=auditLimit.forecast(),p=auditLimit.rec();return {hard:f.hard,best:f.rec?.limit,proposal:p.limit,unchanged:before===localStorage.getItem(key)}});
  expect(r).toEqual({hard:null,best:want,proposal:want,unchanged:true});
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();const card=page.getByRole('region',{name:'Хватит ли денег'});
  await expect(card).not.toContainText('Даже без трат');await card.locator('[data-a=cashGapToggle]').click();
  await card.locator('[data-a=cashGapExplain]:visible').first().click();await expect(page.getByRole('dialog')).toContainText(String(want));
});
test('tomorrow respects the same manual cap as the next day',async({page})=>{
  await open(page,{accounts:acct(30000),dayLimit:100});
  expect(await page.evaluate(()=>auditLimit.tomorrow())).toBe(100);
  await page.clock.setFixedTime(new Date(next+'T12:00:00'));await page.reload();
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText(/100\s*₽/);
});
test('future temporary limit must not hide an unavoidable bill before its start',async({page})=>{
  await open(page,{accounts:acct(300),dayLimit:0,dayLimitTemp:temp(100,next,end),recur:[
    {id:'yearly',name:'Обязательный платёж',amt:400,day:31,cat:'other',acc:'main',repeat:{n:1,unit:'year',first:T}}
  ]});
  const r=await page.evaluate(()=>{const f=auditLimit.forecast();return {ordinary:f.ordinary,temp:f.temp,gap:f.gapDate,first:f.firstNeed,at:f.walk.at['2026-12-31'],hard:f.hard?.deficit,hardDay:f.hard?.date,rec:f.rec}});
  expect(r).toEqual({ordinary:0,temp:null,gap:T,first:100,at:-100,hard:100,hardDay:T,rec:null});
});

test('tomorrow keeps the income cycle and payday waiting semantics',async({page})=>{
  await open(page,{dayLimit:800,accounts:acct(30000),incomes:[{id:'salary',name:'Зарплата',amt:50000,day:1,scheduled:next,sourceYM:'2027-01',acc:'main'}]});
  expect(await page.evaluate(()=>auditLimit.tomorrow())).toBeNull();
  await page.clock.setFixedTime(new Date(next+'T12:00:00'));await page.reload();
  await page.waitForFunction(()=>window.auditLimit);
  expect(await page.evaluate(()=>auditLimit.read().pd.waitingToday)).toBe(true);
});
test('synthetic redistribution with a supplied perDay stays uncapped in simple mode',async({page})=>{
  await open(page,{simple:true,dayLimit:800,accounts:acct(50000)});
  expect(await page.evaluate(()=>auditLimit.probeTomorrow({val:2500,days:10,nextIn:'2027-01-10',waitingToday:false}))).toBeCloseTo(2500*10/9,6);
});
