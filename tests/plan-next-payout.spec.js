const {test, expect} = require('@playwright/test');
async function open(page){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('test injection marker missing');
    const setup=()=>{
      T='2026-12-01';S.g2L=1;S.demo=false;S.simple=false;S.setup=1;S.onb=1;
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
  await run(page,()=>{closeSheet();tab='home';itab='near';render()});
  await page.locator('.tabs [data-a="tab"][data-v="plan"]').click();
}
async function planBack(page){
  const back=page.getByRole('button',{name:'Назад к плану'});
  if(await back.count())await back.click();
  else await plan(page);
}
async function openMore(page){
  const more=page.locator('details.plan-more');
  if(!(await more.getAttribute('open')))await more.locator('summary').click();
  return more;
}

test('хаб Плана: ближайшая выплата без раскладки, события и три входа на 320 px',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.planFrom='2026-11-01';
    S.recur=[
      {id:'past',name:'Интернет',amt:700,day:28,importStart:'2026-11'},
      {id:'direct',name:'Обязательный',amt:2000,day:12},
      {id:'fromPot',name:'Из резерва',amt:100,day:13,acc:'b'},
      {id:'later',name:'Реже',amt:400,day:25,every:30,from:'2028-07',importStart:'2028-07'}
    ];
    S.rules=[{id:'one',acc:'a',amt:900,day:10,name:'В резерв'}];
    S.potPlans.b={kind:'month',amt:3000,since:T};
  });
  const before=await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans,S.recur]));
  await plan(page);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(page.getByRole('heading',{name:'План по выплатам'})).toHaveCount(0);
  await expect(page.getByRole('group',{name:'Месяц плана'})).toHaveCount(0);
  await expect(next).toContainText('10 декабря');
  await expect(next).toContainText('Первая выплата');
  await expect(next).toContainText(/22.000/);
  await expect(next).not.toContainText('Поступит');
  await expect(next).not.toContainText('Останется на жизнь');
  await next.getByRole('button',{name:/Как разложится/}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Первая копилка');
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/details-320.png'});
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  const menu=page.getByRole('group',{name:'Разделы плана'});
  await expect(menu.getByRole('button')).toHaveText(['Доходы','Платежи','Копилки']);
  await expect(page.getByText('Дальше по датам')).toBeVisible();
  await expect(page.locator('details.plan-more summary')).toContainText('Ещё в плане');
  if(process.env.PLAN_SCREEN_DIR){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/near-320.png'});}
  await menu.getByRole('button',{name:'Платежи',exact:true}).click();
  await expect(page.getByRole('heading',{name:'К оплате'})).toBeVisible();
  await expect(page.locator('.plan-bills')).toContainText('Копилка «Вторая копилка»');
  await expect(page.locator('.plan-bills')).not.toContainText('Первая выплата');
  await expect(page.getByRole('heading',{name:'Настройки платежей'})).toHaveCount(0);
  const addBill=page.locator('.plan-bills > button.plan-bills-add');
  await expect(addBill).toBeVisible();
  const headBox=await page.getByRole('heading',{name:'К оплате'}).boundingBox();
  const addBox=await addBill.boundingBox();
  const firstBill=await page.locator('.plan-bills [data-bill-occurrence]').first().boundingBox();
  expect(addBox.y).toBeGreaterThan(headBox.y-4);
  expect(addBox.y+addBox.height).toBeLessThan(firstBill.y+1);
  expect(addBox.y-headBox.y).toBeLessThan(72);
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/payments-320.png'});
  await expect(page.getByRole('heading',{name:'Позже',exact:true})).toBeVisible();
  await expect(page.locator('[data-plan-date="2028-07-25"]')).toContainText('Реже');
  await planBack(page);
  await menu.getByRole('button',{name:'Копилки'}).click();
  await expect(page.getByRole('button',{name:/Мои правила/})).toBeVisible();
  await expect(page.locator('.pot-configured-next')).toContainText('Первая выплата');
  await page.locator('.pot-configured-next [data-a=potPayoutDetail]').first().click();
  await expect(page.locator('#ov .sheet')).toContainText('Первая копилка');
  await expect(page.locator('#ov .sheet')).toContainText('По правилу');
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await expect(page.locator('#app')).not.toContainText('Автопополнение копилок');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await planBack(page);
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await expect(page.locator('.plan-grid')).toBeVisible();
  await page.getByRole('button',{name:'Следующий месяц'}).click();
  await expect(page.getByRole('heading',{name:/Январь 2027/})).toBeVisible();
  await page.getByRole('button',{name:'Предыдущий месяц'}).click();
  await page.getByRole('button',{name:/^12 декабря 2026/}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Обязательный');
  expect(await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans,S.recur]))).toBe(before);
});

test('узкий экран: настройки раскладки разнесены по коротким окнам',async({page})=>{
  await page.setViewportSize({width:390,height:740});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:900,day:10,name:'В резерв'}];S.incomes=[]});
  await plan(page);
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  await expect(page.locator('.pot-configured-next')).toContainText('Нет ожидаемых выплат с суммой');
  await expect(page.locator('.pot-configured-next')).not.toContainText(/0\s*₽/);
  await page.getByRole('button',{name:/Мои правила/}).click();
  await page.locator('#ov .sheet').getByRole('button',{name:'Все дни выплат'}).click();
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:/Выплата 10-го/}).click();
  await expect(sheet.getByText('Если пришло больше')).toBeVisible();
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/payout-settings-390.png'});
  await sheet.getByRole('button',{name:'Часть в копилки'}).click();
  await expect(sheet.getByText('Если пришло больше')).toHaveCount(0);
  await sheet.getByRole('button',{name:'Всё в копилки',exact:true}).click();
  await expect(sheet.getByLabel('Сверх правил')).toBeVisible();
  await sheet.getByRole('button',{name:'Назад'}).click();
  await sheet.getByRole('button',{name:'Если пришло меньше'}).click();
  await expect(sheet.getByLabel('Для кого настройка')).toBeVisible();
  await expect(sheet.getByLabel('Если денег не хватило')).toBeVisible();
  expect(await page.evaluate(()=>document.querySelector('#ov .sheet').scrollWidth<=document.querySelector('#ov .sheet').clientWidth+1)).toBe(true);
  expect(await run(page,()=>resolvePayoutPref(10).mode)).toBe('all');
});
test('после импорта видно короткий итог и новый прогноз, а не только тост',async({page})=>{
  await open(page);
  await pickJson(page,{app:'schitalochka-pot-rules',v:1,currency:'RUB',changes:[{account:'Первая копилка',kind:'payout',day:10,amount:2000},{account:'Неизвестный счёт',kind:'payout',day:10,amount:10}]});
  const confirm=page.locator('.dlg[role=dialog]');
  await expect(confirm).toContainText('Первая копилка');
  await confirm.getByRole('button',{name:/^Применить$|^Сохранить как есть$/}).click();
  const done=page.getByRole('status').filter({hasText:'План из файла применён'});
  await expect(done).toContainText('Пополнения обновлены');
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText(/В копилки.*2.000|По правилам нужно.*2.000/);
  await done.getByRole('button',{name:'Что осталось без изменений'}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Неизвестный счёт');
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await done.getByRole('button',{name:'Закрыть итог импорта'}).click();
  await expect(done).toHaveCount(0);
  expect(await run(page,()=>S.rules[0].amt)).toBe(2000);
});

test('хаб показывает нехватку и не подставляет 0 без дохода',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await plan(page);
  const note=page.locator('.plan-attention');
  await expect(note).toHaveCount(0);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:25000,day:10,name:'В резерв'}];render()});
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(next).toContainText(/По правилам нужно 25.000.*не хватает 3.000/);
  await expect(note).toContainText(/не хватит 3.000.*на пополнения/);
  await note.getByRole('button',{name:'Почему'}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Первая копилка');
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await run(page,()=>{S.incomes=[];render()});
  await expect(note).toContainText('Нет ожидаемой выплаты с известной суммой');
  await expect(note).not.toContainText('0 ₽');
  await note.getByRole('button',{name:'К доходам'}).click();
  await expect(page.locator('.income-overview')).toBeVisible();
});

test('весь маленький аванс в копилки без тревожного нуля на жизнь',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.incomes=[{id:'adv',name:'Аванс',day:25,scheduled:'2026-12-25',amt:2000,acc:'m'}];
    S.payoutPrefs={25:{mode:'all'}};
    S.rules=[{id:'one',acc:'a',amt:600,day:25,name:'Подписки'},{id:'two',acc:'b',amt:1400,day:25,name:'Резерв'}];
  });
  await plan(page);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(next).toContainText(/2.000/);
  await expect(next).toContainText('Весь аванс по плану в копилки');
  await expect(next).not.toContainText(/на жизнь\s*0/);
  await next.getByRole('button',{name:/Как разложится/}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet).toContainText('Вся выплата в копилки');
  await expect(sheet).not.toContainText(/Останется на жизнь\s*0/);
});

test('аванс с платежом и копилкой не зовётся «весь в копилки»',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.incomes=[{id:'adv',name:'Аванс',day:25,scheduled:'2026-12-25',amt:2000,acc:'m'}];
    S.payoutPrefs={};
    S.rules=[{id:'one',acc:'a',amt:1000,day:25,name:'В резерв'}];
    S.recur=[{id:'bill',name:'Обязательный',day:25,amt:1000,acc:'m',cat:'other'}];
  });
  await plan(page);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(next).toContainText(/2.000/);
  await expect(next).not.toContainText(/Весь аванс|Вся выплата по плану в копилки/);
  await expect(next).toContainText(/На платежи 1.000/);
  await expect(next).toContainText(/в копилки 1.000/);
  await expect(next).not.toContainText(/на жизнь\s*0/);
  await next.getByRole('button',{name:/Как разложится/}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet).toContainText('На обязательные платежи');
  await expect(sheet).toContainText('В копилки и на долги');
  await expect(sheet).toContainText(/1.000/);
  await expect(sheet).not.toContainText('Вся выплата в копилки');
  await expect(sheet).not.toContainText(/Останется на жизнь\s*0/);
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/split-advance-320.png'});
});

test('входы Доходы/Платежи/Копилки не прячутся за предупреждением',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:25000,day:10,name:'В резерв'}];render()});
  await plan(page);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  const menu=page.getByRole('group',{name:'Разделы плана'});
  const warn=page.locator('.plan-attention');
  await expect(warn).toBeVisible();
  const nextBox=await next.boundingBox();
  const menuBox=await menu.boundingBox();
  const warnBox=await warn.boundingBox();
  expect(menuBox.y).toBeGreaterThan(nextBox.y);
  expect(menuBox.y).toBeLessThan(warnBox.y);
  expect(menuBox.y+menuBox.height).toBeLessThan(680);
  if(process.env.PLAN_SCREEN_DIR){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/hub-warn-320.png'});}
});


test('скрины 390: сплит аванса, кнопка у заголовка и входы над предупреждением',async({page})=>{
  const dir=process.env.PLAN_SCREEN_DIR||'docs/screenshots/plan-hub';
  await page.setViewportSize({width:390,height:740});await open(page);
  await run(page,()=>{
    S.incomes=[{id:'adv',name:'Аванс',day:25,scheduled:'2026-12-25',amt:2000,acc:'m'}];
    S.payoutPrefs={};
    S.rules=[{id:'one',acc:'a',amt:1000,day:25,name:'В резерв'}];
    S.recur=[{id:'bill',name:'Обязательный',day:25,amt:1000,acc:'m',cat:'other'}];
  });
  await plan(page);
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText(/На платежи 1.000/);
  await page.screenshot({animations:'disabled',path:dir+'/split-advance-hub-390.png'});
  await page.getByRole('button',{name:/Как разложится/}).click();
  await expect(page.locator('#ov .sheet')).toContainText('На обязательные платежи');
  await page.screenshot({animations:'disabled',path:dir+'/split-advance-detail-390.png'});
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await run(page,()=>{
    S.incomes=[{id:'first',name:'Первая выплата',day:10,scheduled:'2026-12-10',amt:22000,acc:'m'},{id:'second',name:'Вторая выплата',day:20,scheduled:'2026-12-20',amt:22000,acc:'m'}];
    S.recur=[
      {id:'past',name:'Интернет',amt:700,day:28,importStart:'2026-11'},
      {id:'direct',name:'Обязательный',amt:2000,day:12},
      {id:'fromPot',name:'Из резерва',amt:100,day:13,acc:'b'},
      {id:'later',name:'Реже',amt:400,day:25,every:30,from:'2028-07',importStart:'2028-07'}
    ];
    S.rules=[{id:'one',acc:'a',amt:900,day:10,name:'В резерв'}];
    itab='payments';render();
  });
  await expect(page.locator('.plan-bills > button.plan-bills-add')).toBeVisible();
  await page.screenshot({animations:'disabled',path:dir+'/payments-390.png'});
  await run(page,()=>{itab='near';S.rules=[{id:'one',acc:'a',amt:25000,day:10,name:'В резерв'}];render()});
  await expect(page.locator('.plan-attention')).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({animations:'disabled',path:dir+'/hub-warn-390.png'});
});

test('ближайшая выплата может быть уже в следующем месяце',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.incomes=[{id:'jan',name:'Зарплата',day:10,scheduled:'2027-01-10',amt:30000,acc:'m'}];
    S.recur=[];
  });
  await plan(page);
  const next=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(next).toContainText('Зарплата');
  await expect(next).toContainText(/10 января|января 2027/);
  await expect(next).toContainText(/30.000/);
});

test('ручная копилка подписана «Вручную», а не «нужно настроить»',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.rules=[];S.potPlans={};S.payoutPrefs={};S.payAllSave={};S.billStash=null});
  await plan(page);
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await expect(page.getByRole('button',{name:/Первая копилка Вручную/})).toBeVisible();
  await expect(page.locator('#ov .sheet')).not.toContainText('нужно настроить');
  await expect(page.locator('#ov .sheet')).not.toContainText('Пополнение не настроено');
});

test('из хаба открывается конкретная из выплат на одну дату',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.incomes.push({id:'extra',name:'Подработка',day:10,scheduled:'2026-12-10',amt:4600,acc:'m'})});
  await plan(page);
  await page.getByRole('button',{name:/Подработка/}).and(page.locator('[data-a=planNavigate]')).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.getByRole('heading',{name:'Выплата',exact:true})).toBeVisible();
  await expect(sheet.locator('.income-payment')).toHaveCount(1);
  await expect(sheet.locator('.income-payment')).toContainText('Подработка');
  await expect(sheet.locator('.income-payment')).not.toContainText('Первая выплата');
  expect(await run(page,()=>S.entries)).toEqual([]);
  await sheet.getByRole('button',{name:'Пришло',exact:true}).click();
  await expect(page.locator('.dlg[role=dialog]')).toContainText('Подработка');
  await page.locator('.dlg[role=dialog]').getByRole('button',{name:'Записать'}).click();
  expect(await run(page,()=>S.entries.map(r=>[r.iid,r.date,r.amt]))).toEqual([['extra','2026-12-01',4600]]);
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText('Первая выплата');
});

test('из хаба открывается точная дата повторяющегося платежа',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.recur=[{id:'weekly',name:'Тренировка',amt:500,cat:'other',repeat:{unit:'day',n:7,first:'2026-12-05',from:'2026-12-05'},from:'2026-12',day:5}];
  });
  await plan(page);
  await page.getByRole('button',{name:/5 декабря · Тренировка/}).click();
  const target=page.locator('.plan-bills article[data-plan-date="2026-12-05"]');
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await expect(target.getByRole('button',{name:'Оплачено',exact:true})).toBeVisible();
  expect(await run(page,()=>S.entries)).toEqual([]);
});

test('месяц листается в календаре; разделы открываются из хаба и «Ещё»',async({page})=>{
  await page.setViewportSize({width:390,height:740});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:970,day:10,name:'В резерв'}];S.incomes.forEach(r=>delete r.scheduled)});
  await plan(page);
  const menu=page.getByRole('group',{name:'Разделы плана'});
  await expect(menu.locator('button .mico')).toHaveCount(3);
  await expect(page.getByRole('group',{name:'Этапы финансового плана'})).toHaveCount(0);
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await page.getByRole('button',{name:'Следующий месяц'}).click();
  await expect(page.getByRole('heading',{name:/Январь 2027/})).toBeVisible();
  await page.getByRole('button',{name:'К плану',exact:true}).click();
  for(const [name,heading] of [['Доходы','Доход за месяц на руки'],['Копилки','Ближайшая выплата']]){
    await menu.getByRole('button',{name,exact:true}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/'+name+'-390.png'});
    await planBack(page);
  }
  await openMore(page);
  for(const [name,heading] of [['Дневной бюджет','Дневной лимит'],['Отпуска','Остатки дней']]){
    await page.getByRole('button',{name,exact:true}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/'+name+'-390.png'});
    await planBack(page);
    await openMore(page);
  }
  await menu.getByRole('button',{name:'Копилки',exact:true}).click();
  await page.getByRole('button',{name:/Мои правила/}).click();
  await page.locator('#ov .sheet').getByRole('button',{name:/Суммы по копилкам/}).click();
  await page.getByRole('button',{name:'Изменить пополнение: Первая копилка'}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.locator('#pot_manual')).toBeVisible();
  await expect(sheet.locator('[data-pw=amt]').first()).toHaveValue('970');
  await expect(sheet.locator('#pot_amt')).toHaveCount(0);
  expect(await run(page,()=>S.rules.map(r=>[r.id,r.amt]))).toEqual([['one',970]]);
});


test('плашка этапа под датой и названием, ⓘ у заголовка на 320 и 390',async({page})=>{
  const dir=process.env.PLAN_SCREEN_DIR||'docs/screenshots/plan-hub';
  for(const width of [320,390]){
    await page.setViewportSize({width,height:740});await open(page);
    await run(page,()=>{
      S.incomes=[{id:'otp',name:'ОТП',day:18,scheduled:'2026-12-18',amt:52000,acc:'m'}];
      S.rules=[];
    });
    await plan(page);
    const next=page.getByRole('region',{name:'Ближайшая выплата'});
    await expect(next.locator('.plan-next-phase')).toHaveCount(0);
    const title=next.locator('.plan-hub-next-title');
    const amount=next.locator('.plan-hub-amount');
    const tip=next.locator('.plan-hub-next-head .plan-context-control');
    await expect(title).toContainText('ОТП');
    await expect(tip).toBeVisible();
    const headBox=await next.locator('.plan-hub-next-head').boundingBox();
    const titleBox=await title.boundingBox();
    const amountBox=await amount.boundingBox();
    const tipBox=await tip.boundingBox();
    expect(titleBox.y).toBeGreaterThan(headBox.y);
    expect(amountBox.y).toBeGreaterThan(titleBox.y);
    expect(amountBox.y- (titleBox.y+titleBox.height)).toBeLessThan(20);
    expect(tipBox.x).toBeGreaterThan(headBox.x+40);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({animations:'disabled',path:`${dir}/near-phase-none-${width}.png`});

    await run(page,()=>{
      const wrap=potUpcoming;
      potUpcoming=function(){
        const o=wrap.apply(this,arguments);
        o.rows.forEach(r=>{r.phaseLabel='Коплю Подкопку'});
        return o;
      };
      render();
    });
    await expect(next.locator('.plan-next-phase')).toHaveText('Коплю Подкопку');
    const phaseBox=await next.locator('.plan-next-phase').boundingBox();
    const titleBox2=await title.boundingBox();
    const amountBox2=await amount.boundingBox();
    expect(phaseBox.y).toBeGreaterThan(titleBox2.y+titleBox2.height-4);
    expect(amountBox2.y).toBeGreaterThan(phaseBox.y+phaseBox.height-4);
    expect(titleBox2.width).toBeGreaterThan(width*0.55);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({animations:'disabled',path:`${dir}/near-phase-chip-${width}.png`});
  }
});

test('настроенные этапы доступны для просмотра, а обязательство без срока не рисуется в календаре',async({page})=>{
  await page.setViewportSize({width:390,height:740});await open(page);
  // Stub only the presentation contract; the balance-triggered transitions are tested by the engine.
  await run(page,()=>{
    planNamedPhases=()=>({index:1,labels:['Собрать резерв','Закрыть долг','Пополнять цели'],goalId:'a',
      undated:[{name:'Обязательство без срока',detail:'Точный день ещё не задан'}]});
  });
  const state=await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans]));
  await plan(page);
  const phases=page.getByRole('group',{name:'Этапы финансового плана'});
  await expect(phases.getByRole('button')).toHaveCount(3);
  await expect(phases.getByRole('button',{name:'Закрыть долг'})).toHaveAttribute('aria-current','step');
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/phases-390.png'});
  await phases.getByRole('button',{name:'Пополнять цели'}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet).toContainText('Следующий этап');
  await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
  await page.getByRole('button',{name:'Платежи',exact:true}).click();
  const undated=page.locator('.plan-bills-undated');
  await expect(undated.getByText('Обязательство без срока')).toBeHidden();
  await undated.locator('summary').click();
  await expect(undated.getByText('Обязательство без срока')).toBeVisible();
  await expect(undated.locator('[data-plan-date]')).toHaveCount(0);
  expect(await run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans]))).toBe(state);
});

test('у второй выплаты тоже есть своя раскладка через календарь дня',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'b',amt:970,day:20,name:'Отложить'}]});
  await plan(page);
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await page.getByRole('button',{name:/^20 декабря 2026/}).click();
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:/В копилки и на долги.*Вторая выплата/}).click();
  await expect(sheet.getByRole('heading',{name:'Вторая выплата'})).toBeVisible();
  await expect(sheet).toContainText('Вторая копилка');
  await expect(sheet).toContainText('970 ₽');
  await expect(sheet).toContainText(/21.030|Вся выплата в копилки/);
  expect(await run(page,()=>S.entries)).toEqual([]);
});

test('подсказки «i» раскрываются по месту, а ссылка из Плана ведёт в Кошелёк',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'В резерв'}]});
  const financialState=()=>run(page,()=>JSON.stringify([S.entries,S.accounts,S.rules,S.potPlans,S.recur]));
  const before=await financialState();
  await plan(page);
  const menu=page.getByRole('group',{name:'Разделы плана'});
  async function checkTip(scope,title,text){
    const button=scope.getByRole('button',{name:'Подсказка: '+title,exact:true});
    expect(await button.evaluate(e=>e.offsetWidth>=44&&e.offsetHeight>=44)).toBe(true);
    const id=await button.getAttribute('aria-controls'),panel=page.locator('#'+id);
    await expect(button).toHaveAttribute('aria-expanded','false');
    await expect(panel).toBeHidden();
    await button.focus();await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded','true');
    await expect(panel).toBeVisible();await expect(panel).toContainText(text);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await button.click();await expect(panel).toBeHidden();
  }
  await checkTip(page,'План','Календарь');
  for(const [tab,title,hint] of [
    ['Доходы','Доходы','Пришло'],
    ['Платежи','Платежи','даты списаний'],
  ]){
    await menu.getByRole('button',{name:tab,exact:true}).click();
    await checkTip(page,title,hint);
    await planBack(page);
  }
  await openMore(page);
  await page.getByRole('button',{name:'Дневной бюджет',exact:true}).click();
  await checkTip(page,'Дневной бюджет','ориентир');
  await planBack(page);
  await openMore(page);
  await page.getByRole('button',{name:'Отпуска',exact:true}).click();
  await checkTip(page,'Отпуска','работодателю');
  await planBack(page);
  await menu.getByRole('button',{name:'Копилки',exact:true}).click();
  await checkTip(page,'Копилки в Плане','вручную');
  const payout=page.getByRole('region',{name:'Ближайшая выплата'});
  await checkTip(payout,'Раскладка выплаты','не весь твой баланс');
  await payout.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  const sheet=page.locator('#ov .sheet');
  await checkTip(sheet,'Раскладка выплаты','не весь твой баланс');
  await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
  await page.getByRole('button',{name:/Мои правила/}).click();
  await checkTip(sheet,'Мои правила','будущие выплаты');
  await sheet.getByRole('button',{name:'Добавить правило'}).click();
  await checkTip(sheet,'Как откладывать','дату оплаты');
  await sheet.getByRole('button',{name:'Назад к моим правилам'}).click();
  await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
  await page.getByRole('button',{name:/Открыть копилки в Кошельке/}).click();
  await expect(sheet.getByRole('heading',{name:'Копилки',exact:true})).toBeVisible();
  await checkTip(sheet,'Копилки в Кошельке','Правило не обязательно');
  await sheet.getByRole('button',{name:'＋ Копилка',exact:true}).click();
  await expect(sheet.getByRole('heading',{name:'Новая копилка'})).toBeVisible();
  expect(await financialState()).toBe(before);
});

for(const width of [320,390]){
  test(`просрочка и прогноз нехватки видны независимо, ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:680});await open(page);
    await run(page,()=>{
      T='2026-12-11';S.planFrom='2026-12-01';
      S.incomes=[{id:'main',name:'Зарплата',day:18,scheduled:'2026-12-18',amt:2000,acc:'m'}];
      S.rules=[{id:'top',acc:'a',amt:3000,day:18,name:'Пополнение'}];
      S.recur=[{id:'late',name:'Интернет',amt:600,day:9,acc:'m'}];
    });
    await plan(page);
    const late=page.locator('.plan-attention').filter({hasText:'Просрочено'}),short=page.locator('.plan-attention').filter({hasText:'не хватит'});
    await expect(late).toContainText(/1 платёж.*9 декабря/);
    await expect(short).toContainText(/18 декабря.*на обязательные платежи/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    if(process.env.PLAN_SCREEN_DIR)await page.screenshot({path:process.env.PLAN_SCREEN_DIR+'/alerts-'+width+'.png',animations:'disabled'});
    await short.getByRole('button',{name:'Почему'}).click();
    const sheet=page.locator('#ov .sheet');
    await expect(sheet).toContainText('18 декабря 2026');
    await expect(sheet).toContainText('На платежи из свободных денег не хватит');
    await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
    await late.getByRole('button',{name:'К платежам'}).click();
    await expect(page.getByRole('heading',{name:/Просрочено/})).toBeVisible();
    await expect(page.locator('.plan-bills')).toContainText('Интернет');
  });
}

test.describe('Сенсорный план без навязчивых рамок',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:740}});
  test('аккордеон и переход к платежу мягко подсвечиваются без контура',async({page})=>{
    await open(page);
    await run(page,()=>{S.recur=[{id:'weekly',name:'Тренировка',amt:500,cat:'other',repeat:{unit:'day',n:7,first:'2026-12-05',from:'2026-12-05'},from:'2026-12',day:5}];});
    await plan(page);
    const toggle=page.locator('[data-a=cashGapToggle]');
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(toggle).toHaveCSS('outline-style','none');
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await page.getByRole('button',{name:/5 декабря · Тренировка/}).tap();
    const target=page.locator('.plan-bills article[data-plan-date="2026-12-05"]');
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    await expect(target).toHaveCSS('outline-style','none');
    expect(await target.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    await expect(target.getByRole('button',{name:'Оплачено',exact:true})).toBeVisible();
    // External keyboard navigation (if used) still indicates the active control.
    await page.keyboard.press('Tab');
    await expect(page.locator('html')).not.toHaveClass(/touch-input/);
    await expect(page.locator(':focus-visible')).toHaveCSS('outline-style','solid');
    expect(await run(page,()=>S.entries)).toEqual([]);
  });
});

test('Дневной бюджет: заголовок «План на» использует правильный падеж во всех месяцах',async({page})=>{
  await open(page);
  await run(page,()=>{S.incomes.forEach(r=>delete r.scheduled)});
  await plan(page);
  await openMore(page);
  await page.getByRole('button',{name:'Дневной бюджет',exact:true}).click();
  const names=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  for(const [i,name] of names.entries()){
    await page.evaluate(date=>potTest('()=>{T='+JSON.stringify(date)+';render()}'),'2026-'+String(i+1).padStart(2,'0')+'-01');
    await expect(page.getByRole('heading',{name:'План на '+name,exact:true})).toBeVisible();
  }
});
