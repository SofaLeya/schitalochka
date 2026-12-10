const {test, expect} = require('@playwright/test');
async function open(page){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('test injection marker missing');
    const setup=()=>{
      T='2026-12-09';S.cur='RUB';S.demo=false;S.simple=false;S.setup=1;S.onb=1;
      S.planFrom=T;S.rare=[];S.recur=[];S.carry=[];S.ruleZero={};S.payoutPrefs={};S.payAllSave={};S.skips=[];
      S.entries=[{id:'p',date:'2026-11-15',type:'e',amt:950,cat:'other',rid:'keep',acc:'s'}];
      S.accounts=[{id:'m',type:'main',start:50000,name:'Карта'},{id:'s',type:'save',start:1900,name:'Сервисы'}];
      S.incomes=[{id:'income',name:'Первая выплата',day:10,amt:22000,acc:'m'}];
      S.rules=[{id:'u',acc:'s',day:10,amt:1000}];S.potPlans={};
    };
    await route.fulfill({response,body:html.replace(marker,'window.scheduleSetup='+setup+';window.scheduleEval=(f)=>eval(f)();\n'+marker)});
  });
  await page.goto('/index.html');
  await run(page,()=>scheduleSetup());
}
function run(page,f){return page.evaluate(js=>scheduleEval(js),'('+f.toString()+')')}
const sheet=page=>page.locator('#ov .sheet');
async function example(page){
  await open(page);
  await run(page,()=>{
    S.markSkip=[];S.entries=[];S.carry=[];S.planPhase=null;delete S.billStash;
    S.accounts[1].start=500;
    S.accounts.push({id:'extra',type:'save',start:0,name:'Ремонт'});
    S.rules=[{id:'u',acc:'extra',day:10,amt:300}];
    S.incomes=[
      {id:'one',name:'Основная зарплата',day:10,amt:4000,acc:'m'},
      {id:'two',name:'Подработка',day:20,amt:4000,acc:'m'},
      {id:'three',name:'Другой доход',day:30,amt:4000,acc:'m'}
    ];
    S.recur=[
      {id:'annual',name:'Годовой сервис',amt:2500,day:25,acc:'s',cat:'other',repeat:{first:'2026-12-25',n:1,unit:'year'}},
      {id:'free',name:'Обязательная оплата',amt:500,day:15,cat:'other',added:T},
      {id:'notyet',name:'Почта',amt:500,day:24,cat:'other',added:T}
    ];
    closeSheet(true);NAV.sheet=false;tab='plan';itab='save';render();
  });
}

test('делит недостающую сумму между получками с учётом переноса с 20-го на 18-е',async({page})=>{
  await example(page);
  const x=await run(page,()=>{
    const before=JSON.stringify([S.entries,S.accounts,S.rules,S.recur,S.potPlans]);
    const d=billStashPrepare({bills:['annual'],sources:['one','two'],daily:20000,currency:'RUB'});
    return {periods:d.calc.periods,total:d.calc.total,issues:d.calc.issues,hold:d.calc.initial,
      changed:before!==JSON.stringify([S.entries,S.accounts,S.rules,S.recur,S.potPlans])};
  });
  expect(x.changed).toBe(false);expect(x.issues).toEqual([]);expect(x.hold).toBe(50000);
  expect(x.total).toBe(200000);
  expect(x.periods).toEqual([
    {date:'2026-12-10',until:'2026-12-18',added:100000,life:220000,min:160000,rows:[{name:'Основная зарплата',amt:100000}]},
    {date:'2026-12-18',until:'2026-12-30',added:100000,life:250000,min:240000,rows:[{name:'Подработка',amt:100000}]}
  ]);
});

test('учитывает существующие пополнения и не удваивает общий остаток двух платежей',async({page})=>{
  await example(page);
  const x=await run(page,()=>{
    S.rules=[{id:'u',acc:'s',day:10,amt:400}];
    S.recur[0].amt=1000;S.recur[0].repeat.first='2026-12-14';
    S.recur.push({id:'two-bills',name:'Вторая оплата',amt:1500,day:23,acc:'s',cat:'other',repeat:{first:'2026-12-23',n:1,unit:'year'}});
    const d=billStashPrepare({bills:['annual','two-bills'],sources:['one','two'],daily:12000,currency:'RUB'});
    return {total:d.calc.total,first:d.calc.periods[0],issues:d.calc.issues};
  });
  expect(x.total).toBe(160000);
  expect(x.issues).toEqual([]);
  expect(x.first.added).toBeGreaterThanOrEqual(10000);
});

test('изменение дохода пересчитывает недостачу без нарушения минимума',async({page})=>{
  await example(page);
  const x=await run(page,()=>{
    const cfg={bills:['annual'],sources:['one'],daily:25000,currency:'RUB'};
    const d=billStashPrepare(cfg);
    return {total:d.calc.total,issues:d.calc.issues,life:d.calc.periods.map(p=>[p.life,p.min]),allow:billStashCanSave(d)};
  });
  expect(x).toEqual({total:120000,issues:[{name:'Годовой сервис',date:'2026-12-25',missing:80000}],life:[[200000,200000]],allow:true});
});

test('если выбранный платёж со свободных денег не покрывается, не переносит его в копилку',async({page})=>{
  await example(page);
  const x=await run(page,()=>{
    S.recur[1].amt=100000;
    const d=billStashPrepare({bills:['free'],sources:['one'],daily:25000,currency:'RUB'});
    return {allow:billStashCanSave(d),hasRoute:d.route.size,existing:S.recur[1].acc,ops:S.entries.length};
  });
  expect(x).toEqual({allow:false,hasRoute:1,existing:undefined,ops:0});
});

test('320 px: выбирает платежи и доходы, показывает результат, сохраняет ровно один раз',async({page})=>{
  await page.setViewportSize({width:320,height:680});await example(page);
  await page.getByRole('button',{name:/Мои правила/}).click();
  await sheet(page).getByRole('button',{name:'Добавить правило'}).click();
  await sheet(page).getByRole('button',{name:/Рассчитать к дате платежа/}).click();
  await sheet(page).getByRole('checkbox',{name:/Почта/}).check();
  await sheet(page).getByRole('button',{name:'Дальше',exact:true}).click();
  await sheet(page).getByRole('checkbox',{name:'Другой доход'}).uncheck();
  await sheet(page).locator('#stash_min').fill('120');
  await sheet(page).getByRole('button',{name:'Рассчитать',exact:true}).click();
  await expect(sheet(page)).toContainText('Дополнительно отложим');
  await expect(sheet(page)).toContainText('Новые копилки · 1');
  expect(await sheet(page).evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  expect(await run(page,()=>[S.accounts.length,S.entries.length,S.recur.length])).toEqual([3,0,3]);
  await sheet(page).getByRole('button',{name:'Сохранить план',exact:true}).click();
  expect(await run(page,()=>[
    S.accounts.length,S.entries.length,S.recur.length,S.recur.find(b=>b.id==='notyet').acc, S.billStash.sources, S.rules[0].amt,
    potUpcoming().stash.total,plannedItems(T,42).filter(x=>x.pot).reduce((n,x)=>n+x.amt,0)
  ])).toEqual([4,0,3,expect.any(String),['one','two'],300,50000,500]);
  await page.getByRole('button',{name:/Мои правила/}).click();
  await sheet(page).getByRole('button',{name:/Расчёт к датам платежей/}).click();
  await sheet(page).getByRole('button',{name:'Дальше',exact:true}).click();
  await sheet(page).getByRole('button',{name:'Рассчитать',exact:true}).click();
  await expect(sheet(page)).not.toContainText('Новые копилки');
  await sheet(page).getByRole('button',{name:'Сохранить план',exact:true}).click();
  expect(await run(page,()=>S.accounts.length)).toBe(4);
});

test('после поступления использует реальную сумму, а перенесённое пополнение не предлагает второй раз',async({page})=>{
  await example(page);
  const x=await run(page,()=>{
    T='2026-12-10';
    var inc=incomeRows('2026-12').find(r=>sourceRootId(r)==='one');
    S.entries=[{id:'salary',type:'i',date:T,amt:2200,acc:'m',cat:'salary',iid:inc.id,payYm:inc.sourceYM||'2026-12'}];
    S.billStash={bills:['annual'],sources:['one'],daily:20000,currency:'RUB'};
    var low=potUpcoming().stash;
    S.entries[0].amt=7200;
    var ready=pendingPayouts().find(p=>p.occ===payKey(inc));
    var item=ready&&ready.rules.find(r=>r.acc==='s');
    if(!item)return {low:low.total,missing:true,ready};
    S.entries.push({id:'moved',type:'t',date:T,amt:item.amt,from:'m',to:'s',rule:item.id,payKey:payKey(inc),payYm:inc.sourceYM||'2026-12'});
    var after=pendingPayouts().find(p=>p.occ===payKey(inc));
    return {low:low.total,moved:item.amt,repeat:!!(after&&after.rules.some(r=>r.acc==='s'))};
  });
  expect(x).toEqual({low:0,moved:2000,repeat:false});
});
