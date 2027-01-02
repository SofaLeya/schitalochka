const {test,expect}=require('@playwright/test');
const date='2026-12-15', ym='2026-12';
const card={id:'m',name:'Карта',type:'main',start:0};
const jar={id:'j',name:'Цель',type:'save',start:0,goal:1000};
const next={id:'z',name:'Вторая',type:'save',start:0};
const rule={id:'r',name:'Цель',acc:'j',amt:1000,day:25,stop:true};
const inc={id:'i',name:'Доход',acc:'m',amt:10000,day:25};
const base={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,g2L:1,nopet:true,cur:'RUB',dayLimit:1,planFrom:ym+'-01',accounts:[card,jar,next],incomes:[inc],rules:[],recur:[],carry:[],skips:[],ruleZero:{},entries:[]};
async function boot(page,o){
 await page.clock.setFixedTime(new Date(date+'T12:00:00'));
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
 const res=await route.fetch(),html=await res.text(),m='})();\n/* Новая версия на сайте:';expect(html).toContain(m);
 await route.fulfill({response:res,body:html.replace(m,`window.auditAlloc={
 pct:()=>pctOffer('e'), wiz:()=>wizOpen('j'), edit:()=>irrWiz(1),
 caps:()=>({on:S.rules.map(ruleOn),cap:S.rules.map(ruleCap),stage:phaseIndex(S.planPhase,accBal)}),
 state:()=>({rows:S.entries,balances:S.accounts.map(accBalN1),rules:S.rules,pct:S.pct}),
 eta:()=>ruleEta(accById('j')), retarget:()=>{S.entries[0].to='z';save();render()},skip:()=>{S.skips.push('25|2026-12');save();render()},
 projection:()=>({events:plannedItems(T,12).filter(e=>e.rule||e.carry).map(e=>[e.id,e.amt]),rows:potUpcoming('2026-12-31',null,null,true).rows.filter(r=>r.date==='2026-12-25').map(r=>[r.manualCents,r.room])})
 };function accBalN1(x){return accBalN(x)}\n`+m)});
 });
 await page.goto('/index.html');await page.evaluate(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),{...base,...o});await page.reload();
}
const read=page=>page.evaluate(()=>auditAlloc.state());
const earned=(amt,day=date)=>({id:'e',type:'i',cat:'side',amt,date:day,acc:'m'});
const pcts=(p,q)=>[{id:'p',acc:'j',pct:p},{id:'q',acc:'z',pct:q}];
for(const [amt,a,b,rest] of [[10,5,5,0],[1010,505,505,0],[0.03,0.02,0.01,0],[15.01,7.51,7.5,0],[1010,252.5,252.5,505]]){
 test('процентные правила точно делят доход '+amt+' / '+a,async({page})=>{
 const pct=rest?25:50;await boot(page,{irreg:true,entries:[earned(amt)],pct:pcts(pct,pct)});
 await page.evaluate(()=>auditAlloc.pct());await page.locator('#ov [data-a=pctDo]').click({timeout:5000});
 expect((await read(page)).balances.map(v=>Math.round(v*100)||0)).toEqual([rest,a,b].map(v=>Math.round(v*100)));await page.reload();await page.evaluate(()=>auditAlloc.pct());expect(await page.locator('#ov [data-a=pctDo]:enabled').count()).toBe(0);
 expect((await read(page)).rows.filter(x=>x.type==='t').map(x=>x.amt)).toEqual([a,b]);
 });
}
test('legacy 80+80 не допускает списание и предлагает исправить правила',async({page})=>{
 await boot(page,{irreg:true,entries:[earned(10000)],pct:pcts(80,80)});await page.evaluate(()=>auditAlloc.pct());
 await expect(page.locator('#ov')).toContainText('160%');await expect(page.locator('#ov')).toContainText('6 000');expect(await page.locator('#ov [data-a=pctDo]:enabled').count()).toBe(0);
 await page.locator('#ov [data-a=irrWiz]').click();await expect(page.locator('#pct_v')).toBeVisible();expect((await read(page)).balances).toEqual([10000,0,0]);
});
test('новое правило не может сделать сумму процентов больше 100',async({page})=>{
 await boot(page,{irreg:true,pct:pcts(60,20)});await page.evaluate(()=>auditAlloc.edit());await page.selectOption('#pct_acc','j');await page.fill('#pct_v','30');await page.locator('#ov [data-a=pctAdd]').click();expect((await read(page)).pct).toHaveLength(2);
});
for(const rem of [0.01,0.49,0.5,0.51,1.5]){
 test('цель и долг не достигнуты раньше последней копейки '+rem,async({page})=>{
 const d={id:'debt',type:'debt',name:'Долг',start:-rem};await boot(page,{accounts:[card,{...jar,start:1000-rem},next,d],rules:[rule,{...rule,id:'d',acc:'debt'},{...rule,id:'f',acc:'z',amt:4000,after:'j'}],planPhase:{goalId:'j',debtId:'debt',stage:0,labels:['А','Б','В']}});
 const c=await page.evaluate(()=>auditAlloc.caps());expect(c).toEqual({on:[true,true,false],cap:[rem,rem,0],stage:0});
 });
}
test('мастер сохраняет ровно 1001, а не 1002',async({page})=>{
 await boot(page,{rules:[1000,1000,1000,1].map((amt,i)=>({...rule,id:'r'+i,day:i+1,amt}))});await page.evaluate(()=>auditAlloc.wiz());await page.selectOption('#w_t0','z');await page.fill('#w_a0','1001');await page.locator('#fm button[type=submit]').click();await page.reload();
 const rs=(await read(page)).rules.filter(r=>r.after==='j');expect(rs.reduce((a,r)=>a+Math.round(r.amt*100),0)).toBe(100100);
});
test('ETA обновляется после смены назначения перевода и пропуска',async({page})=>{
 await boot(page,{rules:[{...rule,amt:250}],entries:[{id:'tr',type:'t',amt:500,date,from:'m',to:'j'}]});expect(await page.evaluate(()=>auditAlloc.eta())).toBe('2027-01');await page.evaluate(()=>auditAlloc.retarget());expect(await page.evaluate(()=>auditAlloc.eta())).toBe('2027-03');await page.evaluate(()=>auditAlloc.skip());expect(await page.evaluate(()=>auditAlloc.eta())).toBe('2027-04');
});
test('ETA отсчитывает от начала действия будущего правила',async({page})=>{
 await boot(page,{rules:[{...rule,amt:500,startsAt:'2027-03-01'}]});expect(await page.evaluate(()=>auditAlloc.eta())).toBe('2027-04');
});
test('прогноз ограничивает перенос остатком цели',async({page})=>{
 await boot(page,{accounts:[card,{...jar,start:900},next],rules:[{...rule,amt:600,day:10}],carry:[{id:'carry',rule:'r',acc:'j',amt:600,note:'Цель',from:'2026-12-10',toPayKey:'i@2026-12#25',toDate:'2026-12-25'}]});
 const p=await page.evaluate(()=>auditAlloc.projection());expect(p.events).toContainEqual(['carry',100]);expect(p.rows).toEqual([[10000,990000]]);
});
test('платёж из обычной копилки освобождает место для очередного пополнения',async({page})=>{
 await boot(page,{accounts:[card,{...jar,start:1000},next],rules:[rule],recur:[{id:'bill',name:'Связь',amt:400,day:20,cat:'other',acc:'j',from:ym}]});
 const p=await page.evaluate(()=>auditAlloc.projection());expect(p.events).toContainEqual(['r',400]);expect(p.rows).toEqual([[40000,960000]]);
});
