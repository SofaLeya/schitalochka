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

test('месячная сумма общая: несколько выплат, уже пополненное и только остаток в прогнозе',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.potPlans.a={kind:'month',amt:12345,since:T};
    S.entries=[{id:'already',type:'t',amt:2345,from:'m',to:'a',date:T}];
    S.rules=[{id:'legacy',acc:'a',amt:900,day:10,name:'Старое'}];
    const sched=potUpcoming('2026-12-31');
    return {got:sched.rows.filter(r=>r.date.startsWith('2026-12')).map(r=>r.items.map(x=>x.amt)),gap:sched.goals.a.gap,
      forecast:plannedItems(T,30).filter(x=>x.rule).map(x=>x.amt),total:fullPlan().save};
  });
  expect(x).toEqual({got:[[5000],[5000]],gap:0,forecast:[5000,5000],total:12345});
});

test('платёж через год, существующий остаток, год в подписи',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.accounts[1].start=1200;S.incomes.forEach(r=>delete r.scheduled);
    S.potPlans.a={kind:'bill',freq:'12m',due:'2027-12-01',amt:6000,since:T};
    const s=potUpcoming('2026-12-31');
    return {g:s.goals.a, by:s.rows.filter(r=>r.date<='2027-12-01').map(r=>r.items[0]?.amt||0),label:potPlanText(S.potPlans.a)};
  });
  expect(x.g).toEqual({date:'2027-12-01',need:4800,gap:0});
  expect(x.by.length).toBe(24);
  expect(x.by.every(a=>a===200)).toBe(true);
  expect(x.label).toContain('1 декабря 2027');
});

test('раз в две недели: собираем несколько оплат даже при одной выплате',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.incomes=[{id:'one',name:'Выплата',day:2,scheduled:'2026-12-02',amt:30000,acc:'m'}];
    S.accounts[1].start=1000;
    S.potPlans.a={kind:'bill',freq:'14d',due:'2026-12-03',amt:3000,since:T};
    const a=potUpcoming('2026-12-31');
    return [a.rows[0].items[0].amt,a.goals.a.gap,potDue(S.potPlans.a,2)];
  });
  expect(x).toEqual([8000,0,'2026-12-31']);
});

test('не хватит к дате: не берём деньги после срока или из другой копилки',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.potPlans.a={kind:'bill',freq:'4m',due:'2026-12-11',amt:10000,since:T};
    S.recur=[{id:'bill',name:'Обязательный платёж',amt:19000,day:11,acc:'m'}];
    S.rules=[{id:'b',acc:'b',name:'Другая копилка',amt:2500,day:10}];
    const a=potUpcoming('2026-12-31');
    return {gap:a.goals.a.gap,first:a.rows[0].items[0].amt,second:a.rows[1].items.length,
      next:potDue(S.potPlans.a,1)};
  });
  expect(x).toEqual({gap:9500,first:500,second:0,next:'2027-04-11'});
});

test('сохранение только после предпросмотра, история и ручные правила остаются',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.rules=[{id:'old',acc:'a',amt:900,day:10,name:'Старое'},{id:'keep',acc:'b',amt:700,day:20,name:'Оставить'}];
    S.entries=[{id:'history',type:'t',amt:900,from:'m',to:'a',date:'2026-11-10',payYm:'2026-11',rule:'old'}];
    potPlanOpen('a');
  });
  await page.getByRole('button',{name:'Оплачивать'}).click();
  await page.locator('#pot_amt').fill('4321');
  await page.locator('#pot_freq').selectOption('12m');
  await page.locator('#pot_due').fill('2027-12-14');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.getByText('Что получится')).toBeVisible();
  expect(await run(page,()=>!!S.potPlans.a)).toBe(false);
  await expect(page.getByText('Первая копилка ·').last()).toContainText('14 декабря 2027');
  expect(await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.getByRole('button',{name:'Заменить правила этой копилки'}).click();
  const result=await run(page,()=>({plan:S.potPlans.a,ruleIds:S.rules.map(r=>r.id),hist:S.entries[0],forecast:plannedItems(T,30).filter(e=>e.rule).map(e=>e.id)}));
  expect(result.plan).toMatchObject({kind:'bill',amt:4321,freq:'12m',due:'2027-12-14'});
  expect(result.ruleIds).toEqual(['old','keep']);
  expect(result.hist).toMatchObject({id:'history',rule:'old',amt:900});
  expect(result.forecast).toContain('keep');
  expect(result.forecast).not.toContain('old');
});

test('подтверждение раскладки пишет один перевод и не предлагает его второй раз',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.potPlans.a={kind:'month',amt:6000,since:T};
    T='2026-12-10';
    S.entries=[{id:'got',type:'i',iid:'first',date:T,amt:22000,cat:'salary',acc:'m',payYm:'2026-12'}];
    const pending=pendingPayouts()[0];
    payoutSheet(pending.day,pending.ym,false,pending.occ);
    document.querySelector('[data-a="poDo"]').click();
    return {pending,after:pendingPayouts(),transfer:S.entries.find(e=>e.type==='t'),history:rulesCard('pend')};
  });
  expect(x.pending.sum).toBe(3000);
  expect(x.after).toHaveLength(0);
  expect(x.transfer).toMatchObject({type:'t',amt:3000,to:'a',payKey:x.pending.occ});
  expect(x.history).toContain('Разложено');
});

test('поздняя выплата распределяется с фактического счёта, а не с карты по умолчанию',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.accounts.push({id:'salary',type:'main',start:0,name:'Зарплатная карта'});
    S.potPlans.a={kind:'month',amt:6000,since:T};
    T='2026-12-11';
    S.entries=[{id:'late',type:'i',iid:'first',date:T,amt:22000,cat:'salary',acc:'salary',payYm:'2026-12'}];
    const pending=pendingPayouts()[0];
    payoutSheet(pending.day,pending.ym,false,pending.occ);
    document.querySelector('[data-a="poDo"]').click();
    return S.entries.find(e=>e.type==='t');
  });
  expect(x).toMatchObject({from:'salary',to:'a',amt:3000,date:'2026-12-11'});
});

test('та же ежегодная оплата из копилки не даёт второй резерв в месячном бюджете',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.potPlans.a={kind:'bill',freq:'12m',due:'2027-12-11',amt:6000,since:T};
    S.accounts[1].start=6000;
    S.recur=[{id:'year',name:'Сервисы',amt:6000,day:11,from:'2027-12',every:12,acc:'a'}];
    return {save:fullPlan().save,gap:fullPlan().gap,fixed:fullPlan().fixed};
  });
  expect(x).toEqual({save:0,gap:0,fixed:0});
});

async function showPots(page){
  await run(page,()=>{
    closeSheet();render();
    document.querySelector('[data-a="tab"][data-v="plan"]').click();
  });
  await page.locator('.ux-plan-nav').getByRole('button',{name:'Копилки',exact:true}).click();
}
async function configuredRules(page){
  await page.getByRole('button',{name:/Мои правила/}).click();
  return page.locator('#ov .sheet');
}
async function configuredAmounts(page){
  const sheet=await configuredRules(page);
  await sheet.getByRole('button',{name:/Суммы по копилкам/}).click();
  return sheet.locator('.pot-plans');
}
async function configuredAdd(page,label){
  const sheet=await configuredRules(page);
  await sheet.getByRole('button',{name:'Добавить правило'}).click();
  if(label)await sheet.getByRole('button',{name:label}).click();
  return sheet;
}
test('копилки без нового плана не растягивают экран, но доступны в выборе и ручных правилах',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    for(let i=0;i<20;i++)S.accounts.push({id:'extra'+i,type:'save',start:0,name:'Резерв '+i});
    S.rules=[{id:'old',acc:'a',amt:900,day:10,name:'Старое'}];
  });
  await showPots(page);
  const card=await configuredAmounts(page);
  await expect(page.locator('#ov .sheet').getByRole('heading',{name:'Суммы по копилкам'})).toBeVisible();
  await expect(card.locator('[data-pot-overview]')).toHaveCount(1);
  await expect(card.locator('[data-pot-overview]')).toContainText('10-го');
  await expect(card.getByText('Резерв 19')).toHaveCount(0);
  await expect(page.locator('.pot-advanced')).toHaveCount(0);
  await page.locator('#ov .sheet').getByRole('button',{name:'Назад к моим правилам'}).click();
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:'Добавить правило'}).click();
  await sheet.getByRole('button',{name:/Другие способы/}).click();
  await expect(sheet.getByText('Какую копилку пополнять?')).toBeVisible();
  await expect(sheet.locator('[data-a="potWizardMode"]')).toHaveCount(22);
  await sheet.getByRole('button',{name:/Первая копилка Действующие правила/}).click();
  await sheet.getByRole('button',{name:/Пусть приложение рассчитает/}).click();
  await expect(sheet.locator('h3')).toHaveText('Первая копилка');
  await sheet.locator('form').getByRole('button',{name:'Назад',exact:true}).click();
  await sheet.getByRole('button',{name:'Назад',exact:true}).click();
  await sheet.getByRole('button',{name:'Закрыть',exact:true}).click();
  await (await configuredRules(page)).getByRole('button',{name:'Все дни выплат'}).click();
  await expect(sheet.getByRole('heading',{name:'Настройки раскладки'})).toBeVisible();
  await expect(sheet.getByRole('button',{name:/Выплата 10-го/})).toBeVisible();
  await expect(sheet.getByText('Если пришло меньше')).toHaveCount(0);
  expect(await run(page,()=>S.rules.map(x=>x.id))).toEqual(['old']);
});

test('действующие планы видны отдельно от добавления; их можно редактировать',async({page})=>{
  await page.setViewportSize({width:390,height:780});await open(page);
  await run(page,()=>{S.potPlans.a={kind:'month',amt:20000,since:T}});
  await showPots(page);
  const card=await configuredAmounts(page),active=card.locator('[data-pot-overview]');
  await expect(active).toHaveCount(1);
  await expect(active).toContainText('Первая копилка');
  await expect(active).toContainText('со всех выплат');
  await expect(card.getByRole('button',{name:'Настроить пополнение'})).toHaveCount(0);
  await active.getByRole('button',{name:/Изменить пополнение/}).click();
  await expect(page.locator('#pot_amt')).toHaveValue('20000');
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:'Сменить способ',exact:true}).click();
  await sheet.getByRole('button',{name:'Назад',exact:true}).click();
  await expect(sheet).not.toBeVisible();
  await configuredAdd(page,/Другие способы/);
  await expect(page.locator('#ov .sheet [data-a="potWizardMode"]')).toHaveCount(2);
  await expect(page.locator('#ov .sheet [data-id="b"][data-a="potWizardMode"]')).toContainText('Вторая копилка');
  expect(await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('если все копилки настроены, настройки остаются доступны из мастера',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.potPlans.a={kind:'month',amt:1000,since:T};
    S.potPlans.b={kind:'month',amt:1500,since:T};
  });
  await showPots(page);
  const card=await configuredAmounts(page);
  await expect(card.locator('[data-pot-overview]')).toHaveCount(2);
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:'Назад к моим правилам'}).click();
  await expect(sheet.getByRole('button',{name:'Добавить правило'})).toBeVisible();
});

test('настройки выплаты открываются отдельно и не меняют правила при просмотре',async({page})=>{
  await page.setViewportSize({width:320,height:580});await open(page);
  await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:950,day:1,name:'Обычное правило'}];
    for(let i=0;i<16;i++){
      const id='extra'+i;S.accounts.push({id,type:'save',start:0,name:'Резерв '+i});
      S.potPlans[id]={kind:'month',amt:250,since:T};
    }
  });
  const state=()=>run(page,()=>JSON.stringify([S.rules,S.entries,S.payoutPrefs,S.potPlans]));
  const before=await state();
  await showPots(page);
  await (await configuredRules(page)).getByRole('button',{name:'Все дни выплат'}).click();
  const sheet=page.locator('#ov .sheet');
  await sheet.getByRole('button',{name:/Выплата 1-го/}).click();
  await expect(sheet.getByText('Если пришло больше',{exact:true})).toBeVisible();
  await expect(sheet.getByText('Для кого настройка',{exact:true})).toHaveCount(0);
  await sheet.getByRole('button',{name:'Если пришло меньше'}).click();
  await expect(sheet.getByLabel('Для кого настройка')).toBeVisible();
  expect(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await sheet.getByRole('button',{name:'Назад',exact:true}).click();
  await expect(sheet.getByText('Если пришло больше',{exact:true})).toBeVisible();
  expect(await state()).toBe(before);
});

test('правила видны в самой копилке и в новом плане; не меняются при просмотре',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.rules=[
      {id:'one',acc:'a',amt:875,day:5,name:'Аванс'},
      {id:'two',acc:'a',amt:1125,day:20,name:'Остаток'},
      {id:'other',acc:'b',amt:700,day:20,name:'Другая копилка'}
    ];
    accountDetails('a');
  });
  const sheet=page.locator('#ov .sheet'),rules=sheet.getByRole('region',{name:'Текущие правила по выплатам'});
  await expect(rules).toContainText('5-го с выплаты');
  await expect(rules).toContainText('875');
  await expect(rules).toContainText('20-го с выплаты');
  await expect(rules).not.toContainText('Другая копилка');
  await run(page,()=>potPlanOpen('a'));
  await expect(rules).toContainText('Остаток');
  await expect(sheet.getByText('Новый план копилки')).toBeVisible();
  await expect(sheet.locator('#pot_amt')).toHaveValue('');
  await expect(rules).toContainText('875');
  expect(await run(page,()=>[S.rules.map(x=>x.amt),Object.keys(S.potPlans)])).toEqual([[875,1125,700],[]]);
  expect(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('заменённые ручные правила показаны как прежние, а не действующие',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.rules=[{id:'old',acc:'a',amt:800,day:1,name:'Старое'}];
    S.potPlans.a={kind:'month',amt:600,since:T};
    accountDetails('a');
  });
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.getByRole('region',{name:'Прежние ручные правила'})).toContainText('не используются');
  await expect(sheet.getByRole('region',{name:'Текущие правила по выплатам'})).toHaveCount(0);
});

test('новичок: настроить две суммы с выплат через План без предварительной настройки правил',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);await showPots(page);
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Первая копилка Вручную/}).click();
  await page.getByRole('button',{name:/Задам суммы сама/}).click();
  await page.getByLabel('С какой выплаты').selectOption('10');
  await page.getByLabel('Сколько отложить').fill('800');
  await page.getByRole('button',{name:/Ещё выплата/}).click();
  await page.getByLabel('С какой выплаты').nth(1).selectOption('20');
  await page.getByLabel('Сколько отложить').nth(1).fill('1200');
  await expect(page.locator('#pot_manual_total')).toHaveText(/2\s000/);
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  await expect(page.getByText('Проверь пополнение')).toBeVisible();
  expect(await run(page,()=>S.rules)).toEqual([]);
  await page.getByRole('button',{name:'Сохранить пополнение'}).click();
  await expect(page.getByRole('heading',{name:'Какую копилку пополнять?'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Первая копилка Действующие правила.*2/})).toBeVisible();
  expect(await run(page,()=>S.rules.map(r=>[r.acc,r.day,r.amt]))).toEqual([['a',10,800],['a',20,1200]]);
  expect(await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('правила с условиями: просмотр не меняет ничего, сохранение меняет только выбранную копилку',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.accounts[1].goal=10000;
    S.accounts.push({id:'debt',type:'debt',start:-2000,name:'Пример долга'});
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Аванс'},{id:'other',acc:'b',amt:300,day:20,name:'Оставить'}];
    S.payoutPrefs={'day:10':{mode:'all'}};
    S.entries=[{id:'past',type:'t',amt:950,date:'2026-11-10',payYm:'2026-11',rule:'one',from:'m',to:'a'}];
    accountDetails('a');
  });
  const a=await run(page,()=>({rules:JSON.stringify(S.rules),entries:JSON.stringify(S.entries),prefs:JSON.stringify(S.payoutPrefs)}));
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Задам суммы сама/}).click();
  await page.getByLabel('Сколько отложить').fill('1100');
  await page.locator('.pot-wizard-condition summary').click();
  await page.getByLabel('Когда начать').selectOption('debt');
  await page.getByLabel('Остановить, когда наберётся цель этой копилки').check();
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.getByText(/после закрытия долга/)).toContainText('до цели');
  expect(await run(page,()=>({rules:JSON.stringify(S.rules),entries:JSON.stringify(S.entries),prefs:JSON.stringify(S.payoutPrefs)}))).toEqual(a);
  await page.getByRole('button',{name:'Сохранить пополнение'}).click();
  await expect(sheet.getByRole('region',{name:'Текущие правила по выплатам'})).toContainText('после закрытия долга');
  const b=await run(page,()=>({r:S.rules,entries:JSON.stringify(S.entries),prefs:JSON.stringify(S.payoutPrefs)}));
  expect(b.r).toEqual([{id:'one',acc:'a',amt:1100,day:10,name:'Аванс',after:'debt',stop:1},{id:'other',acc:'b',amt:300,day:20,name:'Оставить'}]);
  expect(b.entries).toBe(a.entries);expect(b.prefs).toBe(a.prefs);
});

test('замена расчёта по цели ручными правилами только после явного сохранения',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.potPlans.a={kind:'month',amt:10000,since:T};
    S.rules=[{id:'one',acc:'a',amt:800,day:10,name:'Прежнее'}];
    accountDetails('a');
  });
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Задам суммы сама/}).click();
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  await expect(page.getByText('Новый режим заменит расчёт по цели')).toBeVisible();
  expect(await run(page,()=>potPlan('a').amt)).toBe(10000);
  await page.getByRole('button',{name:'Сохранить пополнение'}).click();
  expect(await run(page,()=>[potPlan('a'),S.potPlans.a.disabled,potRuleActive(S.rules[0],T)])).toEqual([null,true,true]);
});

test('две выплаты на одну дату: варианты сгруппированы по числу, мастер не обещает две независимые суммы',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.incomes.push({id:'another',name:'Ещё источник',day:10,scheduled:'2026-12-10',amt:1200,acc:'m'});
    accountDetails('a');
  });
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Задам суммы сама/}).click();
  await expect(page.getByText(/правило на это число сработает один раз/)).toBeVisible();
  const opts=await page.getByLabel('С какой выплаты').evaluate(e=>Array.from(e.options).filter(o=>o.value==='10').map(o=>o.text));
  expect(opts).toEqual(['10-е число · несколько выплат']);
});

test('смена дня не повторяет уже разложенное пополнение, источник и старый ID сохранены',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2026-12-11';S.planFrom='2026-11-01';
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Аванс'}];
    S.entries=[{id:'paid',type:'t',amt:950,date:'2026-12-10',payYm:'2026-12',rule:'one',from:'m',to:'a'}];
    accountDetails('a');
  });
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Задам суммы сама/}).click();
  await page.getByLabel('С какой выплаты').selectOption('20');
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  await page.getByRole('button',{name:'Сохранить пополнение'}).click();
  const x=await run(page,()=>[S.rules[0].retiredAt,S.rules[1].startsAt>payDateIn('2026-12',20),S.entries[0].rule,
    plannedItems(T,20).filter(x=>x.rule).map(x=>x.id),rulesCard('pend')]);
  expect(x.slice(0,4)).toEqual(['2026-12-11',true,'one',[]]);
  expect(x[4]).toContain('Разложено');
});

test('из того же мастера можно сохранить месячную сумму со всех выплат',async({page})=>{
  await open(page);await showPots(page);
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Вторая копилка Вручную/}).click();
  await page.getByRole('button',{name:/Пусть приложение рассчитает/}).click();
  await page.getByLabel(/Сколько за месяц, всего со всех выплат/).fill('2000');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.getByText('На жизнь останется')).toBeVisible();
  expect(await run(page,()=>potPlan('b'))).toBe(null);
  await page.getByRole('button',{name:/^Сохранить (план|как есть)$/}).click();
  expect(await run(page,()=>potPlan('b'))).toMatchObject({kind:'month',amt:2000});
  await expect(page.getByRole('heading',{name:'Какую копилку пополнять?'})).toBeVisible();
});

test('Мои правила: ручные правила и цели рядом; по выплатам доступен общий прогноз',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Аванс'},{id:'two',acc:'a',amt:1200,day:20,name:'Остаток'},
      {id:'old-b',acc:'b',amt:7777,day:10,name:'Старое'}];
    S.potPlans.b={kind:'month',amt:3000,since:T};
    for(let i=0;i<20;i++)S.accounts.push({id:'extra'+i,type:'save',start:0,name:'Резерв '+i});
  });
  const read=()=>run(page,()=>[S.rules.map(r=>[r.id,r.amt]),JSON.stringify(S.potPlans),S.entries.length]);
  const before=await read();
  await showPots(page);
  await configuredAmounts(page);
  const a=page.locator('[data-pot-overview="a"]'),b=page.locator('[data-pot-overview="b"]');
  await expect(page.locator('[data-pot-overview]')).toHaveCount(2);
  await expect(a).toContainText(/10-го.*950/);await expect(a).toContainText(/20-го.*1.200/);
  await expect(b).toContainText(/3.000.*в месяц/);await expect(b).not.toContainText(/7.777/);
  await expect(b).toContainText(/Ближайшее пополнение:.*1.500/);
  await page.locator('#ov .sheet').getByRole('button',{name:'Назад к моим правилам'}).click();
  await page.locator('#ov .sheet').getByRole('button',{name:'Закрыть',exact:true}).click();
  const forecast=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(forecast).toContainText(/2.450/);
  await forecast.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  const detail=page.locator('#ov .sheet');
  await expect(detail.locator('dd').last()).toHaveText(/19.550/);
  await detail.getByRole('button',{name:'Закрыть',exact:true}).click();
  expect(await read()).toEqual(before);
  await configuredAmounts(page);
  await a.getByRole('button',{name:/Изменить пополнение/}).click();
  await expect(page.getByLabel('Сколько отложить').first()).toHaveValue('950');
  await page.getByLabel('Сколько отложить').first().fill('1000');
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  expect(await read()).toEqual(before);
  await page.getByRole('button',{name:'Сохранить пополнение'}).click();
  await configuredAmounts(page);
  await expect(a).toContainText(/10-го.*1.000/);
  expect(await read()).toEqual([[['one',1000],['two',1200],['old-b',7777]],before[1],0]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('прогноз по выплатам доступен с ручными правилами, без плана по цели',async({page})=>{
  await open(page);
  await run(page,()=>{S.rules=[{id:'one',acc:'a',amt:500,day:10,name:'С выплаты'}]});
  await showPots(page);
  const upcoming=page.getByRole('region',{name:'Ближайшая выплата'});
  await expect(upcoming).toContainText(/500/);
  await upcoming.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.locator('#ov .sheet dd').last()).toHaveText(/21.500/);
});

test('предпросмотр ручного правила предупреждает о нехватке на все копилки и платежи, но не меняет правила сам',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:950,day:10,name:'Аванс'},{id:'other',acc:'b',amt:3000,day:10,name:'Другие накопления'}];
    S.recur=[{id:'r',name:'Обязательный платеж',amt:500,every:1,day:15,acc:'m'}];
  });
  await showPots(page);
  await configuredAmounts(page);
  await page.locator('[data-pot-overview="a"]').getByRole('button',{name:/Изменить пополнение/}).click();
  await page.getByLabel('Сколько отложить').fill('20500');
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  const warning=page.locator('.pot-plan-warning');
  await expect(warning).toContainText(/Первая выплата.*не хватит 1.500.*на раскладку/);
  await expect(warning).toContainText(/не хватит 500.*на обязательные платежи/);
  expect(await run(page,()=>S.rules.map(r=>r.amt))).toEqual([950,3000]);
  await page.getByRole('button',{name:'Поправить суммы',exact:true}).click();
  await expect(page.getByLabel('Сколько отложить')).toHaveValue('20500');
  await page.getByRole('button',{name:'Посмотреть итог'}).click();
  await page.getByRole('button',{name:'Сохранить как есть',exact:true}).click();
  expect(await run(page,()=>[S.rules.map(r=>r.amt),S.entries.length])).toEqual([[20500,3000],0]);
});

test('остаток ниже дневного плана, намеренная раскладка всей выплаты и срок до следующей выплаты',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:21000,day:10}];
    S.list=[];S.dayLimit=500;S.simple=true;
    const all=()=>potPlanWarnings(potUpcoming(null,null,null,true),r=>r.day===10);
    const low=all();
    S.payoutPrefs={'day:10':{mode:'all'}};
    const intentional=all();
    S.rules[0].amt=23000;
    return {low,intentional,missing:all()};
  });
  expect(x.low).toMatch(/На жизнь меньше дневного плана.*10 дней.*1.000.*100.*500/);
  expect(x.intentional).toBe('');
  expect(x.missing).toMatch(/не хватит 1.000.*на раскладку/);
});

test('в расчёте по цели недобранная сумма требует явного сохранения без автоматической подгонки',async({page})=>{
  await open(page);await showPots(page);
  await page.getByRole('button',{name:'Настроить пополнение'}).click();
  await page.getByRole('button',{name:/Вторая копилка Вручную/}).click();
  await page.getByRole('button',{name:/Пусть приложение рассчитает/}).click();
  await page.getByLabel(/Сколько за месяц, всего со всех выплат/).fill('50000');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.getByText(/Не хватит 6.000.*до конца декабря/)).toBeVisible();
  expect(await run(page,()=>potPlan('b'))).toBe(null);
  await page.getByRole('button',{name:'Поправить суммы',exact:true}).click();
  await expect(page.locator('#pot_amt')).toHaveValue('50000');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await page.getByRole('button',{name:'Сохранить как есть',exact:true}).click();
  expect(await run(page,()=>potPlan('b').amt)).toBe(50000);
});

test('свои интервалы: дни и недели считаются по датам, месяцы и годы сохраняют исходное число',async({page})=>{
  await open(page);
  const x=await run(page,()=>{
    const dates=(freq,due)=>potNextThreeDue({freq,due});
    T='2026-12-01';
    const short=dates('5d','2026-12-27'),long=dates('20d','2026-12-27'),weeks=dates('3w','2026-12-27');
    const months=dates('30m','2026-12-31'),years=dates('2y','2028-02-29'),years3=dates('3y','2027-01-31');
    T='2027-02-01';
    const clipped=dates('1m','2026-12-31');
    return {short,long,weeks,months,years,years3,clipped,bad:['0d','1.5m','-1w','01d','constructor','121m','11y'].map(potFreqStep)};
  });
  expect(x.short).toEqual(['2026-12-27','2027-01-01','2027-01-06']);
  expect(x.long).toEqual(['2026-12-27','2027-01-16','2027-02-05']);
  expect(x.weeks).toEqual(['2026-12-27','2027-01-17','2027-02-07']);
  expect(x.months).toEqual(['2026-12-31','2029-06-30','2031-12-31']);
  expect(x.years).toEqual(['2028-02-29','2030-02-28','2032-02-29']);
  expect(x.years3).toEqual(['2027-01-31','2030-01-31','2033-01-31']);
  expect(x.clipped).toEqual(['2027-02-28','2027-03-31','2027-04-30']);
  expect(x.bad).toEqual(Array(7).fill(null));
});

test('320 px: свой интервал, три даты до сохранения, точный прогноз и повторное открытие',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{potPlanOpen('a')});
  await page.getByRole('button',{name:'Оплачивать'}).click();
  await page.locator('#pot_amt').fill('600');
  await page.getByLabel('Как часто').selectOption('custom');
  await page.getByLabel('Количество').fill('0');
  await page.getByLabel('Единица интервала').selectOption('w');
  await page.getByLabel('Ближайшая оплата').fill('2026-12-28');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.getByText('Укажи целое число в пределах выбранной единицы интервала.')).toBeVisible();
  expect(await run(page,()=>S.potPlans.a||null)).toBe(null);
  await page.getByLabel('Количество').fill('3');
  await expect(page.locator('#pot_dates')).toHaveText(/28 декабря 2026.*18 января 2027.*8 февраля 2027/);
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await expect(page.locator('#pot_dates')).toHaveText(/28 декабря 2026.*18 января 2027.*8 февраля 2027/);
  expect(await run(page,()=>S.potPlans.a||null)).toBe(null);
  await page.getByRole('button',{name:/^Сохранить (план|как есть)$/}).click();
  const saved=await run(page,()=>{
    var x=potPlan('a'),m=potUpcoming().goals.a.date;potPlanOpen('a');
    return {x,m};
  });
  expect(saved).toEqual({x:{kind:'bill',freq:'3w',due:'2026-12-28',amt:600,since:'2026-12-01'},m:'2026-12-28'});
  await expect(page.getByLabel('Как часто')).toHaveValue('custom');
  await expect(page.getByLabel('Количество')).toHaveValue('3');
  await expect(page.getByLabel('Единица интервала')).toHaveValue('w');
  expect(await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('редактирование суммы существующего плана не переносит исходный день после короткого месяца',async({page})=>{
  await open(page);
  await run(page,()=>{
    T='2027-02-01';
    S.potPlans.a={kind:'bill',freq:'1m',due:'2026-12-31',amt:1234,since:'2026-12-01'};
    potPlanOpen('a');
  });
  await expect(page.getByLabel('Ближайшая оплата')).toHaveValue('2027-02-28');
  await expect(page.locator('#pot_dates')).toHaveText(/28 февраля 2027.*31 марта 2027.*30 апреля 2027/);
  await page.locator('#pot_amt').fill('1270');
  await page.getByRole('button',{name:/Как разложится|Посмотреть раскладку/}).click();
  await page.getByRole('button',{name:/^Сохранить (план|как есть)$/}).click();
  expect(await run(page,()=>potPlan('a'))).toMatchObject({freq:'1m',due:'2026-12-31',amt:1270});
});

test('новый вид только с правилами: история свёрнута, первая настройка без изменений',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    T='2026-12-11';S.planFrom='2026-11-01';
    S.rules=[{id:'retired',acc:'b',amt:300,day:10,retiredAt:T}];
    S.recur=[{id:'bill',name:'Интернет',amt:600,day:20,acc:'m'}];
  });
  await showPots(page);
  await expect(page.getByRole('heading',{name:'План пополнений'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Рассчитать пополнения',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Мои правила/})).toHaveCount(0);
  await run(page,()=>{
    S.incomes.push({id:'extra-income',name:'Основной доход',day:15,amt:17000,acc:'m'});
    S.rules=[{id:'done',acc:'a',amt:900,day:10},{id:'r2',acc:'b',amt:600,day:20},{id:'r3',acc:'a',amt:4000,day:15}];
    S.payoutPrefs={'day:20':{mode:'all'}};
    S.entries=[{id:'paid',type:'t',amt:900,date:'2026-12-10',payYm:'2026-12',rule:'done',from:'m',to:'a'}];
    render();
  });
  const before=await run(page,()=>JSON.stringify([S.rules,S.entries,S.payoutPrefs,S.recur,S.potPlans]));
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Рассчитать пополнения',exact:true})).toHaveCount(0);
  const pending=page.locator('.pot-configured-pending');
  await expect(pending.getByRole('button',{name:'Разложить',exact:true}).first()).not.toBeVisible();
  await pending.locator('summary').click();
  await expect(pending.getByRole('button',{name:'Разложить',exact:true}).first()).toBeVisible();
  await pending.locator('summary').click();
  const hist=page.locator('.pot-configured-history');
  await expect(hist.getByRole('button',{name:'Изменить эту выплату'})).not.toBeVisible();
  await hist.locator('summary').click();
  await expect(hist.getByRole('button',{name:'Изменить эту выплату'})).toBeVisible();
  await hist.locator('summary').click();
  if(process.env.POTS_SCREEN_DIR){
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:process.env.POTS_SCREEN_DIR+'/01-kopilki.png',animations:'disabled'});
  }
  const sheet=await configuredRules(page);
  await expect(sheet).toContainText('Всё в копилки');
  if(process.env.POTS_SCREEN_DIR)await page.screenshot({path:process.env.POTS_SCREEN_DIR+'/02-moi-pravila.png',animations:'disabled'});
  await sheet.getByRole('button',{name:'Добавить правило'}).click();
  if(process.env.POTS_SCREEN_DIR)await page.screenshot({path:process.env.POTS_SCREEN_DIR+'/03-kak-otkladyvat.png',animations:'disabled'});
  await sheet.getByRole('button',{name:/Указать сумму самой/}).click();
  await sheet.getByRole('button',{name:/Первая копилка/}).click();
  await expect(sheet.getByLabel('Сколько отложить').first()).toHaveValue('900');
  expect(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  expect(await run(page,()=>JSON.stringify([S.rules,S.entries,S.payoutPrefs,S.recur,S.potPlans]))).toBe(before);
});

for(const width of [320,390]){
  test(`карточка копилки: день и неразрывная сумма пополнения при ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:740});await open(page);
    const before=await run(page,()=>{
      S.rules=[{id:'one',acc:'a',amt:17500,day:10,name:'Первое пополнение'},
        {id:'two',acc:'a',amt:15750,day:25,name:'Второе пополнение'}];
      return JSON.stringify(S.rules);
    });
    await showPots(page);
    const card=page.locator('.pot-hub-card').filter({hasText:'Первая копилка'});
    const rows=card.locator('.pot-hub-saving-rule');
    await expect(card.getByText('Откладывать',{exact:true})).toHaveCount(1);
    await expect(rows.locator('.s')).toHaveText(['С выплаты 10-го','С выплаты 25-го']);
    await expect(rows.locator('.amt')).toHaveText(['17 500 ₽','15 750 ₽']);
    expect(await rows.evaluateAll(items=>items.every(row=>{
      const [label,amount]=row.children,box=row.getBoundingClientRect();
      const l=label.getBoundingClientRect(),a=amount.getBoundingClientRect();
      const range=document.createRange();range.selectNodeContents(amount);
      return range.getClientRects().length===1 && l.right<=a.left && a.right<=box.right+1 &&
        Math.abs(a.right-box.right)<=1 && row.scrollWidth<=row.clientWidth+1;
    }))).toBe(true);
    await expect(page.locator('.pot-hub-card').filter({hasText:'Вторая копилка'}).getByText('Вручную',{exact:true})).toBeVisible();
    await expect(card.getByRole('button',{name:'Изменить пополнение',exact:true})).toBeVisible();
    expect(await run(page,()=>JSON.stringify(S.rules))).toBe(before);
    if(process.env.POT_SCREEN_DIR)await card.screenshot({path:`${process.env.POT_SCREEN_DIR}/kopilki-${width}.png`,animations:'disabled'});
  });
}

for(const width of [320,390]){
  test(`первый шаг в Копилках соответствует имеющимся данным, ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:680});await open(page);
    await run(page,()=>{S.accounts=S.accounts.slice(0,1);S.incomes=[];S.recur=[]});
    await showPots(page);
    const start=page.locator('.bill-stash-intro'),create=page.getByRole('button',{name:'Создать копилку',exact:true});
    const sheet=page.locator('#ov .sheet');
    await expect(start).toContainText('из свободных денег, без копилки');
    await expect(page.getByRole('heading',{name:'Будущие пополнения'})).toHaveCount(0);
    await expect(start.getByRole('button',{name:'Рассчитать пополнения'})).toHaveCount(0);
    expect((await create.boundingBox()).y).toBeLessThan((await start.boundingBox()).y);
    if(process.env.POT_SCREEN_DIR)await page.screenshot({path:process.env.POT_SCREEN_DIR+'/start-'+width+'.png',animations:'disabled'});
    await create.click();
    await expect(sheet).toBeVisible();
    await run(page,()=>{closeSheet();render()});
    const before=await run(page,()=>JSON.stringify([S.accounts,S.incomes,S.recur,S.rules]));
    await start.getByRole('button',{name:'Добавить платёж',exact:true}).click();
    await expect(sheet).toContainText('Свободные деньги');
    expect(await run(page,()=>JSON.stringify([S.accounts,S.incomes,S.recur,S.rules]))).toBe(before);
    await run(page,()=>{closeSheet();S.recur=[{id:'bill',name:'Интернет',amt:600,day:20,acc:'m'}];render()});
    await start.getByRole('button',{name:'Добавить доход',exact:true}).click();
    await expect(sheet).toContainText('Откуда получаешь деньги?');
    await run(page,()=>{closeSheet();S.incomes=[{id:'income',name:'Зарплата',amt:22000,day:10,acc:'m'}];render()});
    await start.getByRole('button',{name:'Рассчитать пополнения',exact:true}).click();
    await expect(sheet).toContainText('На что откладывать?');
    await expect(sheet).toContainText('Интернет');
  });

  test(`12 копилок не прячут Мои правила и Будущие пополнения, ${width} px`,async({page})=>{
    await page.setViewportSize({width,height:680});await open(page);
    const before=await run(page,()=>{
      S.rules=[{id:'one',acc:'a',amt:1000,day:10}];
      for(let i=0;i<10;i++)S.accounts.push({id:'extra'+i,type:'save',start:0,name:'Резерв '+(i+1)});
      return JSON.stringify([S.accounts,S.entries,S.rules,S.potPlans]);
    });
    await showPots(page);
    await expect(page.locator('.pot-hub-card')).toHaveCount(12);
    const rules=page.getByRole('button',{name:/Мои правила/}),future=page.getByRole('button',{name:'Будущие пополнения',exact:true});
    await expect(rules).toBeInViewport({ratio:1});
    await expect(future).toBeInViewport({ratio:1});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    if(process.env.POT_SCREEN_DIR)await page.screenshot({path:process.env.POT_SCREEN_DIR+'/configured-'+width+'.png',animations:'disabled'});
    const sheet=page.locator('#ov .sheet');
    await rules.click();
    await expect(sheet.getByRole('heading',{name:'Мои правила'})).toBeVisible();
    await run(page,()=>{closeSheet();render()});
    await future.click();
    await expect(sheet.getByRole('heading',{name:'Будущие пополнения'})).toBeVisible();
    expect(await run(page,()=>JSON.stringify([S.accounts,S.entries,S.rules,S.potPlans]))).toBe(before);
  });
}
