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

async function plan(page){
  await run(page,()=>{closeSheet();tab='home';itab='pay';ptab='m';render()});
  await page.locator('.tabs [data-a="tab"][data-v="plan"]').click();
}
test('первый экран плана показывает выплату и путь к платежам и копилкам',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.recur=[
      {id:'direct',name:'Обязательный',amt:2000,day:12},
      {id:'fromPot',name:'Из резерва',amt:100,day:13,acc:'b'},
      {id:'later',name:'После следующей выплаты',amt:400,day:25}
    ];
    S.rules=[{id:'one',acc:'a',amt:900,day:10,name:'В резерв'}];
    S.potPlans.b={kind:'month',amt:3000,since:T};
  });
  const before=await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans,S.recur]));
  await plan(page);
  const card=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(card).toContainText('10 декабря 2026');
  await expect(card).toContainText(/На платежи из свободных2.000/);
  await expect(card).toContainText(/В копилки и на долги2.400/);
  await expect(card).toContainText(/Останется на жизнь17.600/);
  const menu=page.getByRole('group',{name:'Разделы плана'});
  expect((await card.boundingBox()).y).toBeLessThan((await menu.boundingBox()).y);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await card.getByRole('button',{name:'Что оплатить'}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet).toContainText('Обязательный');
  await expect(sheet).toContainText('Из резерва');
  await expect(sheet).not.toContainText('После следующей выплаты');
  await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
  await card.getByRole('button',{name:'Что отложить'}).click();
  await expect(page.getByRole('heading',{name:'План пополнений'})).toBeVisible();
  await page.locator('.tabs [data-a="tab"][data-v="home"]').click();
  await page.locator('.tabs [data-a="tab"][data-v="plan"]').click();
  await expect(card).toBeVisible();
  expect(await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans,S.recur]))).toBe(before);
});

test('без дохода есть следующий шаг; режим «Всё в копилки» не обещает деньги на жизнь',async({page})=>{
  await open(page);
  await run(page,()=>{S.incomes=[]});
  await plan(page);
  const card=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(card.getByRole('button',{name:'Добавить доход'})).toBeVisible();
  await expect(card).not.toContainText('Останется на жизнь');
  await run(page,()=>{
    potTestSetup();
    S.payoutPrefs={'day:10':{mode:'all'}};
    render();
  });
  await expect(card).toContainText(/В копилки и на долги22.000/);
  await expect(card).toContainText(/Останется на жизнь0/);
});

test('после импорта видно короткий итог и новый прогноз, а не только тост',async({page})=>{
  await open(page);
  await pickJson(page,{app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[{account:'Первая копилка',kind:'payout',day:10,amount:2000}]});
  const confirm=page.locator('.dlg[role=dialog]');
  await expect(confirm).toContainText('Первая копилка');
  await confirm.getByRole('button',{name:/^Применить$|^Сохранить как есть$/}).click();
  const done=page.getByRole('status').filter({hasText:'План из файла применён'});
  await expect(done).toContainText('Пополнения обновлены');
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText(/Останется на жизнь20.000/);
  await done.getByRole('button',{name:'Закрыть итог импорта'}).click();
  await expect(done).toHaveCount(0);
  expect(await run(page,()=>S.rules[0].amt)).toBe(2000);
});

test('две выплаты в день считаются вместе: платежи и правила не задваиваются',async({page})=>{
  await open(page);
  const r=await run(page,()=>{
    S.incomes.push({id:'extra',name:'Ещё выплата',day:10,scheduled:'2026-12-10',amt:3000,acc:'m'});
    S.recur=[{id:'bill',name:'Платёж',amt:1000,day:11}];
    S.rules=[{id:'rule',name:'Копилка',acc:'a',amt:1000,day:10}];
    const d=planNearestPayday();
    return [d.names.length,d.gross,d.bills,d.setAside,d.life];
  });
  expect(r).toEqual([2,2500000,100000,100000,2300000]);
});
