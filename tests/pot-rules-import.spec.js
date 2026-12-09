const {test, expect} = require('@playwright/test');
async function open(page){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('test injection marker missing');
    const setup=()=>{
      T='2026-12-01';S.demo=false;S.simple=false;S.setup=1;S.onb=1;
      S.planFrom=T;S.rare=[];S.recur=[];S.carry=[];S.ruleZero={};S.payoutPrefs={};S.payAllSave={};S.skips=[];S.entries=[];S.rules=[];S.potPlans={};
      S.accounts=[{id:'m',type:'main',start:50000,name:'Карта'},{id:'a',type:'save',start:0,name:'Первая копилка'},{id:'b',type:'save',start:0,name:'Вторая копилка'}];
      S.incomes=[{id:'first',name:'Первая выплата',day:10,scheduled:'2026-12-10',amt:22000,acc:'m'},{id:'second',name:'Вторая выплата',day:20,scheduled:'2026-12-20',amt:22000,acc:'m'}];
    };
    await route.fulfill({response,body:html.replace(marker,'window.potTestSetup='+setup+';window.potTest=(f)=>eval(f)();\n'+marker)});
  });
  await page.goto('/index.html');
  await run(page,()=>potTestSetup());
}
function run(page,f){return page.evaluate(js=>potTest(js), '('+f.toString()+')')}


function importFile(page,changes){
  const payload={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes};
  return page.evaluate(o=>potTest('()=>importPlanText('+JSON.stringify(JSON.stringify(o))+')'),payload);
}
function pickJson(page,file){
  return page.locator('#pl_file').setInputFiles({name:'rules.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
}
test('предпросмотр и импорт обновляют только выбранные правила и сохраняют историю',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.accounts.push({id:'debt',type:'debt',start:-2000,name:'Пример долга'});
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Аванс'},{id:'other',acc:'b',amt:300,day:20,name:'Оставить'},{id:'hist',acc:'a',amt:321,day:20,name:'История',retiredAt:T}];
    S.payoutPrefs={'day:10':{mode:'all'}};
    S.entries=[{id:'past',type:'t',amt:950,date:'2026-11-10',payYm:'2026-11',rule:'one',from:'m',to:'a'}];
    S.recur=[{id:'bill',name:'Обычный платёж',amt:80,day:6}];
  });
  const unrelated=()=>run(page,()=>JSON.stringify([S.entries,S.accounts,S.incomes,S.recur,S.payoutPrefs,S.planFrom,S.rules[1],S.rules[2]]));
  const before=await unrelated();
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[
    {account:'Первая копилка',kind:'payout',day:10,amount:1100,after:'Пример долга'},
    {account:'Первая копилка',kind:'payout',day:20,amount:400}
  ]};
  const dialog=page.locator('.dlg[role=dialog]');
  await pickJson(page,file);
  await expect(dialog).toContainText('после закрытия долга');
  expect(await run(page,()=>S.rules[0].amt)).toBe(950);
  await dialog.getByRole('button',{name:'Не менять'}).click();
  expect(await run(page,()=>S.rules[0].amt)).toBe(950);
  await pickJson(page,file);
  await dialog.getByRole('button',{name:'Применить'}).click();
  await expect(dialog).not.toBeVisible();
  expect(await unrelated()).toBe(before);
  const x=await run(page,()=>S.rules);
  expect(x[0]).toMatchObject({id:'one',amt:1100,after:'debt'});
  expect(x[3]).toMatchObject({acc:'a',day:20,amt:400,startsAt:'2026-12-01'});
  await pickJson(page,file);
  await dialog.getByRole('button',{name:'Готово'}).click();
  expect(await run(page,()=>S.rules)).toEqual(x);
});

test('файл может задать регулярный платёж через год, но не удаляет старые правила',async({page})=>{
  await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:700,day:10,name:'Как раньше'}]});
  const saving=importFile(page,[{account:'Первая копилка',kind:'bill',amount:6000,freq:'12m',due:'2027-12-01'}]);
  const dialog=page.locator('.dlg[role=dialog]');
  await expect(dialog).toContainText('вместо будущих ручных пополнений');
  await dialog.getByRole('button',{name:'Применить'}).click();await saving;
  expect(await run(page,()=>[potPlan('a'),S.rules[0].id])).toEqual([{kind:'bill',amt:6000,since:'2026-12-01',freq:'12m',due:'2027-12-01'},'one']);
});

test('неизвестный счёт пропускается; конфликт в самом файле или цикл не меняют данные',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    const f=(changes)=>{try{return preparePotRulesUpdate({app:'schitalochka-pot-rules',v:1,currency:'RUB',changes}).skipped.join('; ')}catch(e){return e.message}};
    const r={account:'Первая копилка',kind:'payout',amount:700,day:10};
    return [f([r,{...r,account:'Неизвестно'}]),f([r,{...r,kind:'month'}]),
      f([{...r,after:'Вторая копилка'},{...r,account:'Вторая копилка',after:'Первая копилка'}]),S.rules.length,Object.keys(S.potPlans).length];
  });
  expect(x[0]).toContain('нет подходящего активного счёта');expect(x[1]).toContain('несовместимые');expect(x[2]).toContain('ждут друг друга');expect(x.slice(3)).toEqual([0,0]);
});

test('этап из плана выбирается явно и проверяется по цели и остатку долга',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.accounts[1].goal=200;
    S.accounts.push({id:'debt',type:'debt',start:-100,name:'Долг'});
  });
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',milestones:{goalAccount:'Первая копилка',goal:200,debtAccount:'Долг'},
    stages:[500,700,1200].map((amount,i)=>({label:'Этап '+(i+1),changes:[{account:'Вторая копилка',kind:'payout',day:10,amount}]}))};
  await page.setViewportSize({width:320,height:680});await pickJson(page,file);
  await page.getByRole('button',{name:'Этап 2'}).click();
  await expect(page.getByText(/сейчас подходит этап «Этап 1»/)).toBeVisible();
  expect(await run(page,()=>S.rules.length)).toBe(0);
  await page.getByRole('button',{name:'Этап 1'}).click();
  const confirm=page.locator('.dlg[role=dialog]');
  await expect(confirm).toContainText('500');
  await confirm.getByRole('button',{name:'Применить'}).click();
  expect(await run(page,()=>S.rules[0].amt)).toBe(500);
  await run(page,()=>{S.accounts[1].start=200});
  await pickJson(page,file);await page.getByRole('button',{name:'Этап 2'}).click();
  await expect(confirm).toContainText('700');
  await confirm.getByRole('button',{name:'Применить'}).click();
  expect(await run(page,()=>[S.rules.length,S.rules[0].amt])).toEqual([1,700]);
});

test('импорт добавляет только отсутствующие платежи и сохраняет существующие записи и настройки',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2026-12-09';
    S.recur=[{id:'exists',name:'Существующий',amt:700,day:25,acc:'a',cat:'other'}];
    S.entries=[{id:'old',rid:'exists',type:'e',amt:700,date:'2026-11-25',acc:'a'}];
  });
  const from=await run(page,()=>[S.recur[0],JSON.stringify(S.entries),JSON.stringify(S.accounts)]);
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[{account:'Первая копилка',kind:'payout',day:10,amount:200}],payments:[
    {name:'Новое имя',aliases:['Существующий'],account:'Первая копилка',amount:900,first:'2026-12-25',every:1,cat:'other'},
    {name:'Регулярный',account:'Первая копилка',amount:800,first:'2026-12-03',every:1,cat:'rent'},
    {name:'Раз в два месяца',account:'Первая копилка',amount:2500,first:'2026-12-25',every:2,cat:'health'},
    {name:'Счёт отсутствует',account:'Неизвестный',amount:100,first:'2026-12-18',every:1}
  ]};
  const dialog=page.locator('.dlg[role=dialog]');
  await pickJson(page,file);
  await expect(dialog).toContainText('Оставить как есть: «Новое имя»');
  await expect(dialog).toContainText('Не добавлять «Счёт отсутствует»');
  await expect(dialog).toContainText('3 января 2027');
  expect(await run(page,()=>S.recur.length)).toBe(1);
  await dialog.getByRole('button',{name:'Применить'}).click();
  const after=await run(page,()=>[S.recur[0],JSON.stringify(S.entries),JSON.stringify(S.accounts),S.recur.length,
    dueIn(S.recur[1],'2026-12'),dueIn(S.recur[1],'2027-01'),dueIn(S.recur[2],'2027-01'),dueIn(S.recur[2],'2027-02')]);
  expect(after).toEqual(from.concat([3,false,true,false,true]));
  await pickJson(page,file);
  await expect(dialog).toContainText('Оставить как есть: «Регулярный»');
  await dialog.getByRole('button',{name:'Готово'}).click();
  expect(await run(page,()=>[S.recur.length,S.rules.length])).toEqual([3,1]);
});

test('сохраняет несколько действующих планов, показывает все пропуски и применяет остальное только после ОК',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.accounts.push({id:'c',type:'save',start:0,name:'Третья копилка'});
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Прежнее'}];
    S.potPlans.a={kind:'month',amt:600,since:T};
    S.potPlans.b={kind:'bill',amt:2400,freq:'12m',due:'2027-10-10',since:T};
  });
  const snapshot=()=>run(page,()=>[S.rules.length,JSON.stringify(S.rules[0]),JSON.stringify(S.potPlans),S.recur.length]);
  const before=await snapshot();
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[
    {account:'Первая копилка',kind:'payout',day:10,amount:900},
    {account:'Первая копилка',kind:'payout',day:20,amount:1000},
    {account:'Вторая копилка',kind:'payout',day:10,amount:400},
    {account:'Неизвестный',kind:'payout',day:10,amount:200},
    {account:'Третья копилка',kind:'payout',day:10,amount:300},
  ],payments:[{name:'Пример',account:'Вторая копилка',amount:200,first:'2027-10-10',every:12}]};
  await pickJson(page,file);
  const dialog=page.locator('.dlg[role=dialog]');
  await expect(dialog).toContainText('Не трогаем');
  for(const name of ['Первая копилка','Вторая копилка','Неизвестный','Третья копилка','Пример'])await expect(dialog).toContainText(name);
  expect(await dialog.getByText('Первая копилка', {exact:false}).count()).toBe(1);
  expect(await snapshot()).toEqual(before);
  await dialog.getByRole('button',{name:'Не менять'}).click();expect(await snapshot()).toEqual(before);
  await pickJson(page,file);
  await dialog.getByRole('button',{name:/^Применить$|^Сохранить как есть$/}).click();
  expect(await snapshot()).toEqual([2,before[1],before[2],1]);
  await pickJson(page,file);
  await expect(dialog.getByRole('button',{name:'Готово'})).toBeVisible();
  expect(await snapshot()).toEqual([2,before[1],before[2],1]);
});

test('явная замена расчёта по цели: предпросмотр, нет дубля из уже разложенной выплаты, старые ID сохранены',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2026-12-10';
    S.rules=[{id:'one',acc:'a',amt:950,day:25,name:'Старое правило'},{id:'other',acc:'b',amt:300,day:20,name:'Оставить'}];
    S.potPlans.a={kind:'month',amt:600,since:'2026-12-01'};
    const key=payKey(incomeRowsForPeriod('2026-12').find(r=>+r.day===10));
    S.entries=[{id:'past',type:'t',amt:300,date:T,payYm:'2026-12',payKey:key,rule:potSmartId('a',key),from:'m',to:'a'}];
  });
  const read=()=>run(page,()=>[S.rules,JSON.stringify(S.potPlans),JSON.stringify(S.entries)]);
  const before=await read();
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[
    {account:'Первая копилка',kind:'payout',day:10,amount:900},
    {account:'Первая копилка',kind:'payout',day:20,amount:1100}
  ]};
  const dialog=page.locator('.dlg[role=dialog]');
  await pickJson(page,file);
  await expect(dialog).toContainText('оставим текущий расчёт по цели');
  await dialog.getByRole('button',{name:'Посмотреть замену правил'}).click();
  await expect(dialog).toContainText(/600.*→ суммы по дням/);
  expect(await read()).toEqual(before);
  await dialog.getByRole('button',{name:'Не менять'}).click();
  expect(await read()).toEqual(before);
  await pickJson(page,file);
  await dialog.getByRole('button',{name:'Посмотреть замену правил'}).click();
  await dialog.getByRole('button',{name:/Применить замены|Сохранить как есть/}).click();
  const a=await read();
  expect(a[2]).toBe(before[2]);
  expect(a[0][0]).toMatchObject({id:'one',retiredAt:'2026-12-10'});
  expect(a[0][1]).toEqual(before[0][1]);
  expect(a[0].slice(2).map(r=>[r.acc,r.day,r.amt,r.startsAt])).toEqual([['a',10,900,'2026-12-11'],['a',20,1100,'2026-12-10']]);
  expect(JSON.parse(a[1]).a).toMatchObject({kind:'month',amt:600,disabled:true});
});

test('явная замена ручных правил только указанной копилки отключает лишние дни с сохранением ID',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Старое правило'},
      {id:'retire',acc:'a',amt:770,day:25,name:'Лишний день'},{id:'other',acc:'b',amt:300,day:20,name:'Оставить'}];
  });
  const file={app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[{account:'Первая копилка',kind:'payout',day:10,amount:900}]};
  const dialog=page.locator('.dlg[role=dialog]');
  await pickJson(page,file);
  await dialog.getByRole('button',{name:'Посмотреть замену правил'}).click();
  await expect(dialog).toContainText('больше не действуют прежние правила (1)');
  await dialog.getByRole('button',{name:/Применить замены|Сохранить как есть/}).click();
  expect(await run(page,()=>S.rules.map(r=>[r.id,r.amt,r.retiredAt||null]))).toEqual([
    ['one',900,null],['retire',770,'2026-12-01'],['other',300,null]
  ]);
});

test('платежи с длинным месячным интервалом видны в расписании до трёх лет',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    return [24,30,36].map(n=>{
      const r={name:'Пример',every:n,from:'2026-12',day:31};
      const next=nextDueYM(r,'2027-01');
      return [dueIn(r,'2027-01'),next,itemDate('r',r,next)];
    });
  });
  expect(x).toEqual([[false,'2028-12','2028-12-31'],[false,'2029-06','2029-06-30'],[false,'2029-12','2029-12-31']]);
  await run(page,()=>{sh={k:'r',d:{every:30}};planSheet()});
  await expect(page.getByLabel('Как часто платить?')).toHaveValue('30');
});

test('на узком экране импорт показывает короткую сводку и открывает только один список',async({page})=>{
  await page.setViewportSize({width:320,height:600});
  await open(page);
  const changes=Array.from({length:25},(_,i)=>({account:'Первая копилка',kind:'payout',day:i+1,amount:10}));
  changes.push({account:'Несуществующая копилка',kind:'payout',day:10,amount:10});
  const before=await run(page,()=>JSON.stringify([S.accounts,S.rules,S.entries,S.incomes]));
  const pending=importFile(page,changes);
  const dialog=page.getByRole('dialog');
  const changesHeading=dialog.getByText('Обновим пополнения · 25',{exact:true});
  const skippedHeading=dialog.getByText('Не трогаем · 1',{exact:true});
  await expect(changesHeading).toBeVisible();
  expect(await dialog.locator('details[open]').count()).toBe(0);
  expect((await dialog.locator('.box').boundingBox()).height).toBeLessThan(430);
  await changesHeading.click();
  await expect(dialog.locator('details[open] li')).toHaveCount(25);
  await skippedHeading.click();
  await expect(dialog.locator('details[open] li')).toHaveCount(1);
  await expect(dialog.getByText(/нет подходящего активного счёта/)).toBeVisible();
  await dialog.getByRole('button',{name:'Не менять'}).click();
  await pending;
  expect(await run(page,()=>JSON.stringify([S.accounts,S.rules,S.entries,S.incomes]))).toBe(before);
});
