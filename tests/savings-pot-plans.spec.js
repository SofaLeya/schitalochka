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
  await page.getByRole('button',{name:'Посмотреть раскладку'}).click();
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
test('копилки без нового плана не растягивают экран, но доступны в выборе и ручных правилах',async({page})=>{
  await page.setViewportSize({width:320,height:680});await open(page);
  await run(page,()=>{
    for(let i=0;i<20;i++)S.accounts.push({id:'extra'+i,type:'save',start:0,name:'Резерв '+i});
    S.rules=[{id:'old',acc:'a',amt:900,day:10,name:'Старое'}];
  });
  await showPots(page);
  const card=page.locator('.pot-plans');
  await expect(card.getByRole('heading',{name:'Что хочу откладывать'})).toBeVisible();
  await expect(card.locator('[data-a="potPlanOpen"]')).toHaveCount(0);
  expect(await page.locator('.pot-advanced').evaluate(e=>e.open)).toBe(false);
  const add=card.getByRole('button',{name:'Добавить план'});
  expect((await add.boundingBox()).y).toBeLessThan(400);
  await add.click();
  const sheet=page.locator('#ov .sheet');
  await expect(sheet.getByText('Для какой копилки?')).toBeVisible();
  await expect(sheet.locator('[data-a="potPlanOpen"]')).toHaveCount(22);
  await sheet.getByRole('button',{name:'Первая копилка Ручные правила по выплатам'}).click();
  await expect(sheet.locator('h3')).toHaveText('Первая копилка');
  await page.getByRole('button',{name:'Отмена',exact:true}).click();
  await page.locator('.pot-advanced > summary').click();
  await expect(page.getByText('Автопополнение копилок')).toBeVisible();
  expect(await run(page,()=>S.rules.map(x=>x.id))).toEqual(['old']);
});

test('кнопка добавления выше действующих планов; их можно редактировать',async({page})=>{
  await page.setViewportSize({width:390,height:780});await open(page);
  await run(page,()=>{S.potPlans.a={kind:'month',amt:20000,since:T}});
  await showPots(page);
  const card=page.locator('.pot-plans'),active=card.locator('[data-a="potPlanOpen"]');
  await expect(active).toHaveCount(1);
  await expect(active).toContainText('Первая копилка');
  await expect(active).toContainText('со всех выплат');
  expect((await card.getByRole('button',{name:'Добавить план'}).boundingBox()).y).toBeLessThan((await active.boundingBox()).y);
  await active.click();
  await expect(page.locator('#pot_amt')).toHaveValue('20000');
  await page.getByRole('button',{name:'Отмена',exact:true}).click();
  await card.getByRole('button',{name:'Добавить план'}).click();
  await expect(page.locator('#ov .sheet [data-a="potPlanOpen"]')).toHaveCount(1);
  await expect(page.locator('#ov .sheet [data-a="potPlanOpen"]')).toContainText('Вторая копилка');
  expect(await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('если все копилки настроены, остаются планы без лишней кнопки',async({page})=>{
  await open(page);
  await run(page,()=>{
    S.potPlans.a={kind:'month',amt:1000,since:T};
    S.potPlans.b={kind:'month',amt:1500,since:T};
  });
  await showPots(page);
  const card=page.locator('.pot-plans');
  await expect(card.locator('[data-a="potPlanOpen"]')).toHaveCount(2);
  await expect(card.locator('[data-a="potPlanPick"]')).toHaveCount(0);
});

test('вложенные правила и пополнения раскрываются без пересоздания экрана и потери позиции',async({page})=>{
  await page.setViewportSize({width:320,height:580});await open(page);
  await run(page,()=>{
    S.rules=[{id:'one',acc:'a',amt:950,day:1,name:'Обычное правило'}];
    for(let i=0;i<16;i++){
      const id='extra'+i;S.accounts.push({id,type:'save',start:0,name:'Резерв '+i});
      S.potPlans[id]={kind:'month',amt:250,since:T};
    }
  });
  await showPots(page);
  const outer=page.locator('.pot-advanced');
  await outer.locator(':scope > summary').click();
  const header=outer.locator('[data-a="fold"][data-v="rules"]');
  await header.scrollIntoViewIfNeeded();
  const before=await header.evaluate(e=>{e.dataset.testMounted='1';return {y:e.getBoundingClientRect().top,scroll:window.scrollY}});
  expect(before.scroll).toBeGreaterThan(200);
  await header.click();
  await expect(header).toHaveAttribute('data-test-mounted','1');
  expect(await outer.evaluate(e=>e.open)).toBe(true);
  await expect(outer.getByText('Правила этой выплаты').first()).toBeVisible();
  expect(Math.abs((await header.boundingBox()).y-before.y)).toBeLessThan(3);
  const pf=outer.locator('[data-a="fold"][data-v="pf"]');
  await pf.click();
  await expect(pf).toHaveAttribute('aria-expanded','true');
  await expect(header).toHaveAttribute('aria-expanded','true');
  await pf.click();
  await expect(pf).toHaveAttribute('aria-expanded','false');
  expect(await outer.evaluate(e=>e.open)).toBe(true);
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
