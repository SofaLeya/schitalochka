const { test, expect } = require('@playwright/test');
const { continueIncome, startIncome } = require('./helpers/income-editor');
async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker)) throw Error('Income source probe marker not found');
    await route.fulfill({response,body:html.replace(marker,'window.__incomeProbe = '+scenario.toString()+';\n'+marker)});
  });
  await page.goto('/index.html');
  return page.evaluate(()=>window.__incomeProbe());
}
test('daily, weekly, 14-day, 45-day, monthly intervals, exact dates and irregular income', async ({page})=>{
  const result=await probe(page,()=>{
    T='2026-11-25'; S.rucal={}; S.entries=[]; S.rules=[]; S.recur=[];
    const def={kind:'other',basis:'payment',amount:1000,net:true,tax:0,start:'2026-11-01',interval:45,unit:'days',shift:false,dates:[5,20],quantity:1};
    const rows=(freq,ym,extra={})=>{S.incomes=[{id:'src',name:'Test',day:5,amt:1000,source:{...def,freq,...extra}}];return incomeRows(ym)};
    const daily=rows('daily','2026-11');
    const weekly=rows('weekly','2026-11');
    const bi=rows('biweekly','2026-11');
    const custom=rows('custom','2026-12');
    const months=rows('custom','2027-02',{start:'2026-11-30',interval:3,unit:'months'});
    const dates=rows('dates','2026-11');
    const once=rows('once','2026-11');
    const irregular=rows('irregular','2026-11');
    return {daily:daily.length,unique:new Set(daily.map(r=>r.id)).size,weekly:weekly.map(r=>r.scheduled),bi:bi.map(r=>r.scheduled),custom:custom.map(r=>r.scheduled),months:months.map(r=>r.scheduled),dates:dates.map(r=>r.scheduled),once:once.length,irregular:irregular.length};
  });
  expect(result).toEqual({daily:30,unique:30,weekly:['2026-11-01','2026-11-08','2026-11-15','2026-11-22','2026-11-29'],bi:['2026-11-01','2026-11-15','2026-11-29'],custom:['2026-12-16'],months:['2027-02-28'],dates:['2026-11-05','2026-11-20'],once:1,irregular:0});
});
test('single source handles salary gross and net, preserves existing pair IDs and shifts payments',async ({page})=>{
  const result=await probe(page,()=>{
    T='2026-11-25';S.rucal={};S.entries=[];S.rules=[];S.recur=[];
    const config={kind:'tk',freq:'twice',basis:'month',amount:132000,net:false,tax:13,start:'2026-11-01',dates:[25,10],days:[1,2,3,4,5],hours:8,method:'days',shift:true,share:50,secondId:'old-second'};
    S.incomes=[{id:'old-second',name:'old',amt:57420,day:10,sourceParent:'salary'},{id:'salary',name:'Employer',day:25,amt:114840,source:config}];
    const first=incomeRows('2026-11').find(r=>r.id==='salary'),second=incomeRows('2026-12').find(r=>r.id==='old-second');
    const owner=sourceOwner(second.id).id;
    S.entries.push({id:'paid',iid:'salary',type:'i',date:'2026-11-25',amt:51678});
    const outstanding=plannedItems(T,20).filter(r=>r.kind==='in').map(r=>[r.date,r.amt]);
    S.incomes[1].source={...config,amount:114840,net:true};
    const netFirst=incomeRows('2026-11').find(r=>r.id==='salary').amt;
    S.incomes[1].source={...config,dates:[20,5],amount:50000,days:[1,3],hours:2,method:'hours'};
    const otp=incomeRows('2026-12').find(r=>r.id==='old-second');
    return {first:first.amt,second:second.amt,owner,netFirst,otp:[otp.scheduled,otp.amt],outstanding};
  });
  expect(result).toEqual({first:51678,second:63162,owner:'salary',netFirst:51678,otp:['2026-12-04',2736],outstanding:[['2026-12-10',63162]]});
});
test('payment occurrences can be independently marked and retain history on relink',async ({page})=>{
 const result=await probe(page,()=>{
   T='2026-11-25';S.entries=[];S.recur=[];S.rules=[];S.rucal={};
   S.incomes=[{id:'daily',name:'Work',amt:100,day:25,source:{freq:'daily',basis:'payment',kind:'other',net:true,amount:100,start:'2026-11-25',shift:false}}];
   const rows=incomeRows('2026-11'),a=rows[0],b=rows[1];
   S.entries.push({id:'p',iid:a.id,type:'i',date:'2026-11-25',amt:120,note:'Work'});
   healLinks();
   return {first:incomeFor(a,'2026-11'),second:incomeFor(b,'2026-11'),firstDone:doneFor('iid',a.id,'2026-11'),secondDone:doneFor('iid',b.id,'2026-11'),link:S.entries[0].iid,remaining:plannedItems(T,4).filter(r=>r.kind==='in').length};
 });
 expect(result).toEqual({first:120,second:100,firstDone:true,secondDone:false,link:'daily~2026-11-25',remaining:4});
});

test('guided form links existing salary and previews upcoming payments before saving',async ({page})=>{
 await probe(page,()=>{
   T='2026-11-25';S.entries=[];S.rules=[];S.recur=[];S.rucal={};
   S.incomes=[{id:'advance',name:'ТК · аванс',day:25,amt:57420},{id:'final',name:'ТК · окончаловка',day:10,amt:57420}];
   sh={id:'advance',k:'i',d:{name:'ТК · аванс',day:25,amt:57420}};incomeSourceSheet();
 });
 await startIncome(page, 'tk');
 await expect(page.locator('#is_calcgroup')).toBeHidden();
 await expect(page.locator('#is_taxbox')).toBeHidden();
 await page.fill('#is_name','ТК');
 await page.selectOption('#is_basis','month');
 await page.fill('#is_amount','132000');
 await page.selectOption('#is_taxmode','gross');
 await expect(page.locator('#is_taxbox')).toBeVisible();
 await page.fill('#is_tax','13');
 await continueIncome(page);
 await page.selectOption('#is_freq','twice');
 await expect(page.locator('#is_calcgroup')).toBeVisible();
 await page.selectOption('#is_link','final');
 await expect(page.locator('#is_second')).toHaveValue('10');
 await expect(page.locator('#is_start')).toBeVisible();
 await expect(page.locator('#is_preview')).toContainText(/51\s*678/);
 await expect(page.locator('#is_preview')).toContainText(/63\s*162/);
 await page.locator('#fm button[type=submit]').click();
 const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).incomes);
 expect(data.find(r=>r.id==='advance').source.secondId).toBe('final');
 expect(data.find(r=>r.id==='final').sourceParent).toBe('advance');
});
test('simple weekly payment form hides payroll settings and previews the schedule',async ({page})=>{
 await probe(page,()=>{
   T='2026-11-25';S.incomes=[];S.entries=[];S.recur=[];S.rules=[];
   sh={id:null,k:'i',d:{name:'',day:'',amt:''}};incomeSourceSheet();
 });
 await startIncome(page, 'side');
 await page.fill('#is_name','Подработка');
 await page.fill('#is_amount','1500');
 await continueIncome(page);
 await page.selectOption('#is_freq','weekly');
 await expect(page.locator('#is_start')).toBeVisible();
 await expect(page.locator('#is_datesbox')).toBeHidden();
 await expect(page.locator('#is_calcgroup')).toBeHidden();
 await expect(page.locator('#is_preview')).toContainText(/1\s*500/);
 await page.selectOption('#is_freq','irregular');
 await expect(page.locator('#is_start')).toBeHidden();
 await expect(page.locator('#is_preview')).toContainText('Без фиксированных дат');
});

test('targeted income file preserves current transactions, accounts and savings rules', async ({page})=>{
 const res=await probe(page,()=>{
   T='2026-11-25';S.rucal={};S.incomes=[{id:'a',name:'Аванс',day:25,amt:57420},{id:'b',name:'Остаток',day:10,amt:57420},{id:'c',name:'Пенсия',day:15,amt:1000}];
   S.entries=[{id:'today',iid:'a',type:'i',date:T,amt:51678}];S.recur=[{id:'r',name:'Платеж',amt:50,day:1}];S.rules=[{id:'rule',name:'Копилка',amt:100,day:25,acc:'a1'}];S.planFrom='2026-10-01';
   const keep=()=>JSON.stringify([S.entries,S.recur,S.rules,S.accounts,S.planFrom]);const before=keep();
   const p={kind:'tk',freq:'twice',basis:'month',amount:132000,net:false,tax:13,start:'2026-11-01',dates:[25,10],days:[1,2,3,4,5],hours:8,method:'days',shift:true,share:50};
   const file={app:'schitalochka-income-update',v:1,sources:[{advanceId:'a',finalId:'b',advanceName:'Аванс',finalName:'Остаток',name:'Работа',source:p}]};
   const invalid={...file,sources:[...file.sources,{...file.sources[0],advanceId:'missing'}]};
   const orig=JSON.stringify(S.incomes);let rejected=false;try{prepareIncomeUpdate(invalid)}catch(e){rejected=true}
   const unchanged=orig===JSON.stringify(S.incomes);
   S.incomes=prepareIncomeUpdate(file);
   const rows=incomeRows('2026-12');
   return {rejected,unchanged,kept:before===keep(),repeat:JSON.stringify(prepareIncomeUpdate(file))===JSON.stringify(S.incomes),rows:rows.map(r=>[r.id,r.amt]),actual:incomeFor(incomeRows('2026-11').find(r=>r.id==='a'),'2026-11')};
 });
 expect(res).toEqual({rejected:true,unchanged:true,kept:true,repeat:true,rows:[['a',57420],['b',63162],['b~2027-01-10',57420],['c',1000]],actual:51678});
});

async function openBudgetImport(page){
 await page.locator('.top [data-a=settings]').click();
 await page.locator('#ov [data-a=settingsPage][data-v=import]').click();
 await page.locator('#ov summary').filter({hasText:'Загрузить готовый бюджет'}).click();
}
test('JSON plan picker survives screen rerender and imports salary via real file change', async ({page})=>{
 await probe(page,()=>{
   S.incomes=[{id:'a',name:'Аванс',day:25,amt:57420},{id:'b',name:'Остаток',day:10,amt:57420}];
   S.demo=false;S.simple=false;S.setup=1;S.onb=1;S.entries=[];S.rules=[];S.recur=[];closeSheet();save();tab='plan';itab='payments';render();
   window.__planPicker=document.getElementById('pl_file');
   window.__rerenderPlan=()=>render();
 });
 await expect(page.locator('#ov')).toBeHidden();
 await openBudgetImport(page);
 await expect(page.locator('button[data-a="choosePlanFile"]')).toBeVisible();
 const [picked]=await Promise.all([page.waitForEvent('filechooser',{timeout:8000}),page.locator('button[data-a="choosePlanFile"]').click()]);
 await page.evaluate(()=>window.__rerenderPlan());
 expect(await page.evaluate(()=>window.__planPicker===document.getElementById('pl_file'))).toBe(true);
 const p={kind:'tk',freq:'twice',basis:'month',amount:132000,net:false,tax:13,start:'2026-11-01',dates:[25,10],days:[1,2,3,4,5],hours:8,method:'days',shift:true,share:50};
 const file={app:'schitalochka-income-update',v:1,sources:[{advanceId:'a',finalId:'b',advanceName:'Аванс',finalName:'Остаток',name:'Работа',source:p}]};
 await picked.setFiles({name:'income.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await expect(page.locator('.dlg .msg')).toContainText('Обновить только 1');
 await page.locator('.dlg .yes').click();
 await expect(page.locator('#toast')).toContainText('Настройки доходов обновлены');
 const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).incomes);
 expect(data.find(r=>r.id==='a').source.secondId).toBe('b');
 await openBudgetImport(page);
 await page.locator('#pl_file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('broken')});
 await expect(page.locator('#pl_msg')).toContainText('Не удалось загрузить файл');
});

test('paste JSON fallback validates and applies the same salary update',async ({page})=>{
 await probe(page,()=>{
  S.incomes=[{id:'a',name:'Аванс',day:25,amt:57420},{id:'b',name:'Остаток',day:10,amt:57420}];
  S.demo=false;S.simple=false;S.setup=1;S.onb=1;S.entries=[];S.rules=[];S.recur=[];closeSheet();save();tab='plan';itab='payments';render();
 });
 await expect(page.locator('#ov')).toBeHidden();
 await openBudgetImport(page);
 await page.getByText('Или вставить JSON текстом',{exact:true}).click();
 const p={kind:'tk',freq:'twice',basis:'month',amount:132000,net:false,tax:13,start:'2026-11-01',dates:[25,10],days:[1,2,3,4,5],hours:8,method:'days',shift:true,share:50};
 const file={app:'schitalochka-income-update',v:1,sources:[{advanceId:'a',finalId:'b',advanceName:'Аванс',finalName:'Остаток',name:'Работа',source:p}]};
 await page.fill('#pl_text',JSON.stringify(file));
 await page.locator('[data-a="pastePlanJson"]').click();
 await expect(page.locator('.dlg .msg')).toContainText('Обновить только 1');
 await page.locator('.dlg .yes').click();
 await expect(page.locator('#toast')).toContainText('Настройки доходов обновлены');
 const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).incomes);
 expect(data.find(r=>r.id==='a').source.secondId).toBe('b');
});

test('income calendar takes actual source dates in both modes, not obsolete manual days',async ({page})=>{
 const res=await probe(page,()=>{
  T='2026-11-25';S.rucal={};S.entries=[];S.rules=[];S.recur=[];S.payDays=[10,25];S.irreg=false;
  const p={kind:'other',basis:'payment',amount:1000,net:true,tax:0,start:'2026-11-01',freq:'twice',dates:[25,10],shift:true};
  S.incomes=[{id:'a',name:'Работа',source:p},{id:'b',name:'Банк',source:{...p,dates:[20,5]}}];
  S.simple=false;const full=nextPayDates(5),fullEnd=fcEnd();
  S.simple=true;const simple=nextPayDates(5),simpleEnd=fcEnd(),praise=isPayDay('2026-12-04'),nov=incomeCalendarMonth('2026-11');
  S.incomes=[{id:'w',name:'Weekly',source:{...p,freq:'weekly',start:'2026-11-29',shift:false}}];
  const weekly=nextPayDates(3);
  S.incomes=[{id:'c',name:'Irregular',source:{...p,freq:'irregular'}}];
  const irregular=nextPayDates(3);
  S.incomes=[];S.payDays=[5,25];const manual=nextPayDates(3),manualEnd=fcEnd();
  return {full,simple,fullEnd,simpleEnd,praise,nov,weekly,irregular,manual,manualEnd};
 });
 expect(res).toEqual({full:['2026-11-25','2026-12-04','2026-12-10','2026-12-18','2026-12-25'],simple:['2026-11-25','2026-12-04','2026-12-10','2026-12-18','2026-12-25'],fullEnd:'2026-12-04',simpleEnd:'2026-12-04',praise:true,nov:['2026-11-05','2026-11-10','2026-11-20','2026-11-25'],weekly:['2026-11-29','2026-12-06','2026-12-13'],irregular:[],manual:['2026-11-25','2026-12-04','2026-12-25'],manualEnd:'2026-12-04'});
});
test('simple mode can configure income sources without enabling payments tab',async ({page})=>{
 await probe(page,()=>{
   T='2026-11-25';S.demo=false;S.setup=1;S.onb=1;S.simple=true;S.incomes=[];S.entries=[];S.recur=[];S.rules=[];S.payDays=[10,25];closeSheet();save();tab='home';render();
 });
 await page.locator('#app [data-a="settings"]').click();
 await page.locator('.ux-settings[data-v=planning]').click();
 await page.locator('#ov summary',{hasText:'График поступлений'}).click();
 await expect(page.locator('#pd_in')).toHaveValue('10, 25');
 await page.locator('[data-a="editIncomeCalendar"]').click();
 await page.locator('#ov [data-a="newPlan"][data-k="i"]').click();
 await startIncome(page);
 await page.fill('#is_name','Работа');
 await page.fill('#is_amount','1000');
 await continueIncome(page);
 await page.selectOption('#is_freq','weekly');
 await page.locator('#fm button[type=submit]').click();
 await expect(page.locator('#ov h3')).toContainText('Источники дохода');
 await expect(page.locator('#ov')).toContainText('Работа');
 const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
 expect(data.simple).toBe(true);expect(data.incomes[0].source.freq).toBe('weekly');
 await page.locator('#ov [data-a="settings"]').click();
 await expect(page.locator('#ov h3')).toHaveText('Планирование');
 const schedule=page.locator('#ov summary',{hasText:'График поступлений'});
 if(await schedule.getAttribute('aria-expanded')!=='true' && !(await page.locator('#ov [data-a="editIncomeCalendar"]').isVisible()))await schedule.click();
 await expect(page.locator('#ov [data-a="editIncomeCalendar"]')).toBeVisible();
 await expect(page.locator('#pd_in')).toHaveCount(0);
 await expect(page.locator('#tabs [data-v="plan"]')).toHaveCount(0);
});
test('history removes automatic rule label, not rule or transaction data',async ({page})=>{
 const res=await probe(page,()=>{
  S.accounts.push({id:'save-test',name:'ИИ',type:'save',start:0});S.rules=[{id:'rule-test',name:'Claude',acc:'save-test',day:25,amt:1250}];
  const x={id:'transfer-test',type:'t',from:defAcc(),to:'save-test',amt:1250,note:'Claude · по плану',rule:'rule-test',date:T};
  S.entries=[x];const before=JSON.stringify([S.entries,S.rules]);const html=entryRow(x);
  return {html,manual:transferHistoryNote({note:'на отпуск'}),duplicate:transferHistoryNote({note:'Платежи · по плану'}),unchanged:before===JSON.stringify([S.entries,S.rules])};
 });
 expect(res.html).toContain('ИИ · по плану');expect(res.html).not.toContain('Claude');expect(res.manual).toBe('на отпуск');expect(res.duplicate).toBe('по плану');expect(res.unchanged).toBe(true);
});

test('completed payments stay collapsed and planning has no duplicate editors',async ({page})=>{
 await probe(page,()=>{
  T='2026-11-25';S.demo=false;S.setup=1;S.onb=1;S.simple=false;S.rucal={};
  S.incomes=[{id:'salary',name:'Работа',day:25,amt:1000}];
  S.recur=[{id:'bill',name:'Тестовый платёж',day:23,amt:100,cat:'other'}];
  S.entries=[{id:'paid',type:'e',rid:'bill',date:'2026-11-23',amt:100,cat:'other',acc:defAcc()}];
  S.rules=[];closeSheet();save();tab='plan';itab='payments';uiFold('planBillsMarked',true);render();
 });
 const marked=page.locator('[data-a=fold][data-v=planBillsMarked]');
 const completed=page.locator('.card').filter({has:marked}).getByRole('button',{name:'Отменить оплату'});
 await expect(marked).toHaveAttribute('aria-expanded','false');
 await expect(completed).toHaveCount(0);
 await marked.click();
 await expect(marked).toHaveAttribute('aria-expanded','true');
 await expect(completed).toBeVisible();
 await marked.click();
 await expect(completed).toHaveCount(0);
 const app=page.locator('#app');
 for(const text of ['Ещё планирование','Автопополнение копилок','План по категориям','Загрузить готовый бюджет','Работа']){
  await expect(app.getByText(text,{exact:true})).toHaveCount(0);
 }
 const back=page.getByRole('button',{name:'Назад к плану'});
 if(await back.count()) await back.click();
 await page.locator('.ux-plan-nav').getByRole('button',{name:'Копилки',exact:true}).click();
 await expect(app.getByRole('heading',{name:'План пополнений'})).toBeVisible();
 await page.getByRole('button',{name:'Назад к плану'}).click();
 await page.locator('details.plan-more summary').click();
 await page.getByRole('button',{name:'Дневной бюджет',exact:true}).click();
 await expect(app.getByText('План по категориям',{exact:true}).first()).toBeVisible();
 await expect(app.getByText('Редкие и крупные траты',{exact:true}).first()).toBeVisible();
 await expect(app.getByText('План на 3 месяца',{exact:true})).toHaveCount(0);
});
test('new income form shows basic questions and keeps advanced options available',async ({page})=>{
 await probe(page,()=>{sh={id:null,k:'i',d:{name:'',day:'',amt:''}};incomeSourceSheet()});
 await expect(page.getByRole('heading', { name: 'Откуда получаешь деньги?' })).toBeVisible();
 await startIncome(page, 'other');
 await expect(page.locator('#is_name')).toBeVisible();
 await expect(page.locator('#is_amount')).toBeVisible();
 await expect(page.locator('#is_kind')).toBeVisible();
 await expect(page.locator('#is_taxmode')).toBeVisible();
 await page.fill('#is_name', 'Доход');
 await page.selectOption('#is_taxmode','gross');
 await expect(page.locator('label[for=is_amount]')).toContainText('До налогов');
 await continueIncome(page);
 await expect(page.locator('#is_freq')).toBeVisible();
 await page.locator('#income-part-extras summary').click();
 await expect(page.locator('#is_planMode')).toBeVisible();
 await page.selectOption('#is_freq','weekly');
 await expect(page.locator('#is_start')).toBeVisible();
});

for(const simpleMode of [true,false]) test('compact home details fit small screens and preserve state, simple='+simpleMode,async ({page})=>{
 await page.setViewportSize({width:320,height:640});
 await probe(page,()=>{
  T='2026-11-25';S.demo=false;S.setup=1;S.onb=1;S.simple=true;S.irreg=false;S.incomes=[];S.rules=[];S.recur=[];S.entries=[];S.planCalc=null;S.dayLimit=500;
  S.accounts=[{id:'a1',name:'Основная карта',type:'main',start:10000},{id:'save-test',name:'Отпуск',type:'save',start:3000}];closeSheet();save();tab='home';render();
 });
 if(!simpleMode)await page.locator('[data-a=setMode][data-v=full]').click();
 const hero=page.locator('.hero').first(),details=page.locator('#ov .wallet-detail'),link=hero.locator('.home-detail-link');
 await expect(hero.locator('.stats > .stat')).toHaveCount(3);
 await expect(details).toBeHidden();
 await expect(hero.locator('[data-a=fcOpen]')).toBeVisible();
 await expect(hero.locator('.stats > .stat b')).toHaveCount(3);
 await expect(hero.locator('.stats > .stat > .lbl')).toHaveText(['На сегодня','В среднем','За месяц']);
 for(const width of [320,390]){
  await page.setViewportSize({width,height:640});
  const geometry=await hero.locator('.stats > .stat').evaluateAll(tiles=>tiles.map(tile=>{
   const box=tile.getBoundingClientRect(),amount=tile.querySelector('b'),label=tile.querySelector('.lbl');
   return {top:amount.getBoundingClientRect().top,height:box.height,width:box.width,labelTop:label.getBoundingClientRect().top-box.top,textGap:amount.getBoundingClientRect().top-label.getBoundingClientRect().bottom,amountTopRatio:(amount.getBoundingClientRect().top-box.top)/box.height,
    background:getComputedStyle(tile).backgroundColor,shadow:getComputedStyle(tile).boxShadow,
    labelFits:label.scrollWidth<=label.clientWidth+1,amountFits:amount.scrollWidth<=amount.clientWidth+1&&amount.getBoundingClientRect().bottom<=box.bottom,
    font:parseFloat(getComputedStyle(amount).fontSize),labelFont:parseFloat(getComputedStyle(label).fontSize)};
  }));
  expect(Math.max(...geometry.map(g=>g.top))-Math.min(...geometry.map(g=>g.top))).toBeLessThanOrEqual(1);
  expect(Math.max(...geometry.map(g=>g.height))-Math.min(...geometry.map(g=>g.height))).toBeLessThanOrEqual(1);
  for(const g of geometry){
   const diagnostic='viewport '+width+' / '+JSON.stringify(g);
   expect(Math.abs(g.width-g.height),diagnostic).toBeLessThanOrEqual(1);
   expect(g.background,diagnostic).toBe(geometry[0].background);
   expect(g.shadow,diagnostic).toBe(geometry[0].shadow);
   expect(g.labelFits&&g.amountFits,diagnostic).toBe(true);
   expect(g.font,diagnostic).toBeGreaterThanOrEqual(15);
   expect(g.labelFont,diagnostic).toBeGreaterThanOrEqual(12);
   expect(g.labelTop,diagnostic).toBeGreaterThanOrEqual(9);
   expect(g.labelTop,diagnostic).toBeLessThanOrEqual(16);
   expect(g.textGap,diagnostic).toBeGreaterThanOrEqual(3);
   expect(g.textGap,diagnostic).toBeLessThanOrEqual(18);
   expect(g.amountTopRatio,diagnostic).toBeGreaterThanOrEqual(.33);
   expect(g.amountTopRatio,diagnostic).toBeLessThanOrEqual(.5);
  }
 }
 await page.setViewportSize({width:320,height:640});
 // Check normal, six-digit and seven-digit values at narrow and ordinary phone widths.
 for(const width of [320,390,480]){
  await page.setViewportSize({width,height:640});
  const fitted=await hero.locator('.stats').evaluate(el=>{
   const tiles=Array.from(el.querySelectorAll('.stat'));
   const amounts=tiles.map(tile=>tile.querySelector('b'));
   const old=amounts.map(a=>a.textContent);
   const results=[];
   for(const values of [['2 708 ₽','123 456 ₽','999 999 ₽'],['123 456 ₽','654 321 ₽','999 999 ₽'],['1 234 567 ₽','-999 999 ₽','99 999 ₽']]){
    amounts.forEach((a,i)=>a.textContent=values[i]);window.dispatchEvent(new Event('resize'));
    results.push(amounts.map((a,i)=>{
     const rect=a.getBoundingClientRect(),tile=tiles[i].getBoundingClientRect(),stars=tiles[i].querySelector('.tile-stars');
     return {text:a.textContent,fit:a.scrollWidth<=a.clientWidth+1&&rect.left>=tile.left&&rect.right<=tile.right&&rect.bottom<=tile.bottom,
      oneLine:getComputedStyle(a).whiteSpace==='nowrap',font:parseFloat(getComputedStyle(a).fontSize),
      decor:stars.getAttribute('aria-hidden')==='true'&&getComputedStyle(stars).pointerEvents==='none'&&stars.getBoundingClientRect().top>=rect.bottom-2};
    }));
   }
   amounts.forEach((a,i)=>a.textContent=old[i]);window.dispatchEvent(new Event('resize'));
   return results;
  });
  for(const amount of fitted.flat()){
   expect(amount.fit&&amount.decor,JSON.stringify(amount)).toBe(true);
   expect(amount.font,JSON.stringify(amount)).toBeGreaterThanOrEqual(14);
  }
  expect(fitted[0][0].oneLine).toBe(true);
  expect(fitted[0][0].font).toBeGreaterThanOrEqual(fitted[0][1].font);
  if(width>=390)expect(fitted[1].every(x=>x.oneLine&&x.font>=15)).toBe(true);
 }
 await page.setViewportSize({width:320,height:640});
 const before=await page.evaluate(()=>localStorage.getItem('podkopka-v1'));
 await expect(link).toHaveText('Подробнее');
 await expect(hero.locator('.hero-head .home-detail-link')).toHaveCount(1);
 await expect(hero.locator('.hero-head [data-v=h_bal]')).toBeVisible();
 for(const width of [320,390]){
  await page.setViewportSize({width,height:640});
  const header=await hero.locator('.hero-head').evaluate(el=>{
   const label=el.querySelector('.hero-balance-label').getBoundingClientRect();
   const link=el.querySelector('.home-detail-link').getBoundingClientRect();
   const box=el.getBoundingClientRect();
   return {separated:label.right<=link.left+1,rightAligned:Math.abs(link.right-box.right)<=1,oneLine:Math.abs((label.top+label.bottom)/2-(link.top+link.bottom)/2)<=2,fit:el.scrollWidth<=el.clientWidth+1};
  });
  expect(header).toEqual({separated:true,rightAligned:true,oneLine:true,fit:true});
 }
 await page.setViewportSize({width:320,height:640});
 const heroHeight=await hero.evaluate(el=>el.getBoundingClientRect().height);
 await link.click();await expect(details).toBeVisible();
 await expect(link).toHaveAttribute('aria-haspopup','dialog');
 await expect(page.locator('#ov .sheet')).toHaveAttribute('role','dialog');
 await expect(details.locator('h4')).toHaveText(['☀ Сегодня',simpleMode?'На завтра':'До 25 декабря · 30 дней','Расходы в ноябре']);
 for(const label of ['Ещё можно потратить','Потрачено сегодня','План на день','В среднем за день','Потрачено за месяц',simpleMode?'Доступно завтра':'Доступно в день'])await expect(details).toContainText(label);
 await expect(details.locator('[data-a=planOpen]')).toBeVisible();
 await expect(hero.locator('.stats .fine, .stats .pbar')).toHaveCount(0);
 await expect(hero.locator('.stats > button[data-a=walletDetail]')).toHaveCount(3);
 expect(await hero.evaluate(el=>el.getBoundingClientRect().height)).toBe(heroHeight);
 const sheet=page.locator('#ov .sheet');
 // The sheet enters from below the viewport; check its settled geometry, not an animation frame.
 await sheet.evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})))});
 const geometry=await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,viewport:innerHeight,width:el.clientWidth,scrollWidth:el.scrollWidth}});
 expect(geometry.top,JSON.stringify(geometry)).toBeGreaterThanOrEqual(-1);
 expect(geometry.bottom,JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.viewport+1);
 expect(geometry.scrollWidth,JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.width+1);
 await details.locator('[data-a=close]').click();await expect(details).toBeHidden();
 for(const [index,section] of [[0,'today'],[1,'month'],[2,'month']]){
   const tile=hero.locator('.stats > button').nth(index);
   await expect(tile).toHaveAttribute('data-k',section);
   await tile.click();await expect(details.locator('[data-wallet-section='+section+']')).toBeInViewport();
   await details.locator('[data-a=close]').click();await expect(details).toBeHidden();
 }
 await hero.locator('[data-a=walletDetail][data-v=h_bal]').click();
 await expect(details.locator('h3')).toHaveText('Свободные деньги');
 await expect(details).toContainText('Основная карта');
 await expect(details).toContainText('Копилки');
 await expect(details).toContainText('3 000 ₽');
 const fold=details.locator('details');
 await expect(fold).not.toHaveAttribute('open','');
 await expect(fold.getByText('Отпуск',{exact:true})).toBeHidden();
 await fold.locator('summary').click();await expect(fold.getByText('Отпуск',{exact:true})).toBeVisible();
 expect(await hero.evaluate(el=>el.getBoundingClientRect().height)).toBe(heroHeight);
 await page.locator('#ov').click({position:{x:2,y:2}});await expect(details).toBeHidden();
 expect(await page.evaluate(()=>localStorage.getItem('podkopka-v1'))).toBe(before);
 expect(await hero.locator('.stats').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test.describe('Окна бюджета и свободных денег на телефоне', () => {
 test.use({isMobile:true,hasTouch:true});

 async function settle(sheet) {
  await sheet.evaluate(async el=>{
   await document.fonts.ready;
   await Promise.all(el.getAnimations().map(animation=>animation.finished));
  });
 }

 test('оба окна помещаются без прокрутки на четырёх размерах экрана',async ({page})=>{
  await probe(page,()=>{
   T='2026-12-02';S.demo=false;S.setup=1;S.onb=1;S.simple=false;S.irreg=false;S.cur='RUB';S.planFrom='2026-12-01';
   S.dayLimit=1500;S.planCalc=null;S.rules=[];S.rare=[];
   S.accounts=[{id:'a1',type:'main',start:30000},{id:'save',type:'save',name:'Отпуск',start:5000}];
   S.incomes=[{id:'salary',name:'Зарплата',amt:40000,day:10}];
   S.recur=[{id:'rent',name:'Интернет',amt:600,day:5,acc:'a1'}];
   S.entries=[{id:'coffee',type:'e',cat:'cafe',amt:250,date:T,acc:'a1'}];
   closeSheet();tab='home';render();
  });
  const hero=page.locator('.hero'),sheet=page.locator('#ov .wallet-detail-sheet');
  for(const [width,height] of [[320,600],[360,640],[390,844],[412,915]]){
   await page.setViewportSize({width,height});
   for(const [action,title,count] of [['h_can','Твой бюджет',3],['h_bal','Свободные деньги',2]]){
    await hero.locator(`[data-v=${action}]`).first().click();
    await expect(sheet).toHaveAccessibleName(title);
    await settle(sheet);
    const blocks=sheet.locator('.wallet-detail-block');
    await expect(blocks).toHaveCount(count);
    const geometry=await sheet.evaluate(el=>{
     const head=el.querySelector('.wallet-detail-head'),body=el.querySelector('.wallet-detail-body');
     const overflow=node=>[node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight];
     const amount=document.createRange();
     amount.selectNodeContents(body.querySelector('.wd-big'));
     return {sheet:overflow(el),body:overflow(body),scrollTop:body.scrollTop,amountLines:amount.getClientRects().length,
      headerOutside:!body.contains(head),separated:head.getBoundingClientRect().bottom<=body.getBoundingClientRect().top};
    });
    expect(geometry,`${title}, ${width} × ${height}`).toEqual({
     sheet:[0,0],body:[0,0],scrollTop:0,amountLines:1,headerOutside:true,separated:true,
    });
    await expect(sheet.locator('.wallet-detail-head')).toBeInViewport({ratio:1});
    for(const block of await blocks.all())await expect(block).toBeInViewport({ratio:1});

    if(action==='h_can'){
     await expect(blocks.locator('h4')).toHaveText(['☀ Сегодня','До 10 декабря · 8 дней','Расходы в декабре']);
     await expect(sheet.locator('.wd-month-grid > div')).toHaveCount(2);
     await expect(sheet.locator('.wallet-detail-block .pbar')).toBeVisible();
     const [remaining,spent,plan]=await sheet.locator('.wd-row:has(.wd-big), .wd-today-grid > *').evaluateAll(elements=>
      elements.map(el=>[...el.children].map(child=>child.getBoundingClientRect().toJSON())));
     expect(remaining[0].right).toBeLessThan(remaining[1].left);
     expect(remaining[0].bottom).toBeGreaterThan(remaining[1].top);
     expect(spent[1].right).toBeLessThan(plan[1].left);
     expect(spent[1].top).toBeCloseTo(plan[1].top,0);
    }
    await sheet.getByRole('button',{name:'Закрыть'}).click();
    await expect(sheet).toBeHidden();
   }
  }
  await hero.getByRole('button',{name:'Подробнее'}).click();
  const help=sheet.getByText('О дневном бюджете',{exact:true});
  await help.click();
  await expect(sheet.getByText(/учтены платежи и поступления/)).toBeVisible();
  await sheet.getByRole('button',{name:'Изменить план на день'}).click();
  await expect(page.locator('#ov .sheet h3')).toHaveText('План трат на день');
 });

 test('при длинных суммах и крупном тексте прокручивается только содержимое',async ({page})=>{
  await page.setViewportSize({width:320,height:400});
  await probe(page,()=>{
   T='2026-12-02';S.demo=false;S.setup=1;S.onb=1;S.simple=false;S.irreg=false;S.cur='RUB';S.planFrom='2026-12-01';
   S.dayLimit=123456789012;S.planCalc=null;S.rules=[];S.rare=[];
   S.accounts=[{id:'a1',type:'main',start:12345678901234}];
   S.incomes=[{id:'salary',name:'Зарплата',amt:40000,day:10}];
   S.recur=[{id:'rent',name:'Обязательный платёж',amt:500,day:5,acc:'a1',cur:'USD'}];
   S.entries=[{id:'expense',type:'e',cat:'cafe',amt:1234567890123,date:T,acc:'a1'}];
   S.mrate={};RT=null;
   localStorage.setItem('sch-big','1');bigApply();closeSheet();tab='home';render();
  });
  await page.locator('.home-detail-link').click();
  const sheet=page.getByRole('dialog',{name:'Твой бюджет'}),body=sheet.getByRole('region');
  await settle(sheet);
  await expect(sheet.locator('[data-fx=approx]')).toBeVisible();
  const header=sheet.locator('header'),start=await header.boundingBox();
  await body.evaluate(el=>el.scrollTop=el.scrollHeight);
  expect(await header.boundingBox()).toEqual(start);
  await expect(sheet.getByRole('button',{name:'Закрыть'})).toBeInViewport({ratio:1});
  await expect(body.getByText('Какие траты учтены',{exact:true})).toBeInViewport({ratio:1});
  expect(await body.evaluate(el=>{
   const bounds=el.getBoundingClientRect(),last=el.querySelector('[data-wallet-section=month] summary');
   const rect=last.getBoundingClientRect();
   return {scrolled:el.scrollTop>0,horizontal:el.scrollWidth-el.clientWidth,sheetScroll:el.closest('.sheet').scrollTop,
    reachable:rect.top>=bounds.top&&rect.bottom<=bounds.bottom&&last.contains(document.elementFromPoint(rect.left+10,(rect.top+rect.bottom)/2))};
  })).toEqual({scrolled:true,horizontal:0,sheetScroll:0,reachable:true});
  await sheet.getByRole('button',{name:'Закрыть'}).click();
  await expect(sheet).toBeHidden();
 });
});

test('compact mode switch and help use the same names on small screens',async ({page})=>{
 await page.setViewportSize({width:320,height:640});
 await probe(page,()=>{S.demo=false;S.setup=1;S.onb=1;S.simple=true;closeSheet();save();tab='home';render()});
 const modes=page.locator('.mode-switch');
 await expect(modes.locator('[data-v=simple]')).toHaveText('Учёт трат');
 await expect(modes.locator('[data-v=full]')).toHaveText('Планирование');
 expect(await modes.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await page.locator('[data-a=tip][data-v=mode]').click();
 await expect(page.locator('#tip_mode')).toBeVisible();
 await expect(page.locator('#tip_mode')).toContainText('Планирование');
 await page.locator('.top [data-a=help]').click();
 const help=page.locator('#ov');
 const summary=help.locator('summary',{hasText:'Режимы приложения'});
 const section=summary.locator('..');
 await expect(summary).toBeVisible();
 await summary.click();
 await expect(section).toHaveJSProperty('open',true);
 await expect(section.locator('.hb')).toBeVisible();
 await expect(section.locator('.hb')).toContainText('Автопополнение копилок',{ignoreCase:true});
 await expect(help).not.toContainText('Простой и полный режим');
});

test('compact budget details retain nonzero payments, waiting income and shortage warnings',async ({page})=>{
 const result=await probe(page,()=>{
  T='2026-11-25';S.demo=false;S.simple=false;
  const before=JSON.stringify(S);
  const regular=homeBudgetDetails({val:500,days:9,nextIn:'2026-12-04',due:1200,waitingToday:false},257,243);
  const waiting=homeBudgetDetails({val:500,days:1,nextIn:T,due:0,waitingToday:true},257,243);
  const shortage=homeBudgetDetails({val:-100,days:3,nextIn:'2026-11-28',due:1200,waitingToday:false},257,0);
  return {regular,waiting,shortage,unchanged:JSON.stringify(S)===before};
 });
 expect(result.regular).toContain('Будущие платежи');
 expect(result.regular).toContain('До 4 декабря · 9 дней');
 expect(result.waiting).toContain('Ждём доход');
 expect(result.waiting).not.toContain('Будущие платежи');
 expect(result.shortage).toContain('Может не хватить');
 expect(result.unchanged).toBe(true);
});

test('minimal wallet tiles keep separate spending and plan editing in details',async ({page})=>{
 const result=await probe(page,()=>{
  T='2026-11-25';S.demo=false;S.simple=false;
  const before=JSON.stringify(S);
  const html=homeBudgetDetails({val:500,days:9,nextIn:'2026-12-04',due:0,waitingToday:false},257,243,{avg:1428,total:35711,extra:62500,irrNote:'Хватит при этом темпе'});
  return {html,unchanged:JSON.stringify(S)===before};
 });
 expect(result.html).toContain('В среднем за день');
 expect(result.html).toContain('Потрачено за месяц');
 expect(result.html).toContain('Отдельные траты');
 expect(result.html).toMatch(/62\s500/);
 expect(result.html).toContain('data-a="planOpen"');
 expect(result.html).toContain('Хватит при этом темпе');
 expect(result.unchanged).toBe(true);
});

test('calculated daily availability remains distinct from the configured plan and tomorrow',async ({page})=>{
 const result=await probe(page,()=>{
  T='2026-11-25';S.demo=false;S.simple=false;
  const before=JSON.stringify(S);
  const pd={val:1234,days:9,nextIn:'2026-12-04',due:0,waitingToday:false};
  const html=homeBudgetDetails(pd,257,977);
  const doc=new DOMParser().parseFromString(html,'text/html');
  const value=Array.from(doc.querySelector('template').content.querySelectorAll('.wd-row')).find(row=>row.querySelector('span').textContent==='Доступно в день').querySelector('b').textContent;
  const shortage=homeBudgetDetails({...pd,val:-100},257,0);
  const simple=homeBudgetDetails(null,257,977);
  return {value,expected:money(1234),shortage,simple,unchanged:JSON.stringify(S)===before};
 });
 expect(result.value).toBe(result.expected);
 expect(result.shortage).toContain('Может не хватить');
 expect(result.simple).not.toContain('Доступно в день');
 expect(result.unchanged).toBe(true);
});

test('star corners use the selected monster theme palette',async ({page})=>{
 const result=await probe(page,()=>{
  const root=document.documentElement,old=root.getAttribute('data-pet');
  const values=Object.keys(PTHEME).map(k=>{
   root.setAttribute('data-pet',k);
   return {key:k,actual:getComputedStyle(root).getPropertyValue('--tile-sparkle').trim(),expected:PTHEME[k].spark};
  });
  if(old)root.setAttribute('data-pet',old);else root.removeAttribute('data-pet');
  return values;
 });
 expect(result).toHaveLength(20);
 expect(result.every(x=>x.actual===x.expected&&/^#[0-9a-f]{6}$/i.test(x.actual))).toBe(true);
 expect(new Set(result.map(x=>x.actual)).size).toBe(20);
});
