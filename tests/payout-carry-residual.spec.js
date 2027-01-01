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
for(const {stop,partial,deposit} of [{stop:1},{stop:0},{stop:1,partial:true},{stop:1,deposit:true}]){
 test('carry belongs once to its original rule period '+JSON.stringify({stop,partial,deposit}),async({page})=>{
  await page.clock.setFixedTime(new Date(2026,11,25,12));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.goto('/index.html');await page.click('[data-a=onbSkip]');
  await page.evaluate(stop=>{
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
   localStorage.setItem('podkopka-v1',JSON.stringify(d));
  },stop);
  await page.reload();
  // First A400 payout via the actual sheet. Choose the explicit January target.
  await open(page,'jobA@2026-12#25');
  await expect(page.locator('.po_in[data-rule=r]')).toHaveValue('400');
  let target=await page.locator('#po_carry_to option').evaluateAll(a=>a.find(e=>e.value.includes('jobC@2027-01'))?.value);
  expect(target).toBeTruthy();await page.locator('#po_carry_to').selectOption(target);
  await page.locator('[data-a=poDo]').click();await expect(page.locator('#ov .sheet')).toBeHidden();
  const afterA=await stored(page);expect(ledger(afterA).carry).toEqual([600]);expect(ledger(afterA).jar).toBe(400);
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
