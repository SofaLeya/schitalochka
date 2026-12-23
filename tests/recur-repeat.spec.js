const {test, expect} = require('@playwright/test');
async function open(page){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('test injection marker missing');
    const setup=()=>{
      T='2026-12-01';S.demo=false;S.simple=false;S.setup=1;S.onb=1;
      S.planFrom=T;S.rare=[];S.recur=[];S.carry=[];S.ruleZero={};S.payoutPrefs={};S.payAllSave={};S.skips=[];S.markSkip=[];S.entries=[];S.rules=[];S.potPlans={};
      S.accounts=[{id:'m',type:'main',start:50000,name:'Карта'},{id:'a',type:'save',start:10000,name:'Резерв'}];
      S.incomes=[{id:'first',name:'Первая выплата',day:10,scheduled:'2026-12-10',amt:22000,acc:'m'}];
      closeSheet(); tab='plan'; itab='payments'; render();
    };
    await route.fulfill({response,body:html.replace(marker,'window.repeatTestSetup='+setup+';window.repeatTest=(f)=>eval(f)();\n'+marker)});
  });
  await page.goto('/index.html');
  await run(page,()=>repeatTestSetup());
}
function run(page,f){return page.evaluate(js=>repeatTest(js), '('+f.toString()+')')}

test('точные интервалы: дни, недели, годы и 30 месяцев с отсечением конца месяца',async({page})=>{
  await open(page);
  const a=await run(page,()=>{
    return [
      {n:5,unit:'day',first:'2026-12-01'}, {n:20,unit:'day',first:'2026-12-01'},
      {n:3,unit:'week',first:'2026-12-01'}, {n:2,unit:'year',first:'2024-02-29'},
      {n:30,unit:'month',first:'2026-01-31'}, {n:3,unit:'year',first:'2024-02-29'},
    ].map(x=>[0,1,2].map(n=>recurRepeatAt(x,n)));
  });
  expect(a).toEqual([
    ['2026-12-01','2026-12-06','2026-12-11'], ['2026-12-01','2026-12-21','2027-01-10'],
    ['2026-12-01','2026-12-22','2027-01-12'], ['2024-02-29','2026-02-28','2028-02-29'],
    ['2026-01-31','2028-07-31','2031-01-31'], ['2024-02-29','2027-02-28','2030-02-28'],
  ]);
});

test('живой редактор и календарь: отдельно оплатить, отменить и пропустить даты одного месяца',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await page.locator('[data-a=newPlan][data-k=r]').click();
  await page.fill('#p_name','Проверочный платёж');
  await page.fill('#p_amt','400');
  await page.selectOption('#p_every','custom');
  await page.fill('#p_repeat_n','5');
  await page.selectOption('#p_repeat_unit','day');
  await page.fill('#p_repeat_first','2026-12-01');
  await expect(page.locator('#p_repeat_preview')).toContainText('1 декабря 2026 · 6 декабря 2026 · 11 декабря 2026');
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
  const occ = (iso,action='toggle') => page.locator('[data-a='+action+'][data-id$="~r~'+iso+'"]');
  await expect(occ('2026-12-06')).toHaveText('Оплачено');
  for(const d of ['2026-12-01','2026-12-06']){
    await occ(d).click();
    await page.getByRole('button',{name:'Записать новую оплату'}).click();
    await page.locator('#ov .sheet form button[type=submit]').click();
  }
  expect(await run(page,()=>S.entries.map(e=>[e.rid,e.recurOn,e.date]))).toEqual(await run(page,()=>[
    [S.recur[0].id,'2026-12-01','2026-12-01'],[S.recur[0].id,'2026-12-06','2026-12-01']
  ]));
  await page.locator('[data-a=fold][data-v=planBillsMarked]').click();
  await occ('2026-12-01').click();
  expect(await run(page,()=>S.entries.map(e=>e.recurOn))).toEqual(['2026-12-06']);
  await occ('2026-12-01','markSkip').first().click();
  await expect(occ('2026-12-01')).toHaveCount(0);
  expect(await run(page,()=>plannedItems(T,12).filter(e=>e.kind==='out').map(e=>e.date))).toEqual(['2026-12-11']);
  expect(await run(page,()=>recurFact(recurOccKey(S.recur[0].id,'2026-12-06'),'2026-12'))).toBe(400);
});

test('переключение старого правила на точные даты хранит предыдущие оплаченные месяцы',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2026-12-09';S.planFrom='2026-10-01';S.recur=[{id:'r',name:'Прежний платёж',amt:400,cat:'other',day:5}];
    S.entries=[{id:'old',rid:'r',type:'e',amt:400,date:'2026-12-07',cat:'other',acc:'m'}];render()
  });
  await page.locator('.plan-bills [data-a=editPlan][data-id=r]').first().click();
  await page.selectOption('#p_every','custom');
  await page.fill('#p_repeat_n','20');
  await page.selectOption('#p_repeat_unit','day');
  await page.fill('#p_repeat_first','2026-12-11');
  await page.locator('#fm button[type=submit]').click();
  const a=await run(page,()=>[
    recurRows('2026-12').map(r=>[itemDate('r',r,'2026-12'),doneFor('rid',r.id,'2026-12')]),
    plannedItems(T,40).filter(e=>e.kind==='out').map(e=>e.date),
    S.entries.map(e=>[e.id,e.rid,e.date]),
  ]);
  expect(a).toEqual([[['2026-12-05',true],['2026-12-11',false],['2026-12-31',false]],['2026-12-11','2026-12-31'],[['old','r','2026-12-07']]]);
});

test('точные платежи входят в прогноз по каждому дню и не учитываются повторно после оплаты',async({page})=>{
  await open(page);
  const a=await run(page,()=>{
    T='2026-12-01';S.accounts[0].start=0;S.planFrom=T;
    S.incomes=[{id:'p',day:1,amt:10000,scheduled:'2026-12-01',acc:'m'},{id:'q',day:20,amt:10000,scheduled:'2026-12-20',acc:'m'}];
    S.recur=[{id:'r',name:'Дневной',amt:400,cat:'other',day:3,repeat:{n:5,unit:'day',first:'2026-12-03',from:T}}];
    S.entries=[{id:'paid',rid:'r',recurOn:'2026-12-03',date:T,type:'e',amt:400,cat:'other',acc:'m'}];
    S.markSkip=['r:'+recurOccKey('r','2026-12-08')+':2026-12'];
    var events=plannedItems(T,20).filter(e=>e.kind==='out').map(e=>[e.date,e.amt]);
    var row=potUpcoming(null,null,null,true).rows[0];
    return {events,room:row.room,monthly:fullPlan().fixed};
  });
  expect(a.events).toEqual([['2026-12-13',400],['2026-12-18',400]]);
  expect(a.room).toBe(920000);
  expect(a.monthly).toBe(5*400);
});

test('перенос даты вперёд сохраняет уже отмеченные оплаты старого графика',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2026-12-09';S.planFrom='2026-12-01';
    S.recur=[{id:'r',name:'Старый интервал',amt:400,cat:'other',day:1,repeat:{n:5,unit:'day',first:'2026-12-01',from:'2026-12-01'}}];
    S.entries=[{id:'pre',rid:'r',recurOn:'2026-12-11',type:'e',amt:400,date:'2026-12-08',cat:'other',acc:'m'}];render()
  });
  await page.locator('.plan-bills [data-a=editPlan][data-id=r]').first().click();
  await page.fill('#p_repeat_n','20');await page.fill('#p_repeat_first','2026-12-15');
  await page.locator('#fm button[type=submit]').click();
  expect(await run(page,()=>[
    recurRows('2026-12').map(r=>[r.recurOn,doneFor('rid',r.id,'2026-12')]),
    plannedItems(T,20).filter(e=>e.kind==='out').map(e=>e.date),S.entries[0].date
  ])).toEqual([[['2026-12-01',false],['2026-12-06',false],['2026-12-11',true],['2026-12-15',false]],['2026-12-15'],'2026-12-08']);
});

test('один совпадающий график копилки не даёт второй резерв, но отдельный платёж не исчезает',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.potPlans.a={kind:'bill',amt:1000,since:T,due:T,freq:'5d'};
    S.recur=[{id:'one',name:'Платёж',amt:1000,day:1,acc:'a',repeat:{first:T,n:5,unit:'day'}}];
    const matched=fullPlan();
    S.recur.push({...S.recur[0],id:'two',name:'Отдельный платёж'});
    const both=fullPlan();
    return [matched.save,matched.fromAcc,both.save,both.fromAcc];
  });
  expect(x).toEqual([0,7000,7000,14000]);
});

test('оплата в другой валюте привязана к своей дате, соседняя дата остаётся неоплаченной',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.cur='RUB';S.mrate={USD:100};RT=null;
    S.recur=[{id:'fx',name:'Платёж в долларах',amt:4,cur:'USD',cat:'other',day:1,repeat:{n:5,unit:'day',first:T,from:T}}];
    itab='payments';render();
  });
  const button = d => page.locator('[data-a=toggle][data-id="fx~r~'+d+'"]');
  await button('2026-12-01').click();
  await page.getByRole('button',{name:'Записать новую оплату'}).click();
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await page.locator('#ov .sheet form button[type=submit]').first().click();
  expect(await run(page,()=>[S.entries.length,S.entries[0].rid,S.entries[0].recurOn,S.entries[0].oc,S.entries[0].oa]))
    .toEqual([1,'fx','2026-12-01','USD',4]);
  await expect(button('2026-12-06')).toHaveText('Оплачено');
});

test('пропуск последнего месяца не закрывает другие даты того же договора',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.planFrom='2026-11-01';
    S.recur=[{id:'r',name:'График',amt:400,cat:'other',day:21,repeat:{n:5,unit:'day',first:'2026-11-21',from:'2026-11-21'}}];
    itab='payments';render();
  });
  const previous = page.locator('.plan-bills').locator('.plan-date-item[data-plan-date^="2026-11"]');
  await previous.locator('[data-a=markSkip][data-id="r~r~2026-11-21"]').click();
  await expect(previous.locator('[data-a=markSkip][data-id="r~r~2026-11-26"]')).toBeVisible();
  await previous.locator('[data-a=toggle][data-id="r~r~2026-11-26"]').click();
  await page.getByRole('button',{name:'Записать новую оплату'}).click();
  await page.locator('#ov .sheet form button[type=submit]').click();
  await expect(previous).toHaveCount(0);
  // Касса = сегодня (T=2026-12-01); срок остаётся в recurOn.
  expect(await run(page,()=>[S.entries[0].date, S.entries[0].recurOn,S.markSkip[0]]))
    .toEqual(['2026-12-01','2026-11-26','r:r~r~2026-11-21:2026-11']);
  await expect(page.locator('[data-a=toggle][data-id="r~r~2026-12-01"]')).toHaveText('Оплачено');
});

test('отмена отметки точной даты отвязывает существующую трату, а не удаляет её',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.recur=[{id:'r',name:'Платёж',amt:400,cat:'other',day:1,repeat:{n:5,unit:'day',first:T,from:T}}];
    S.entries=[{id:'existing',type:'e',amt:400,date:T,note:'Трата из выписки',cat:'other',acc:'m'}];
    itab='payments';render();
  });
  const button = page.locator('[data-a=toggle][data-id="r~r~2026-12-01"]');
  await button.click();
  await page.getByRole('button',{name:'Выбрать из истории'}).click();
  await page.locator('#ov .sheet').getByRole('button',{name:/Трата из выписки/}).click();
  expect(await run(page,()=>[S.entries.length,S.entries[0].rid,S.entries[0].recurOn]))
    .toEqual([1,'r','2026-12-01']);
  await page.locator('[data-a=fold][data-v=planBillsMarked]').click();
  await button.click();
  expect(await run(page,()=>S.entries.map(({upd,...e})=>e))).toEqual([{id:'existing',type:'e',amt:400,date:'2026-12-01',note:'Трата из выписки',cat:'other',acc:'m'}]);
  await expect(button).toHaveText('Оплачено');
});
