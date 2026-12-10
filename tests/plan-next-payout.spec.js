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
test('Ближайшее показывает реальные события по датам и ведёт в нужные разделы',async({page})=>{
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
  await expect(page.getByRole('heading',{name:'План по выплатам'})).toBeVisible();
  await expect(next).toContainText('10 декабря 2026');
  await expect(next).toContainText(/Поступит22.000/);
  await expect(next).toContainText(/В копилки и на долги2.400/);
  await expect(next).toContainText(/Останется на жизнь17.600/);
  await next.getByRole('button',{name:/Вся раскладка/}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Первая копилка');
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/details-320.png'});
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  const menu=page.getByRole('group',{name:'Разделы плана'});
  await expect(menu.getByRole('button',{name:'Ближайшее'})).toHaveAttribute('aria-pressed','true');
  await expect(menu.getByRole('button',{name:'Календарь'})).toHaveCount(0);
  if(process.env.PLAN_SCREEN_DIR){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/near-320.png'});}
  await menu.getByRole('button',{name:'Платежи',exact:true}).click();
  await expect(page.getByRole('heading',{name:'К оплате'})).toBeVisible();
  await expect(page.locator('.plan-bills')).toContainText('Копилка «Вторая копилка»');
  await expect(page.locator('.plan-bills')).not.toContainText('Первая выплата');
  if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/payments-320.png'});
  await expect(page.getByRole('heading',{name:'Позже',exact:true})).toBeVisible();
  await expect(page.locator('[data-plan-date="2028-07-25"]')).toContainText('Реже');
  await menu.getByRole('button',{name:'Копилки'}).click();
  await expect(page.getByRole('button',{name:/Мои правила/})).toBeVisible();
  await expect(page.locator('.pot-configured-next')).toContainText('Первая выплата');
  await page.locator('.pot-configured-next [data-a=potPayoutDetail]').first().click();
  await expect(page.locator('#ov .sheet')).toContainText('Первая копилка');
  await expect(page.locator('#ov .sheet')).toContainText('По правилу');
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await expect(page.locator('#app')).not.toContainText('Автопополнение копилок');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await menu.getByRole('button',{name:'Ближайшее'}).click();
  await page.getByRole('button',{name:'Календарь',exact:true}).click();
  await expect(page.locator('.plan-grid')).toBeVisible();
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
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText(/В копилки и на долги.*2.000/);
  await done.getByRole('button',{name:'Что осталось без изменений'}).click();
  await expect(page.locator('#ov .sheet')).toContainText('Неизвестный счёт');
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  await done.getByRole('button',{name:'Закрыть итог импорта'}).click();
  await expect(done).toHaveCount(0);
  expect(await run(page,()=>S.rules[0].amt)).toBe(2000);
});

test('Ближайшее показывает проблему только когда она есть, не выдумывает остаток без дохода',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await plan(page);
  const note=page.locator('.plan-attention');
  await expect(note).toHaveCount(0);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:25000,day:10,name:'В резерв'}];render()});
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

test('из Ближайшего открывается конкретная из выплат на одну дату',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.incomes.push({id:'extra',name:'Подработка',day:10,scheduled:'2026-12-10',amt:4600,acc:'m'})});
  await plan(page);
  await page.getByRole('button',{name:/Подработка.*10 декабря/}).and(page.locator('[data-a=planNavigate]')).click();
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
  await expect(page.getByRole('button',{name:/Подработка.*получено/})).toBeVisible();
});

test('из Ближайшего открывается точная дата повторяющегося платежа',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.recur=[{id:'weekly',name:'Тренировка',amt:500,cat:'other',repeat:{unit:'day',n:7,first:'2026-12-05',from:'2026-12-05'},from:'2026-12',day:5}];
  });
  await plan(page);
  await page.getByRole('button',{name:/Тренировка.*12 декабря/}).click();
  const target=page.locator('.plan-bills article[data-plan-date="2026-12-12"]');
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await expect(target.getByRole('button',{name:'Оплачено',exact:true})).toBeVisible();
  expect(await run(page,()=>S.entries)).toEqual([]);
});

test('месяц и иллюстрированные разделы; текущие ручные правила открываются сразу',async({page})=>{
  await page.setViewportSize({width:390,height:740});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:970,day:10,name:'В резерв'}];S.incomes.forEach(r=>delete r.scheduled)});
  await plan(page);
  const menu=page.getByRole('group',{name:'Разделы плана'});
  await expect(menu.locator('button .mico')).toHaveCount(6);
  await expect(page.getByRole('group',{name:'Этапы финансового плана'})).toHaveCount(0);
  await page.getByRole('button',{name:'Следующий месяц плана'}).click();
  await expect(page.getByRole('group',{name:'Месяц плана'})).toContainText('Январь 2027');
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toContainText(await run(page,()=>potLongDate(incomeMonthOverview('2027-01').next[0].date)));
  await page.getByRole('button',{name:'Предыдущий месяц плана'}).click();
  await expect(page.getByRole('group',{name:'Месяц плана'})).toContainText('Декабрь 2026');
  for(const [name,heading] of [['Доходы','Доход за месяц на руки'],['Копилки','Ближайшая выплата'],['Бюджет','Дневной бюджет'],['Отпуска','Остатки дней']]){
    await menu.getByRole('button',{name,exact:true}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(process.env.PLAN_SCREEN_DIR)await page.screenshot({animations:'disabled',path:process.env.PLAN_SCREEN_DIR+'/'+name+'-390.png'});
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

test('у второй выплаты тоже есть своя раскладка, а не только сведения о доходе',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'b',amt:970,day:20,name:'Отложить'}]});
  await plan(page);
  await page.getByRole('button',{name:/Раскладка · Вторая выплата/}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.getByRole('heading',{name:'Вторая выплата'})).toBeVisible();
  await expect(sheet).toContainText('Вторая копилка');
  await expect(sheet).toContainText('970 ₽');
  await expect(sheet).toContainText(/21.030/);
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
  for(const [tab,title,hint] of [
    ['Ближайшее','План по выплатам','Календарь'],
    ['Доходы','Доходы','Пришло'],
    ['Платежи','Платежи','даты списаний'],
    ['Бюджет','Дневной бюджет','ориентир'],
    ['Отпуска','Отпуска','работодателю'],
    ['Копилки','Копилки в Плане','вручную'],
  ]){
    await menu.getByRole('button',{name:tab,exact:true}).click();
    await checkTip(page,title,hint);
  }
  const payout=page.getByRole('region',{name:'Ближайшая выплата'});
  await checkTip(payout,'Раскладка выплаты','не весь твой баланс');
  await payout.getByRole('button',{name:'Посмотреть раскладку'}).click();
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
