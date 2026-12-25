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


function staged(){
  const p=(account,day,amount,extra)=>({kind:'payout',account,day,amount,...extra});
  const keep=[p('Платежи',10,17000)];
  return {
    app:'schitalochka-pot-rules',v:2,currency:'RUB',autoStages:true,
    milestones:{goalAccount:'Заначка',goal:180000,debtAccount:'Долг'},
    stages:[
      {label:'Собираю резерв',changes:[...keep,p('Заначка',10,10000,{stop:true}),p('Абонементы',10,400)]},
      {label:'Закрываю долг',changes:[...keep,p('Долг',10,5000,{after:'Заначка'}),p('Долг',20,5000,{after:'Заначка'}),p('Фонд',20,2500,{after:'Заначка'}),p('Абонементы',10,220)]},
      {label:'Пополняю фонд',changes:[...keep,p('Фонд',10,10000,{after:'Долг'}),p('Фонд',20,10000,{after:'Долг'}),p('Абонементы',10,220)]}
    ],
    payments:[{name:'Аренда',account:'Платежи',amount:15000,first:'2026-12-11',every:1,cat:'rent'}],
    undated:[{name:'Домен',detail:'1 000 ₽ · ежегодно, месяц известен'}]
  };
}
async function setPhaseData(page){
  await open(page);
  await run(page,()=>{
    S.accounts.push({id:'goal',type:'save',start:170000,goal:180000,name:'Заначка'},
      {id:'debt',type:'debt',start:-10000,name:'Долг'},{id:'fund',type:'save',start:0,name:'Фонд'},
      {id:'bills',type:'save',start:0,name:'Платежи'},{id:'services',type:'save',start:0,name:'Абонементы'});
    S.rules=[{id:'current',acc:'bills',day:10,name:'Платежи',amt:17000},{id:'untouched',acc:'b',day:20,name:'Оставить как есть',amt:200}];
    S.potPlans.services={kind:'month',amt:500,since:T};
    S.incomes[0].amt=50000;
    S.incomes.push({id:'j1',name:'Первая выплата',day:10,scheduled:'2027-01-10',amt:50000,acc:'m'}, {id:'j2',name:'Вторая выплата',day:20,scheduled:'2027-01-20',amt:22000,acc:'m'});
  });
}
function importPhase(page,o=staged()){
  return page.evaluate(o=>potTest('()=>importPlanText('+JSON.stringify(JSON.stringify(o))+')'),o);
}
async function savePhase(page){
  const promise=importPhase(page);const dlg=page.locator('.dlg[role=dialog]');
  await dlg.getByRole('button',{name:'Применить план'}).click();await promise;
}

test('импорт всех этапов меняет только правила и расписание после явного подтверждения',async({page})=>{
  await setPhaseData(page);
  const state=()=>run(page,()=>JSON.stringify([S.accounts,S.incomes,S.entries,S.rules,S.potPlans,S.recur,S.planPhase]));
  const before=await state();
  const promise=importPhase(page);
  const dlg=page.locator('.dlg[role=dialog]');
  await expect(dlg).toContainText('Этапы · 3');
  await expect(dlg).toContainText('Домен');
  expect(await state()).toBe(before);
  await dlg.getByRole('button',{name:'Не менять'}).click();await promise;
  expect(await state()).toBe(before);
  await savePhase(page);
  const stored=await run(page,()=>({phase:planPhaseInfo(),income:S.incomes,accounts:S.accounts,entries:S.entries,rules:S.rules,plans:S.potPlans,bills:S.recur}));
  const orig=JSON.parse(before);
  expect([stored.accounts,stored.income,stored.entries]).toEqual(orig.slice(0,3));
  expect(stored.phase.index).toBe(0);
  expect(stored.phase.undated).toEqual(staged().undated);
  expect(stored.rules.find(r=>r.id==='current')).toMatchObject({stageMask:7,amt:17000});
  expect(stored.rules.find(r=>r.id==='untouched')).toEqual(orig[3][1]);
  expect(stored.plans.services.disabled).toBe(true);
  expect(stored.bills).toEqual([expect.objectContaining({name:'Аренда',acc:'bills',day:11,amt:15000})]);
  const after=await state();
  await savePhase(page);
  expect(await state()).toBe(after);
});

test('прогноз видит будущий этап, но факт, а не предпросмотр, включает его один раз',async({page})=>{
  await setPhaseData(page);await savePhase(page);
  const f=await run(page,()=>{
    const rows=potUpcoming(null,null,null,true).rows.slice(0,4);
    return {phase:S.planPhase.stage,rows:rows.map(r=>[r.date,r.phaseIndex,r.room/100,r.billShortCents||0,r.reserveShortCents||0,r.manualItems.map(i=>[i.acc,i.amt])])};
  });
  expect(f.phase).toBe(0);
  expect(f.rows).toEqual([
    ['2026-12-10',0,22600,0,0,[['bills',17000],['goal',10000],['services',400]]],
    ['2026-12-20',1,14300,0,0,[['b',200],['debt',5000],['fund',2500]]],
    ['2027-01-10',1,27780,0,0,[['bills',17000],['debt',5000],['services',220]]],
    ['2027-01-20',2,11800,0,0,[['b',200],['fund',10000]]],
  ]);
  const actual=await run(page,()=>{
    const push=(id,from,to,amt)=>{S.entries.push({id,type:'t',amt,from,to,date:T});saveLocal()};
    push('goal-reached','m','goal',10000);
    const first=S.planPhase.stage;
    push('emergency','goal','m',5000);
    const afterWithdrawal=planPhaseInfo().index;
    push('debt-closed','m','debt',10000);
    return [first,afterWithdrawal,S.planPhase.stage,ruleCap(S.rules.find(r=>r.acc==='fund'&&r.day===10))];
  });
  expect(actual).toEqual([1,1,2,10000]);
});

test('настройка суммы на текущем этапе не перезаписывает суммы остальных',async({page})=>{
  await setPhaseData(page);await savePhase(page);
  const r=await run(page,()=>{
    const rows=potManualRules('bills'),changed=[{...rows[0],amt:'18000'}];
    const draft=potWizardRulesAfter('bills',changed,rows,null,true);
    return draft.filter(r=>r.acc==='bills').map(r=>[r.id,r.amt,r.stageMask]);
  });
  expect(r).toEqual([['current',18000,1],['draft:dormant:0',17000,6]]);
});

test('неизвестный счёт не заменяет правила частично',async({page})=>{
  await setPhaseData(page);
  const before=await run(page,()=>JSON.stringify([S.rules,S.planPhase,S.potPlans,S.entries,S.recur]));
  const config=staged();config.stages[2].changes[1].account='Нет такого';
  await importPhase(page,config);
  await expect(page.locator('#toast')).toContainText('Ничего не изменилось');
  expect(await run(page,()=>JSON.stringify([S.rules,S.planPhase,S.potPlans,S.entries,S.recur]))).toBe(before);
});

test('предпросмотр этапов не показывает нехватку на отдельную раскладку',async({page})=>{
  await setPhaseData(page);
  await run(page,()=>{ S.incomes[0].amt=27000 });
  const o=staged();
  const baseline=await page.evaluate(o=>potTest('()=>{const d=preparePhasedPotRules('+JSON.stringify(o)+');const f=potUpcoming(null,null,null,true,d.rows,d.active,d.cfg,S.recur);return potPlanWarnings(f,r=>!!r.phaseLabel)}'),o);
  expect(baseline).toContain('на раскладку');
  const promise=importPhase(page,o),dlg=page.locator('.dlg[role=dialog]');
  await expect(dlg).toContainText('Этапы · 3');
  await expect(dlg).not.toContainText('на раскладку');
  await dlg.getByRole('button',{name:'Не менять'}).click();
  await promise;
});

test('справочные заметки без даты можно скрыть и вернуть, не меняя план и историю',async({page})=>{
  await page.clock.setFixedTime(new Date(2026,11,1,12));
  await setPhaseData(page);await savePhase(page);
  const finance=()=>run(page,()=>[S.accounts,S.entries,S.rules,S.recur,S.planPhase,S.potPlans,S.carry,S.payoutPrefs,S.ruleZero,balance()]);
  const before=await finance();
  const openBills=async()=>{
    await page.locator('[data-a=tab][data-v=plan]').click();
    await page.locator('[data-a=itab][data-v=payments]').click();
    await expect(page.locator('.plan-bills')).toContainText('Аренда');
  };
  await openBills();
  const notes=page.locator('.plan-bills-undated');
  await notes.locator('summary').click();
  await expect(notes).toContainText('Домен');
  await notes.getByRole('button',{name:'Скрыть заметки без даты'}).click();
  await expect(notes).toHaveCount(0);
  await expect(page.locator('.plan-bills')).toContainText('Аренда');
  expect(await finance()).toEqual(before);
  expect(await run(page,()=>S.ui.hideUndatedPayments)).toBe(true);
  await page.reload();await openBills();
  await expect(notes).toHaveCount(0);
  expect(await finance()).toEqual(before);
  // Cloud merge must preserve the preference and untouched notes when another
  // device updates unrelated UI fields. Adopt the merged snapshot as storage does.
  const merged=await run(page,()=>{
    const mine=JSON.parse(JSON.stringify(S)),base=JSON.parse(JSON.stringify(S)),remote=JSON.parse(JSON.stringify(S));
    delete base.ui.hideUndatedPayments;delete remote.ui.hideUndatedPayments;
    remote.ui.hideVacations=true;
    const out=merge3State(base,mine,remote);
    const raw=JSON.stringify(out);localStorage.setItem('podkopka-v1',raw);adoptStored(raw);return [out.ui.hideUndatedPayments,out.ui.hideVacations];
  });
  expect(merged).toEqual([true,true]);
  await expect(notes).toHaveCount(0);
  expect(await finance()).toEqual(before);
  await page.locator('[data-a=tab][data-v=home]').click();
  await page.locator('.top [data-a=settings]').click();
  await page.locator('.ux-settings[data-v=planning]').click();
  const toggle=page.getByRole('checkbox',{name:'Скрыть заметки без даты в платежах'});
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await page.reload();await openBills();
  await expect(notes).toBeVisible();
  await notes.locator('summary').click();
  await expect(notes).toContainText('Домен');
  expect(await finance()).toEqual(before);
});
