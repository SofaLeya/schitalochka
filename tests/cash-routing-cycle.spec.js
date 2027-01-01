const {test,expect}=require('@playwright/test');
async function probe(page,state,date,body){
 await page.clock.setFixedTime(new Date(date+'T12:00:00'));
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
  const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
  await route.fulfill({response,body:html.replace(mark,'window.__routing = '+body.toString()+';\n'+mark)});
 });
 await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
 await page.goto('/index.html');
 return page.evaluate(()=>window.__routing());
}
const accounts=[{id:'main',type:'main',name:'Карта',start:50},{id:'save',type:'save',name:'Копилка',start:0}];
const base={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,g2L:1,nopet:true,cur:'RUB',dayLimit:100,planFrom:'2026-12-01',accounts,incomes:[],recur:[],rules:[],carry:[],skips:[],ruleZero:{},entries:[]};
const once=(id,date,amount,acc='main')=>({id,name:id,source:{kind:'other',freq:'once',amount,basis:'payment',net:true,start:date,shift:false,calendar:'none',acc,planMode:'auto'}});
const receipt=(iid,date,amt,acc='main')=>({id:'got-'+iid,type:'i',date,amt,cat:'salary',acc,iid,payYm:'2027-01'});
for(const acc of ['save','main'])test('calendar forecast keeps income destination '+acc,async({page})=>{
 const r=await probe(page,{...base,incomes:[once('pay','2027-01-17',1000,acc)],recur:[{id:'bill',name:'Платёж',amt:700,cat:'other',acc:'main',day:18,every:12,from:'2027-01'}],dayLimitTemp:{v:0,from:'2027-01-16',until:'2027-03-17'}},'2027-01-16',()=>{
  const f=cashGapForecast();return {balance:balance(),end:f.walk.at['2027-01-18'],gap:f.gap,when:f.gapDate,need:f.need,route:plannedItems(T,60).find(e=>e.kind==='in').acc,monthly:fullPlan().inc};
 });
 expect(r.balance).toBe(50);expect(r.route).toBe(acc);
 expect(r.monthly).toBe(acc==='main'?1000:0);
 expect(r.end).toBe(acc==='main'?350:-650);expect(r.gap).toBe(acc==='save');
 if(acc==='save'){expect(r.when).toBe('2027-01-18');expect(r.need).toBe(650)}
});
for(const scope of ['src:bonus','occ:bonus@2027-01#2027-01-15','day:15'])test('all-save bonus preserves previous cycle '+scope,async({page})=>{
 const incomes=[once('wage','2027-01-07',15000),once('bonus','2027-01-15',5000),once('next','2027-01-22',15000)];
 const r=await probe(page,{...base,accounts:[{...accounts[0],start:0},accounts[1]],incomes,payoutPrefs:{[scope]:{mode:'all',allRest:'save'}},entries:[receipt('wage~2027-01-07','2027-01-07',15000),receipt('bonus~2027-01-15','2027-01-15',5000),{id:'savebonus',type:'t',amt:5000,date:'2027-01-15',from:'main',to:'save'}]},'2027-01-16',()=>({c:cycleDayPlan(),balance:balance()}));
 expect(r.balance).toBe(15000);expect(r.c.start).toBe('2027-01-07');expect(r.c.next).toBe('2027-01-22');expect(r.c.v).toBe(1000);
});
test('early January receipt received in December anchors calendar cycle, without duplicate cash',async({page})=>{
 const r=await probe(page,{...base,accounts:[{...accounts[0],start:0}],incomes:[once('pay','2027-01-05',10000),once('next','2027-01-15',15000)],entries:[receipt('pay~2027-01-05','2026-12-30',10000)]},'2027-01-01',()=>{
  const f=cashGapForecast();return {c:cycleDayPlan(),limit:dayLimitNow(),bal:balance(),events:f.walk.events.filter(e=>e.kind==='in').map(e=>[e.date,e.amt])};
 });
 expect(r.bal).toBe(10000);expect(r.c.start).toBe('2026-12-30');expect(r.c.days).toBe(16);expect(r.limit).toBe(625);expect(r.events).toEqual([['2027-01-15',15000]]);
});
test('actual receipt overrides configured destination, partial remains assigned to source',async({page})=>{
 const r=await probe(page,{...base,incomes:[once('pay','2027-01-17',1000,'save')],entries:[receipt('pay~2027-01-17','2027-01-16',300,'main')],dayLimitTemp:{v:0,from:'2027-01-16',until:'2027-03-17'}},'2027-01-16',()=>{
  const f=cashGapForecast();return {balance:balance(),end:f.walk.endBal,monthly:fullPlan().inc,events:f.walk.events.filter(e=>e.kind==='in')};
 });
 expect(r.balance).toBe(350);expect(r.monthly).toBe(300);expect(r.end).toBe(350);expect(r.events).toEqual([]);
});
test('same-day sources with distinct preferences count actual life-paying portion once',async({page})=>{
 const incomes=[once('wage','2027-01-07',15000),once('bonus','2027-01-15',5000),once('life','2027-01-15',2000),once('next','2027-01-22',15000)];
 const r=await probe(page,{...base,accounts:[{...accounts[0],start:0},accounts[1]],incomes,payoutPrefs:{'src:bonus':{mode:'all',allRest:'save'}},entries:[receipt('wage~2027-01-07','2027-01-07',15000),receipt('bonus~2027-01-15','2027-01-15',5000),receipt('life~2027-01-15','2027-01-15',2000),{id:'savebonus',type:'t',amt:5000,date:'2027-01-15',from:'main',to:'save'}]},'2027-01-16',()=>({c:cycleDayPlan(),balance:balance()}));
 expect(r.balance).toBe(17000);expect(r.c.start).toBe('2027-01-15');expect(r.c.next).toBe('2027-01-22');expect(r.c.v).toBeCloseTo(17000/7,8);
});
