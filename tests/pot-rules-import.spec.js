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
  await expect(dialog).toHaveCount(0);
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

test('файл с неизвестным счётом, конфликтующими способами или круговым условием не меняет ничего',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    const f=(changes)=>{try{preparePotRulesUpdate({app:'schitalochka-pot-rules',v:1,currency:'RUB',changes});return 'unexpected'}catch(e){return e.message}};
    const r={account:'Первая копилка',kind:'payout',amount:700,day:10};
    return [f([r,{...r,account:'Неизвестно'}]),f([r,{...r,kind:'month'}]),
      f([{...r,after:'Вторая копилка'},{...r,account:'Вторая копилка',after:'Первая копилка'}]),S.rules.length,Object.keys(S.potPlans).length];
  });
  expect(x[0]).toContain('Не найден счёт');expect(x[1]).toContain('несовместимые');expect(x[2]).toContain('ждут друг друга');expect(x.slice(3)).toEqual([0,0]);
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
