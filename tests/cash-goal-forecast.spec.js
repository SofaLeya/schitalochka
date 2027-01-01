const {test,expect}=require('@playwright/test');
async function open(page,state,fn){
 await page.clock.setFixedTime(new Date('2027-01-15T12:00:00'));
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
  const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
  await route.fulfill({response,body:html.replace(mark,'window.__goal = '+fn.toString()+';\n'+mark)});
 });
 await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
 await page.goto('/index.html');
 return page.evaluate(()=>window.__goal());
}
const accounts=[{id:'main',type:'main',name:'Карта',start:1150},{id:'a',type:'save',name:'Первая',start:9000,goal:10000},{id:'b',type:'save',name:'Вторая',start:0}];
const first={id:'ra',name:'Первая',acc:'a',day:20,amt:5000,stop:true};
const after={id:'rb',name:'Вторая',acc:'b',day:20,amt:10000,after:'a'};
const base={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,g2L:1,nopet:true,cur:'RUB',dayLimit:1,planFrom:'2027-01-01',accounts,incomes:[],recur:[],rules:[first],carry:[],skips:[],ruleZero:{},entries:[]};
test('goal cap applies once across 60-day walk',async({page})=>{
 const r=await open(page,base,()=>{let before=JSON.stringify(S),f=cashGapForecast();return {due:f.walk.ledger.filter(x=>x.kind==='save').map(x=>[x.date,x.amt]),gap:f.gap,end:f.walk.endBal,same:before===JSON.stringify(S)}});
 expect(r.due).toEqual([['2027-01-20',1000]]);expect(r.gap).toBe(false);expect(r.end).toBe(89);expect(r.same).toBe(true);
});
test('after-goal rule starts only on subsequent payday and false safe status disappears',async({page})=>{
 const r=await open(page,{...base,accounts:[{...accounts[0],start:4000},...accounts.slice(1)],rules:[first,after]},()=>{let f=cashGapForecast();return {due:f.walk.ledger.filter(x=>x.kind==='save').map(x=>[x.date,x.amt]),gap:f.gap,when:f.gapDate,end:f.walk.endBal}});
 expect(r.due).toEqual([['2027-01-20',1000],['2027-02-20',10000]]);expect(r.gap).toBe(true);expect(r.when).toBe('2027-02-20');expect(r.end).toBe(-7061);
});
test('multiple same-day capped rules cannot overshoot remaining goal',async({page})=>{
 const r=await open(page,{...base,rules:[{...first,amt:700},{...first,id:'r2',amt:700}]},()=>cashGapForecast().walk.ledger.filter(x=>x.kind==='save').map(x=>[x.date,x.amt]));
 expect(r).toEqual([['2027-01-20',700],['2027-01-20',300]]);
});
test('actual paycheck schedule shows same goal/dependency allocations via potUpcoming',async({page})=>{
 const inc={id:'job',name:'Зарплата',source:{kind:'other',freq:'monthly',dates:[20],amount:20000,basis:'payment',net:true,start:'2027-01-20',shift:false,calendar:'none',acc:'main',planMode:'auto'}};
 const r=await open(page,{...base,incomes:[inc],rules:[first,after]},()=>{let rows=potUpcoming('2027-03-16',undefined,undefined,true).rows;return rows.slice(0,2).map(row=>[row.date,row.manualItems.map(x=>[x.acc,x.amt])])});
 expect(r).toEqual([['2027-01-20',[['a',1000]]],['2027-02-20',[['b',10000]]]]);
});
test('pending overdue capped rule fills goal before the next month, without a second charge',async({page})=>{
 const r=await open(page,{...base,rules:[{...first,day:5}]},()=>cashGapForecast().walk.ledger.filter(x=>x.kind==='save').map(x=>[x.date,x.amt]));
 expect(r).toEqual([['2027-01-15',1000]]);
});
