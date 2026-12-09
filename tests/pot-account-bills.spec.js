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
    S.recur=[
      {id:'late',name:'Хранилище',amt:1000,day:26,acc:'s',cat:'other',repeat:{first:'2027-01-26',n:1,unit:'year'}},
      {id:'soon',name:'Интернет',amt:950,day:6,acc:'s',cat:'other'},
      {id:'out',name:'Не из копилки',amt:100,day:25,acc:'m',cat:'other'}
    ];
    S.markSkip=[];S.entries=[];closeSheet(true);NAV.sheet=false;tab='plan';itab='save';render();
  });
}

test('карточка показывает только связанные оплаты, месяцы вперёд и план пополнений',async({page})=>{
  await page.setViewportSize({width:320,height:680});await example(page);
  await expect(page.locator('[data-pot-overview=s]')).toContainText('Интернет · 6 января 2027');
  await page.getByRole('button',{name:'Платежи из копилки Сервисы'}).click();
  const payments=sheet(page).getByRole('region',{name:'Платить',exact:true});
  await expect(payments.getByRole('button',{name:/Интернет.*6 января 2027.*каждый месяц.*950/})).toBeVisible();
  await expect(payments.getByRole('button',{name:/Хранилище.*26 января 2027.*раз в год.*1.000/})).toBeVisible();
  await expect(payments).not.toContainText('Не из копилки');
  await expect(sheet(page).getByRole('heading',{name:'Откладывать',exact:true})).toBeVisible();
  expect(await sheet(page).evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('пропуск или досрочная оплата не остаются ближайшей датой',async({page})=>{
  await example(page);
  await run(page,()=>{
    S.recur[0].repeat={first:'2026-12-10',n:1,unit:'year'};
    S.entries=[{id:'early',type:'e',date:T,amt:1000,rid:'late',recurOn:'2026-12-10',acc:'s',cat:'other'}];
    S.markSkip=['r:soon:2027-01'];
    accountDetails('s');
  });
  const payments=sheet(page).getByRole('region',{name:'Платить',exact:true});
  await expect(payments).toContainText('6 февраля 2027');
  await expect(payments).toContainText('10 декабря 2027');
  await expect(payments).not.toContainText('6 января 2027');
  await expect(payments).not.toContainText('10 декабря 2026');
});

test('из копилки можно править общий платёж и добавить новый на этот счёт',async({page})=>{
  await example(page);
  await page.getByRole('button',{name:'Платежи из копилки Сервисы'}).click();
  await sheet(page).getByRole('button',{name:/Хранилище.*руб|Хранилище.*2027/}).click();
  await expect(sheet(page).locator('#p_acc')).toHaveValue('s');
  await sheet(page).locator('#p_repeat_first').fill('2027-03-19');
  await sheet(page).getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(sheet(page)).toContainText('19 марта 2027');
  await sheet(page).getByRole('button',{name:'Добавить платёж',exact:true}).click();
  await expect(sheet(page).locator('#p_acc')).toHaveValue('s');
  await expect(sheet(page).locator('#p_repeat_first')).toHaveValue('');
  await sheet(page).getByRole('button',{name:'Отмена',exact:true}).click();
  await expect(sheet(page).getByRole('heading',{name:'Сервисы'})).toBeVisible();
  await sheet(page).getByRole('button',{name:'Добавить платёж',exact:true}).click();
  await sheet(page).locator('#p_name').fill('Сервис');
  await sheet(page).locator('#p_amt').fill('680');
  await sheet(page).locator('#p_repeat_first').fill('2026-12-22');
  await sheet(page).getByRole('button',{name:'Сохранить',exact:true}).click();
  expect(await run(page,()=>({num:S.recur.length,old:S.recur.find(r=>r.id==='late').repeat.first,
    created:S.recur.find(r=>r.name==='Сервис').acc,topups:S.rules.length}))).toEqual({num:4,old:'2027-03-19',created:'s',topups:1});
  await sheet(page).getByRole('button',{name:'Закрыть',exact:true}).click();
  await page.getByRole('button',{name:'Платежи',exact:true}).click();
  await expect(page.locator('.plan-bills')).toContainText('Сервис');
});
