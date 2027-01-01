const {test,expect}=require('@playwright/test');
const T='2026-12-15',ym='2026-12',keyA='a@'+ym+'#'+T,keyB='b@'+ym+'#'+T;
const account=[{id:'main',name:'Карта',type:'main',start:0},{id:'save',name:'Цель',type:'save',start:0,goal:1000}];
const incomes=[{id:'a',name:'A',amt:400,day:15,scheduled:T,sourceYM:ym,acc:'main'},{id:'b',name:'B',amt:1000,day:15,scheduled:T,sourceYM:ym,acc:'main'}];
const entries=[{id:'a1',type:'i',amt:400,date:T,iid:'a',payYm:ym,cat:'salary',acc:'main'},{id:'b1',type:'i',amt:1000,date:T,iid:'b',payYm:ym,cat:'salary',acc:'main'},{id:'t1',type:'t',amt:400,date:T,payYm:ym,payKey:keyA,rule:'r',from:'main',to:'save'}];
const rule={id:'r',name:'Цель',amt:1000,day:15,acc:'save',stop:true};
const skip=k=>'poSkip:r|'+ym+'|'+encodeURIComponent(k);
const base={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,g2L:1,nopet:true,cur:'RUB',dayLimit:100,planFrom:'2026-12-01',accounts:account,incomes,rules:[rule],recur:[{id:'bill',name:'Обязательный',amt:800,day:18,cat:'other',acc:'main',every:12,from:ym}],entries,carry:[],skips:[],ruleZero:{},dayLimitTemp:{v:0,until:'2026-12-18',from:T}};
async function read(page,extra={}){
 await page.clock.setFixedTime(new Date(T+'T12:00:00'));
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
  const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
  await route.fulfill({response,body:html.replace(mark,`window.__partial=()=>{let before=JSON.stringify(S),f=cashGapForecast();return {balance:balance(),goal:accBal(accById('save')),remain:ruleRemaining(S.rules[0],'2026-12'),pending:pendingPayouts().filter(x=>x.ym==='2026-12').map(x=>[x.occ,x.sum]),planned:plannedItems(T,40).filter(x=>x.rule||x.carry).map(x=>[x.date,x.id,x.amt]),pot:potUpcoming('2027-01-30',undefined,undefined,true).rows.map(x=>[x.key,x.manualItems.reduce((n,y)=>n+y.amt,0),x.carryItems?x.carryItems.reduce((n,y)=>n+y.amt,0):0]),need:f.need,when:f.gapDate,end:f.walk.at['2026-12-18'],card:cashGapCardHtml().replace(/<[^>]+>/g,' '),same:before===JSON.stringify(S),hard:f.hard}};\n`+mark)});
 });
 await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),{...base,...extra});
 await page.goto('/index.html');
 return page.evaluate(()=>window.__partial());
}
test('partial allocation reserves exactly remaining 600 before upcoming bill, not next month',async({page})=>{
 const r=await read(page);
 expect(r.balance).toBe(1000);expect(r.goal).toBe(400);
 expect(r.pending).toEqual([[keyB,600]]);
 expect(r.planned).toEqual([[T,'r',600]]);
 expect(r.pot).toEqual([[keyA,0,0],[keyB,600,0]]);
 expect(r.end).toBe(-400);expect(r.need).toBe(400);expect(r.when).toBe('2026-12-18');expect(r.card).toContain('не хватит 400');expect(r.hard.saves.some(s=>s.id==='r'||s.name.includes('Цель'))).toBe(true);expect(r.same).toBe(true);
});
test('fully allocated goal leaves no duplicate reserve; before and after the same 400 deficit',async({page})=>{
 const r=await read(page,{entries:[...entries,{id:'t2',type:'t',amt:600,date:T,payYm:ym,payKey:keyB,rule:'r',from:'main',to:'save'}]});
 expect(r.balance).toBe(400);expect(r.goal).toBe(1000);expect(r.pending).toEqual([]);expect(r.planned).toEqual([]);expect(r.end).toBe(-400);expect(r.need).toBe(400);
});
for(const [title,zero] of [['skip B only',{[skip(keyB)]:true}],['both skipped',{[skip(keyA)]:true,[skip(keyB)]:true}],['legacy zero',{['r|'+ym]:1}]])test(title+' releases December reserve explicitly',async({page})=>{
 const r=await read(page,{ruleZero:zero});
 expect(r.pending).toEqual([]);expect(r.planned.filter(x=>x[0]===T)).toEqual([]);expect(r.pot.every(x=>x[1]===0)).toBe(true);expect(r.end).toBe(200);expect(r.need).toBe(0);
});
test('uncapped partial rule retains only current unpaid 600 and normal next month 1000',async({page})=>{
 const r=await read(page,{rules:[{...rule,stop:false}]});
 expect(r.pending).toEqual([[keyB,600]]);expect(r.planned).toEqual([[T,'r',600],['2027-01-15','r',1000]]);expect(r.end).toBe(-400);
});
test('shared residual across two still-open occurrences is reserved once',async({page})=>{
 const r=await read(page,{incomes:[{...incomes[0],amt:600},incomes[1]],entries:[{...entries[0],amt:600},...entries.slice(1)]});
 expect(r.pending).toEqual([[keyA,600],[keyB,600]]);expect(r.planned).toEqual([[T,'r',600]]);expect(r.pot.reduce((n,x)=>n+x[1],0)).toBe(600);expect(r.end).toBe(-200);
});
test('active carry owns the residual: target January, no source duplicate or cap overshoot',async({page})=>{
 const monthly=incomes.map(({scheduled,sourceYM,...x})=>x);
 const janKey='a@2027-01#15';
 const r=await read(page,{incomes:monthly,entries:entries.map(x=>x.id==='t1'?{...x,payKey:'a@2026-12#15'}:x),carry:[{id:'cr',acc:'save',amt:600,from:T,fromPayKey:'a@2026-12#15',toPayKey:janKey,toDate:'2027-01-15',note:'Цель'}]});
 expect(r.planned).toEqual([['2027-01-15','cr',600]]);
 expect(r.pot.filter(x=>x[0]===janKey)).toEqual([[janKey,0,600]]);
 expect(r.end).toBe(200);expect(r.need).toBe(0);
});
test('prepaid portion reserves rest on still-unreceived scheduled occurrence',async({page})=>{
 const next='2026-12-17',nextKey='b@2026-12#'+next;
 const r=await read(page,{incomes:[incomes[0],{...incomes[1],scheduled:next}],entries:[entries[0],entries[2]]});
 expect(r.pending).toEqual([]);expect(r.planned).toEqual([[next,'r',600]]);
 expect(r.pot).toEqual([[keyA,0,0],[nextKey,600,0]]);
 expect(r.end).toBe(-400);expect(r.need).toBe(400);expect(r.when).toBe('2026-12-18');
});
