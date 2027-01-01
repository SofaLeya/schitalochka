const {test,expect}=require('@playwright/test');
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
const ledger=(st)=>({carry:st.carry?.map(c=>c.amt)||[], main:st.entries.filter(e=>e.type==='i').reduce((n,e)=>n+e.amt,0)-st.entries.filter(e=>e.type==='t').reduce((n,e)=>n+e.amt,0),jar:st.entries.filter(e=>e.type==='t'&&e.to==='pig').reduce((n,e)=>n+e.amt,0),all:st.entries.filter(e=>e.type==='t').map(e=>({amt:e.amt,rule:e.rule,to:e.to,payKey:e.payKey,carry:!!e.carryRestore}))});
async function open(page,key){
 await page.locator('[data-a=tab][data-v=plan]').click();
 const back=page.getByRole('button',{name:'Назад к плану'});
 if(await back.count())await back.click();
 await page.getByRole('button',{name:'Копилки',exact:true}).click();
 const fold=page.locator('.pot-configured-pending:not([open]) summary');
 if(await fold.count())await fold.click();
 const btn=page.locator('[data-a=applyP][data-occ="'+key+'"]');
 await expect(btn).toBeVisible(); await btn.click();
}
for(const {stop,partial,deposit,sameDay} of [{stop:1},{stop:0},{stop:1,partial:true},{stop:1,deposit:true},{stop:1,sameDay:true}]){
 test('carry belongs once to its original rule period '+JSON.stringify({stop,partial,deposit,sameDay}),async({page})=>{
  await page.clock.setFixedTime(new Date(2026,11,25,12));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.goto('/index.html');await page.click('[data-a=onbSkip]');
  await page.evaluate(({stop,sameDay})=>{
   const d=JSON.parse(localStorage.getItem('podkopka-v1'));
   Object.assign(d,{demo:false,simple:false,planFrom:'2026-12-01',unameAsked:1,
    accounts:[{id:'m',name:'Карта',type:'main',start:0},{id:'bcard',name:'Карта B',type:'other',live:true,start:0},{id:'pig',name:'Цель',type:'save',start:0,goal:1000},{id:'other',name:'Другое',type:'save',start:0}],
    incomes:[{id:'jobA',name:'A',amt:400,day:25,acc:'m'},{id:'jobB',name:'B',amt:1000,day:25,acc:'bcard'},{id:'jobC',name:'C',amt:3000,day:25,scheduled:'2027-01-25',sourceYM:'2027-01',acc:'m'}],
    rules:[{id:'r',name:'Цель',amt:1000,day:25,acc:'pig',stop},{id:'r2',name:'Другое',amt:100,day:25,acc:'other',startsAt:'2027-01-01'}],
    entries:[{id:'a',iid:'jobA',payYm:'2026-12',date:'2026-12-25',amt:400,acc:'m',type:'i',cat:'salary'},
     {id:'b',iid:'jobB',payYm:'2026-12',date:'2026-12-25',amt:1000,acc:'bcard',type:'i',cat:'salary'}],
    carry:[],skips:[],ruleZero:{},recur:[],potPlans:{},payoutPrefs:{
      'day:25':{mode:'part',surplusPolicy:'life',shortfallPolicy:'carryNext',carryTo:'jobC@2027-01#2027-01-25'}
    }});
   if(sameDay)d.entries=d.entries.filter(e=>e.id!=='b');
   localStorage.setItem('podkopka-v1',JSON.stringify(d));
  },{stop,sameDay});
  await page.reload();
  // First A400 payout via the actual sheet. Choose the explicit January target.
  await open(page,'jobA@2026-12#25');
  await expect(page.locator('.po_in[data-rule=r]')).toHaveValue('400');
  let target=await page.locator('#po_carry_to option').evaluateAll((a,key)=>a.find(e=>e.value.includes(key))?.value,sameDay?'jobB@2026-12':'jobC@2027-01');
  expect(target).toBeTruthy();await page.locator('#po_carry_to').selectOption(target);
  await page.locator('[data-a=poDo]').click();await expect(page.locator('#ov .sheet')).toBeHidden();
  const afterA=await stored(page);expect(ledger(afterA).carry).toEqual([600]);expect(ledger(afterA).jar).toBe(400);
  if(sameDay){
    // Unlike the January case, the chosen destination is the unreceived B.
    // Once its receipt arrives, the carry-only item, not a second rule, opens.
    await page.locator('[data-a=tab][data-v=plan]').click();
    const back=page.getByRole('button',{name:'Назад к плану'});if(await back.count())await back.click();
    await page.getByRole('button',{name:'Календарь',exact:true}).click();
    await page.locator('[data-a=toggle][data-k=i][data-v="2026-12"][data-occ="jobB@2026-12#25"]').filter({hasText:'Пришло'}).click();
    await page.locator('.dlg input').fill('1000');await page.locator('.dlg .yes').click();
    await open(page,target);
    await expect(page.locator('.po_in[data-rule=r]')).toHaveCount(0);
    await expect(page.locator('.po_in[data-carry]')).toHaveValue('600');
    await page.locator('[data-a=poDo]').click();await expect(page.locator('#ov .sheet')).toBeHidden();
    const after=ledger(await stored(page));expect(after.jar).toBe(1000);expect(after.main).toBe(400);expect(after.carry).toEqual([]);
    await expect(page.locator('[data-a=applyP][data-occ="jobB@2026-12#25"]')).toHaveCount(0);
    return;
  }
  if(partial){
    // A user reduces this carry, freeing 300 of the original obligation.
    await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('podkopka-v1'));d.carry[0].amt=300;localStorage.setItem('podkopka-v1',JSON.stringify(d))});
    await page.reload();await open(page,'jobB@2026-12#25');
    const input=page.locator('.po_in[data-rule=r]');await expect(input).toHaveValue('300');
    await input.fill('400');await page.locator('[data-a=poDo]').click();
    await expect(page.locator('#ov .sheet')).toBeVisible();expect(ledger(await stored(page)).jar).toBe(400);
    await input.fill('300');await page.locator('[data-a=poDo]').click();await expect(page.locator('#ov .sheet')).toBeHidden();
    expect(ledger(await stored(page)).jar).toBe(700);
  }else{
    await expect(page.locator('[data-a=applyP][data-occ="jobB@2026-12#25"]')).toHaveCount(0);
    expect(ledger(await stored(page)).jar).toBe(400);
  }
  await page.clock.setFixedTime(new Date(2027,0,25,12));
  await page.evaluate(deposit=>{
   const d=JSON.parse(localStorage.getItem('podkopka-v1'));
   if(deposit)d.entries.push({id:'manual',type:'t',amt:100,date:'2027-01-05',from:'bcard',to:'pig'});
   d.entries.push({id:'c',iid:'jobC',payYm:'2027-01',date:'2027-01-25',amt:3000,acc:'m',type:'i',cat:'salary'});
   localStorage.setItem('podkopka-v1',JSON.stringify(d));
  },deposit);
  await page.reload();
  await open(page,target);
  await expect(page.locator('.po_in[data-carry]')).toHaveValue(partial?'300':deposit?'500':'600');
  await page.locator('[data-a=poDo]').click();await expect(page.locator('#ov .sheet')).toBeHidden();
  const afterC=await stored(page);expect(ledger(afterC).jar).toBe(stop?1000:2000);
  expect(ledger(afterC).main).toBe(stop?3300:2300);
  expect(ledger(afterC).carry).toEqual(deposit?[100]:[]);
  await page.reload();await page.locator('[data-a=tab][data-v=plan]').click();
  const back=page.getByRole('button',{name:'Назад к плану'});if(await back.count())await back.click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  await expect(page.locator('[data-a=applyP][data-occ="jobB@2026-12#25"]')).toHaveCount(0);
 });
}

test('legacy shifted origin, live/unbound and settled carry stay scoped to rule and nominal month',async({page})=>{
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route('**/index.html*',async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,`window.__carryCheck=()=>{
      T='2026-12-30';S.demo=false;
      S.accounts=[{id:'m',type:'main',start:5000},{id:'pig',type:'save',start:0},{id:'other',type:'save',start:0}];
      S.incomes=[{id:'salary',name:'Оклад',amt:5000,day:1,acc:'m'}];
      const r={id:'r',name:'Цель',amt:1000,day:1,acc:'pig'},r2={id:'r2',name:'Цель',amt:1000,day:1,acc:'other'},r3={id:'r3',name:'Другое',amt:1000,day:1,acc:'pig'};
      S.rules=[r,r2,r3];S.skips=[];S.ruleZero={};S.entries=[];
      const date=payDateIn('2027-01',1),key='salary@2027-01#1';
      S.entries=[{id:'partial',type:'t',amt:400,from:'m',to:'pig',rule:'r',payYm:'2027-01',date},
        {id:'settled',type:'t',amt:100,from:'m',to:'pig',payYm:'2027-02',date:'2027-02-01',carryRestore:{id:'old',amt:100,note:'Цель',acc:'pig',fromPayKey:key,from:date}}];
      const base={note:'Цель',acc:'pig',from:date,fromPayKey:key};
      const active={...base,id:'a',amt:150,toPayKey:'day:1|2027-02'};
      S.carry=[active,{...active}, {...base,id:'unbound',amt:50}, {...base,id:'orphan',amt:400,toPayKey:'removed'}, {...base,id:'otherMonth',amt:300,rule:'r',fromPayKey:'salary@2026-12#1',toPayKey:'day:1|2027-02'}, {...base,id:'otherAcc',acc:'other',amt:250,toPayKey:'day:1|2027-02'}];
      return {date,own:ruleCarryAmounts(r,'2027-01'),left:ruleUnpaidAt(r,'2027-01'),other:ruleUnpaidAt(r2,'2027-01'),distinct:ruleUnpaidAt(r3,'2027-01'),next:ruleUnpaidAt(r,'2027-02')};
    };\n`+marker)});
  });
  await page.goto('/index.html');
  expect(await page.evaluate(()=>window.__carryCheck())).toEqual({date:'2026-12-30',own:{active:200,settled:100},left:300,other:750,distinct:1000,next:1000});
});
