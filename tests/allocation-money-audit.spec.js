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
 popup:()=>payoutSheet(15,'2026-12',false,'i@2026-12#15'),surplus:(w,x)=>payoutExtraShares(w,x),preview:x=>planPayoutItemLines({manualItems:[{acc:'j',amt:10},{acc:'z',amt:10}],items:[],actual:false,gross:potCents(x),pref:{mode:'all',allRest:'rules'}}).map(html=>{let d=document.createElement('div');d.innerHTML=html;return d.querySelector('strong').textContent}),pct:()=>pctOffer('e'), wiz:()=>wizOpen('j'), edit:()=>irrWiz(1),
 caps:()=>({on:S.rules.map(ruleOn),cap:S.rules.map(ruleCap),stage:phaseIndex(S.planPhase,accBal)}),
 state:()=>({rows:S.entries,balances:S.accounts.map(accBalN1),rules:S.rules,pct:S.pct}),
 eta:()=>ruleEta(accById('j')),rate:v=>{S.mrate.EUR=v;save();render()}, retarget:()=>{S.entries[0].to='z';save();render()},skip:()=>{S.skips.push('25|2026-12');save();render()},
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
test('последние 49 копеек можно разложить с реальной выплаты через План и после перезапуска они не дублируются',async({page})=>{
 const when=15;await boot(page,{accounts:[card,{...jar,start:999.51},next],incomes:[{...inc,day:when}],rules:[{...rule,day:when}],entries:[{...earned(10),iid:'i',payYm:ym,cat:'salary'}]});
 await page.click('[data-a=tab][data-v=plan]');await page.getByRole('button',{name:'Копилки',exact:true}).click();
 const apply=page.locator('[data-a=applyP][data-occ="i@2026-12#15"]').first();
 if(!await apply.isVisible()){const fold=page.locator('.pot-configured-pending');if(await fold.count()&&!await fold.evaluate(x=>x.open))await fold.locator('summary').click()}
 await apply.click();await expect(page.locator('.po_in[data-rule=r]')).toHaveValue('0.49');
 await page.locator('#ov [data-a=poDo]').click();await page.reload();
 const st=await read(page);expect(st.rows.filter(e=>e.type==='t').map(e=>e.amt)).toEqual([0.49]);expect(st.balances.map(v=>Math.round(v*100))).toEqual([951,100000,0]);
});
test('потраченный доход нельзя повторно брать со второго счёта или из копилки',async({page})=>{
 const other={id:'u',type:'other',live:true,start:6000,name:'Другой счёт'};
 await boot(page,{accounts:[card,jar,next,other],irreg:true,entries:[earned(100),{id:'spent',type:'e',cat:'prod',date,acc:'m',amt:20}],pct:pcts(50,50)});
 await page.evaluate(()=>auditAlloc.pct());await expect(page.locator('#ov')).toContainText('не хватает');expect(await page.locator('#ov [data-a=pctDo]:enabled').count()).toBe(0);
 expect((await read(page)).balances).toEqual([80,0,0,6000]);
});
test('80 по uncapped-правилу оставляют переносам ровно 20, повторные даты не забирают уже занятую цель',async({page})=>{
 const c={rule:'r',acc:'j',note:'Цель',from:'2026-12-10',toPayKey:'i@2026-12#25',toDate:'2026-12-25'};
 await boot(page,{accounts:[card,{...jar,start:900},next],incomes:[inc,{...inc,id:'i2',day:27}],rules:[{...rule,amt:600,day:10},{...rule,day:25,amt:80,id:'u',stop:false}],carry:[{...c,id:'c1',amt:12},{...c,id:'c2',amt:500},{...c,id:'c3',amt:88,toPayKey:'i2@2026-12#27',toDate:'2026-12-27'}]});
 const p=await page.evaluate(()=>auditAlloc.projection());expect(p.events.filter(([id])=>['c1','c2','c3','u'].includes(id))).toEqual([['c1',12],['c2',8],['u',80]]);
 expect(p.rows).toEqual([[10000,990000],[0,1000000]]);
 // Open the actual occurrence, not merely a second copy of the forecasting formula.
 await page.clock.setFixedTime(new Date('2026-12-25T12:00:00'));
 await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('podkopka-v1'));d.entries.push({id:'pay',iid:'i',payYm:'2026-12',type:'i',cat:'salary',acc:'m',amt:10000,date:'2026-12-25'});localStorage.setItem('podkopka-v1',JSON.stringify(d))});await page.reload();
 await page.click('[data-a=tab][data-v=plan]');await page.getByRole('button',{name:'Копилки',exact:true}).click();
 const apply=page.locator('[data-a=applyP][data-occ="i@2026-12#25"]').first();
 if(!await apply.isVisible()){const fold=page.locator('.pot-configured-pending');if(await fold.count()&&!await fold.evaluate(x=>x.open))await fold.locator('summary').click()}
 await apply.click();await expect(page.locator('.po_in[data-rule=u]')).toHaveValue('80');await expect(page.locator('.po_in[data-carry=c1]')).toHaveValue('12');await expect(page.locator('.po_in[data-carry=c2]')).toHaveValue('8');
});
test('проценты со счёта в евро не тратят лишние центы и фиксируют валютные ноги',async({page})=>{
 await boot(page,{accounts:[{...card,cur:'EUR'},jar,next],mrate:{EUR:100},irreg:true,entries:[{...earned(1000),oc:'EUR',oa:10,ca:10}],pct:pcts(50,50)});
 await page.evaluate(()=>auditAlloc.pct());await page.locator('#ov [data-a=pctDo]').click();await page.reload();const d=await read(page);
 expect(d.balances).toEqual([0,500,500]);expect(d.rows.filter(e=>e.type==='t').map(t=>[t.amt,t.fa])).toEqual([[500,5],[500,5]]);
});

test('смена курса пересчитывает ETA валютной цели после повторного перехода',async({page})=>{
 await boot(page,{accounts:[card,{...jar,cur:'EUR',goal:10},next],mrate:{EUR:100},rules:[{...rule,amt:500}]});
 const eta=()=>page.evaluate(()=>auditAlloc.eta());expect(await eta()).toBe('2027-01');await page.click('[data-a=tab][data-v=plan]');await page.evaluate(()=>auditAlloc.rate(200));expect(await eta()).toBe('2027-03');await page.reload();expect(await eta()).toBe('2027-03');
});

for(const mode of ['fit','order'])test('частичная выплата 0,51 не должна списывать ни копейкой больше '+mode,async({page})=>{
 await boot(page,{accounts:[{...card,start:5},jar,next],incomes:[{...inc,day:15}],rules:[{...rule,amt:10,day:15},{...rule,amt:10,day:15,id:'b',acc:'z'}],entries:[{...earned(0.51),iid:'i',payYm:ym,cat:'salary'}]});
 await page.evaluate(()=>auditAlloc.popup());await page.evaluate(m=>poFill(m),mode);
 const rows=await page.locator('.po_in:not([data-done])').evaluateAll(input=>input.map(x=>Math.round(Number(x.value)*100)));
 expect(rows.reduce((a,b)=>a+b,0)).toEqual(51);
 expect(rows).toEqual(mode==='fit'?[26,25]:[51,0]);
 await page.locator('#ov [data-a=poDo]').click();await page.reload();const d=await read(page);expect(Math.round(d.balances[0]*100)).toBe(500);expect(d.rows.filter(e=>e.type==='t').reduce((n,e)=>n+Math.round(e.amt*100),0)).toBe(51);
});

for(const incVal of [20.49,20.51])test('allSave surplus '+incVal,async({page})=>{
 await boot(page,{accounts:[{...card,start:5},jar,next],incomes:[{...inc,day:15}],rules:[{...rule,amt:10,day:15},{...rule,amt:10,day:15,id:'b',acc:'z'}],entries:[{...earned(incVal),iid:'i',payYm:ym,cat:'salary'}]});
 await page.evaluate(()=>auditAlloc.popup());await page.locator('#po_mode_all').click();
 const rows=await page.locator('.po_in:not([data-done])').evaluateAll(input=>input.map(x=>Math.round(Number(x.value)*100)));expect(rows.reduce((a,b)=>a+b,0)).toEqual(Math.round(incVal*100));
 const expected=incVal===20.49?[1025,1024]:[1026,1025];expect(rows).toEqual(expected);
 const preview=await page.evaluate(x=>auditAlloc.preview(x),incVal);expect(preview.map(v=>Number(v.replace(/[^0-9,]/g,'').replace(',','.')))).toEqual(expected.map(v=>v/100));
 await page.locator('#ov [data-a=poDo]').click();await page.reload();const d=await read(page);expect(Math.round(d.balances[0]*100)).toBe(500);expect(d.rows.filter(e=>e.type==='t').map(e=>Math.round(e.amt*100))).toEqual(expected);
});

test('целорублёвый fallback не создаёт отрицательную долю излишка и сохраняет старое округление когда оно сходится',async({page})=>{
 await boot(page,{});expect(await page.evaluate(()=>auditAlloc.surplus([1,1,1],1))).toEqual([0,0,1]);
 const x=await page.evaluate(()=>auditAlloc.surplus([1000,1000,1000,1],1001));expect(x.every(v=>v>=0)).toBe(true);expect(x.reduce((n,v)=>n+Math.round(v*100),0)).toBe(100100);
});
