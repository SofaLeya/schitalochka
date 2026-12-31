const {test,expect}=require('@playwright/test');
const KEY='podkopka-v1',MARKER='})();\n/* Новая версия на сайте:',ym='2026-12',day=25,today='2026-12-25';
const fixture=(extra={})=>({
  v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:1000,planFrom:ym+'-01',rare:[],
  accounts:[{id:'main',type:'main',name:'Карта',start:5000},{id:'a',type:'save',name:'Копилка А',start:0},{id:'b',type:'save',name:'Копилка Б',start:0}],
  incomes:[{id:'pay',name:'Зарплата',amt:1000,day,scheduled:today,sourceYM:ym,acc:'main'},{id:'later',name:'Следующая выплата',amt:3000,day:10,scheduled:'2027-01-10',sourceYM:'2027-01',acc:'main'}],
  rules:[{id:'rA',name:'А',acc:'a',day,amt:300},{id:'rB',name:'Б',acc:'b',day,amt:1000}],
  entries:[{id:'got',type:'i',iid:'pay',payYm:ym,amt:1000,date:today,acc:'main',cat:'salary'}],
  recur:[],carry:[],skips:[],ruleZero:{},payoutPrefs:{'day:25':{mode:'part',shortfallPolicy:'carryNext',surplusPolicy:'life'}},...extra,
});
async function open(page,state,width=390){
  await page.setViewportSize({width,height:740});await page.clock.setFixedTime(new Date(today+'T12:00:00'));
  await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text();
    const probe=`window.__PS={
      keys(){return payoutIncomes(25,'2026-12',null).map(r=>[r.id,payKey(r)])},
      open(occ,edit){return __schPayoutDist.open(25,'2026-12',!!edit,occ||null)},
      rerender(){render()},totals(){return poTotals()},pending(){return pendingPayouts()},
      events(){return plannedItems(T,61)},carryTarget(c){return carryForPayout(+c.toDate.slice(-2),c.toDate.slice(0,7),c.toDate,c.toPayKey)},gap(){return cashGapForecast().walk.events},
      merge(b,l,r){return merge3State(b,l,r)},balance(){return balance()},
      remaining(r,period){return ruleRemaining(S.rules.find(x=>x.id===r),period)}
    };\n`;
    await route.fulfill({response,body:html.replace(MARKER,probe+MARKER)});
  });
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  await page.goto('/index.html');await page.waitForFunction(()=>window.__PS);
}
const raw=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
const read=page=>page.evaluate(()=>window.__PS.totals());
const input=(page,r)=>page.locator('.po_in[data-rule="'+r+'"]');
const skip=(page,name)=>page.getByRole('button',{name:'Пропустить · '+name,exact:true});
const restore=(page,name)=>page.getByRole('button',{name:'Вернуть · '+name,exact:true});
const currentKey=async(page,id='pay')=>(await page.evaluate(()=>window.__PS.keys())).find(x=>x[0]===id)[1];
const launch=async(page,occ,edit=false)=>{await page.evaluate(([occ,edit])=>window.__PS.open(occ,edit),[occ,edit]);await expect(page.locator('#ov .payout-sheet')).toBeVisible()};
const commit=async page=>{await page.locator('#ov [data-a=poDo]').click();await expect(page.locator('#ov .payout-sheet')).toHaveCount(0)};
const transfers=r=>r.entries.filter(e=>e.type==='t');
const flags=r=>Object.values(r.ruleZero||{}).filter(v=>v&&typeof v==='object'&&v.rule);
test('пропуск/вернуть ручную сумму, отмена, перенос только другой копилки',async({page})=>{
  await open(page,fixture(),320);const occ=await currentKey(page),before=await raw(page);
  await launch(page,occ);
  await input(page,'rA').fill('249');
  const b=await input(page,'rB').inputValue(),t=await read(page);
  await skip(page,'Копилка А').click();
  await expect(input(page,'rA')).toHaveValue('0');await expect(input(page,'rB')).toHaveValue(b);
  expect((await read(page)).life).toBe(Math.max(0,1000-Number(b)));
  expect((await input(page,'rA').getAttribute('readonly'))!==null).toBeTruthy();
  await expect(input(page,'rA').locator('..').locator('.po_ck')).toBeDisabled();
  await restore(page,'Копилка А').click();await expect(input(page,'rA')).toHaveValue('249');
  await skip(page,'Копилка А').click();
  await page.locator('#ov [data-a=close]').click();
  expect((await raw(page)).ruleZero).toEqual(before.ruleZero);
  expect((await raw(page)).entries).toEqual(before.entries);
  await launch(page,occ);
  const old=Number(await input(page,'rA').inputValue()),other=Number(await input(page,'rB').inputValue());
  await skip(page,'Копилка А').click();
  await expect(input(page,'rB')).toHaveValue(String(other));
  await expect(page.locator('#po_life')).toContainText(String(1000-other));
  expect(await page.locator('#ov .sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await commit(page);
  const after=await raw(page);
  expect(transfers(after)).toHaveLength(1);
  expect(transfers(after)[0]).toMatchObject({rule:'rB',amt:other});
  expect(after.carry.filter(c=>c.acc==='a')).toHaveLength(0);
  expect(after.carry.filter(c=>c.acc==='b').reduce((a,c)=>a+c.amt,0)).toBe(1000-other);
  const target=after.carry.find(c=>c.acc==='b');expect(target.toPayKey).toBeTruthy();expect(target.toDate>today).toBeTruthy();
  expect(await page.evaluate(c=>window.__PS.carryTarget(c),target)).toEqual([expect.objectContaining({id:target.id,amt:1000-other})]);
  expect(flags(after)).toHaveLength(1);expect(flags(after)[0]).toMatchObject({rule:'rA',ym,scope:occ,value:String(old)});
  expect(after.rules).toEqual(before.rules);expect(after.accounts).toEqual(before.accounts);
  await page.reload();await page.waitForFunction(()=>window.__PS);
  expect((await page.evaluate(()=>window.__PS.pending())).filter(p=>p.occ===occ)).toHaveLength(0);
  expect((await page.evaluate(()=>window.__PS.gap())).filter(e=>e.id==='rA'&&e.ym===ym)).toHaveLength(0);
  expect(await page.evaluate(()=>window.__PS.remaining('rA','2027-01'))).toBe(300);
  const remote=JSON.parse(JSON.stringify(before));remote.dayLimit=777;
  const merged=await page.evaluate(([b,l,r])=>window.__PS.merge(b,l,r),[before,after,remote]);
  expect(flags(merged)).toEqual(flags(after));expect(merged.dayLimit).toBe(777);
});
test('только пропуск сохраняет ноль переводов и его можно восстановить через редактирование',async({page})=>{
  await open(page,fixture({rules:[{id:'rA',name:'А',acc:'a',day,amt:300}]}));
  const occ=await currentKey(page),before=await raw(page),balance=await page.evaluate(()=>window.__PS.balance());
  await launch(page,occ);await skip(page,'Копилка А').click();await commit(page);
  const skipped=await raw(page);expect(transfers(skipped)).toHaveLength(0);expect(skipped.carry).toHaveLength(0);
  expect(await page.evaluate(()=>window.__PS.balance())).toBe(balance);
  expect(flags(skipped)).toHaveLength(1);
  await page.reload();await page.waitForFunction(()=>window.__PS);
  expect((await page.evaluate(()=>window.__PS.pending())).filter(p=>p.occ===occ)).toHaveLength(0);
  expect((await page.evaluate(()=>window.__PS.events())).filter(e=>e.id==='rA'&&e.ym===ym)).toHaveLength(0);
  await launch(page,occ,true);await expect(restore(page,'Копилка А')).toBeVisible();
  await expect(input(page,'rA')).toHaveValue('0');await restore(page,'Копилка А').click();await expect(input(page,'rA')).toHaveValue('300');
  await page.locator('#ov [data-a=close]').click();expect(flags(await raw(page))).toEqual(flags(skipped));
  await launch(page,occ,true);await restore(page,'Копилка А').click();await commit(page);
  const restored=await raw(page);expect(flags(restored)).toHaveLength(0);
  expect(transfers(restored)).toHaveLength(1);expect(transfers(restored)[0]).toMatchObject({rule:'rA',amt:300});
  expect(restored.carry).toHaveLength(0);expect(restored.rules).toEqual(before.rules);
  const peer=JSON.parse(JSON.stringify(skipped));peer.dayLimit=444;
  const merged=await page.evaluate(([b,l,r])=>window.__PS.merge(b,l,r),[skipped,restored,peer]);
  expect(flags(merged)).toHaveLength(0);expect(merged.dayLimit).toBe(444);
});
test('две выплаты одного дня: пропуск в первой не закрывает правило второй',async({page})=>{
  const st=fixture({
    accounts:[...fixture().accounts,{id:'second',type:'other',live:true,name:'Вторая карта',start:5000}],
    incomes:[{id:'pay',name:'Первая',day,amt:1000,acc:'main'},{id:'pay2',name:'Вторая',day,amt:1000,acc:'second'}],
    entries:[...fixture().entries,{id:'got2',type:'i',iid:'pay2',payYm:ym,amt:1000,date:today,acc:'second',cat:'salary'}],
    rules:[{id:'rA',name:'А',acc:'a',day,amt:300},{id:'rB',name:'Б',acc:'b',day,amt:600}]
  });
  await open(page,st);
  const one=await currentKey(page),two=await currentKey(page,'pay2');await launch(page,one);
  await skip(page,'Копилка А').click();await commit(page);
  expect(flags(await raw(page))[0].scope).toBe(one);
  await page.reload();await page.waitForFunction(()=>window.__PS);
  const pending=await page.evaluate(()=>window.__PS.pending());
  expect(pending.some(p=>p.occ===one)).toBeFalsy();
  expect(pending.find(p=>p.occ===two).rules.map(r=>r.id)).toEqual(['rA']);
  await launch(page,two);await expect(input(page,'rA')).toHaveValue('300');
  await commit(page);
  const after=await raw(page);expect(transfers(after).filter(e=>e.rule==='rA')).toEqual([expect.objectContaining({amt:300,payKey:two,from:'second'})]);
  expect(after.carry).toHaveLength(0);
  await page.reload();await page.waitForFunction(()=>window.__PS);
  await launch(page,one,true);
  await expect(restore(page,'Копилка А')).toBeDisabled();
  await expect(input(page,'rA')).toHaveValue('0');
  await expect(page.locator('.po-skipped')).toContainText('Правило больше не требует взноса');
  await commit(page);
  expect(transfers(await raw(page)).filter(e=>e.rule==='rA')).toEqual(transfers(after).filter(e=>e.rule==='rA'));
});
for(const dest of ['rules','a']){
  test('всё в копилки: пропуск не распределяется снова ('+dest+')',async({page})=>{
    const st=fixture({rules:[{id:'rA',name:'А',acc:'a',day,amt:200},{id:'rB',name:'Б',acc:'b',day,amt:300}],
      payoutPrefs:{'day:25':{mode:'all',allRest:dest,shortfallPolicy:'carryNext'}}});
    await open(page,st);const occ=await currentKey(page);await launch(page,occ);
    const original=await read(page);expect(original.sum).toBe(1000);
    await skip(page,'Копилка А').click();const skipped=await read(page);expect(skipped.life).toBeGreaterThan(0);
    await expect(input(page,'rA')).toHaveValue('0');
    await page.locator('#po_mode_part').click();await expect(input(page,'rA')).toHaveValue('0');
    await page.locator('#po_mode_all').click();await expect(input(page,'rA')).toHaveValue('0');
    expect((await read(page)).life).toBeGreaterThanOrEqual(skipped.life);
    await page.locator('#po_inc').fill('1200');await expect(input(page,'rA')).toHaveValue('0');
    expect((await read(page)).life).toBeGreaterThanOrEqual(skipped.life);
    await page.locator('#po_inc').fill('1000');await expect(input(page,'rA')).toHaveValue('0');
    await commit(page);
    const after=await raw(page);expect(transfers(after).every(e=>e.to!=='a')).toBeTruthy();
    expect(after.carry.every(c=>c.acc!=='a')).toBeTruthy();
    expect(transfers(after).reduce((a,e)=>a+e.amt,0)).toBeLessThan(1000);
  });
}
test('частичная отмечаемая выплата + skip остаётся при poIncomeDlg и carryNext/free',async({page})=>{
  await open(page,fixture({entries:[]}));
  const occ=await currentKey(page);await launch(page,occ);
  await skip(page,'Копилка А').click();
  await page.locator('#po_short').selectOption('free');
  await expect(input(page,'rA')).toHaveValue('0');
  await page.locator('#po_short').selectOption('carryNext');
  await expect(input(page,'rA')).toHaveValue('0');
  await page.locator('#ov [data-a=poDo]').click();
  const dlg=page.locator('.dlg.po-inc-dlg');await expect(dlg).toBeVisible();
  await dlg.locator('.pi_amt').fill('600');
  await dlg.locator('button.yes').click();
  await expect(dlg).toHaveCount(0);await expect(page.locator('#ov .payout-sheet')).toHaveCount(0);
  const after=await raw(page);
  expect(after.entries.filter(e=>e.type==='i')).toEqual([expect.objectContaining({amt:600,iid:'pay'})]);
  expect(transfers(after).every(e=>e.rule!=='rA')).toBeTruthy();
  expect(after.carry.every(c=>c.acc!=='a')).toBeTruthy();
  expect(flags(after)).toHaveLength(1);
});

test('повторное открытие выплаты с пропуском не дублирует полностью перенесённый взнос',async({page})=>{
  await open(page,fixture());const occ=await currentKey(page);
  await launch(page,occ);await skip(page,'Копилка А').click();await input(page,'rB').fill('0');await commit(page);
  const moved=await raw(page);expect(transfers(moved)).toHaveLength(0);
  expect(moved.carry.filter(c=>c.acc==='b').reduce((n,c)=>n+c.amt,0)).toBe(1000);
  await page.reload();await page.waitForFunction(()=>window.__PS);
  await launch(page,occ,true);await expect(restore(page,'Копилка А')).toBeVisible();
  await expect(input(page,'rB')).toHaveCount(0);
  await commit(page);const result=await raw(page);
  expect(transfers(result)).toEqual(transfers(moved));expect(result.carry).toEqual(moved.carry);
});

for(const width of [320,390])test('вторичная ссылка пропустить/вернуть компактна и доступна '+width+'px',async({page})=>{
  await open(page,fixture(),width);
  const before=await raw(page);
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  const fold=page.locator('.pot-configured-pending');
  if(await fold.count()&&!(await fold.evaluate(el=>el.open)))await fold.locator('summary .pending-title').click();
  await page.locator('[data-a=applyP]').first().click();
  const btn=skip(page,'Копилка А'),sheet=page.locator('#ov .payout-sheet');
  await expect(sheet).toBeVisible();await expect(btn).toBeVisible();
  // The opening slide uses a fractional transform. Measure the settled geometry,
  // otherwise DOMRect may report 43.999969px for a 44px target.
  await expect(sheet).toHaveCSS('transform','none');
  const geometry=await btn.evaluate(b=>{
    const row=b.closest('.po-row'),inp=row.querySelector('.po_in'),ck=row.querySelector('.po_ck');
    const box=b.getBoundingClientRect(),r=row.getBoundingClientRect(),i=inp.getBoundingClientRect(),c=ck.getBoundingClientRect();
    const st=getComputedStyle(b);return {h:box.height,w:box.width,rowH:r.height,contained:box.left>=r.left&&box.right<=i.left&&i.right<=c.left,background:st.backgroundColor,weight:st.fontWeight,shadow:st.boxShadow};
  });
  expect(geometry.h).toBeGreaterThanOrEqual(44);expect(geometry.w).toBeGreaterThanOrEqual(44);
  expect(geometry.rowH).toBeLessThanOrEqual(80);expect(geometry.contained).toBeTruthy();
  expect(geometry.background).toBe('rgba(0, 0, 0, 0)');expect(geometry.weight).toBe('400');expect(geometry.shadow).toBe('none');
  expect(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  const previous=await input(page,'rA').inputValue();
  await btn.click();await expect(input(page,'rA')).toHaveValue('0');
  await expect(restore(page,'Копилка А')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await restore(page,'Копилка А').click();await expect(input(page,'rA')).toHaveValue(previous);
  await sheet.getByRole('button',{name:'Отмена',exact:true}).click();
  expect((await raw(page)).entries).toEqual(before.entries);expect((await raw(page)).ruleZero).toEqual(before.ruleZero);
});

test('раскрытые готовые выплаты не схлопываются при повторной отрисовке плана',async({page})=>{
  await open(page,fixture());
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  const fold=page.locator('.pot-configured-pending');
  await expect(fold).toBeVisible();
  expect(await fold.evaluate(el=>el.open)).toBeFalsy();
  await fold.locator('summary .pending-title').click();
  await expect(fold.locator('[data-a=applyP]')).toBeVisible();
  const before=await raw(page);
  // Deterministically reproduce an unrelated asynchronous render between the
  // user's disclosure click and clicking «Разложить».
  await page.evaluate(()=>window.__PS.rerender());
  expect(await fold.evaluate(el=>el.open)).toBeTruthy();
  await expect(fold.locator('[data-a=applyP]')).toBeVisible();
  await fold.locator('[data-a=applyP]').first().click();
  await expect(page.locator('#ov .payout-sheet')).toBeVisible();
  await page.locator('#ov .payout-sheet').getByRole('button',{name:'Отмена',exact:true}).click();
  expect((await raw(page)).entries).toEqual(before.entries);
  await fold.locator('summary .pending-title').click();
  await page.evaluate(()=>window.__PS.rerender());
  expect(await fold.evaluate(el=>el.open)).toBeFalsy();
});

for(const width of [320,390])for(const theme of ['light','dark'])test('видимое действие в свернутой карточке готовой выплаты '+width+' '+theme,async({page})=>{
  await page.emulateMedia({colorScheme:theme});await open(page,fixture(),width);
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  const fold=page.locator('.pot-configured-pending'),action=fold.locator('.pending-action');
  await expect(fold).toBeVisible();expect(await fold.evaluate(el=>el.open)).toBeFalsy();
  await expect(action).toBeVisible();await expect(action).toHaveText('Разложить');
  const box=await action.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);
  expect(await fold.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  const before=await raw(page);
  await action.click();
  const sheet=page.locator('#ov .payout-sheet');await expect(sheet).toBeVisible();await expect(input(page,'rA')).toBeVisible();
  expect(await fold.evaluate(el=>el.open)).toBeFalsy();
  await sheet.getByRole('button',{name:'Отмена',exact:true}).click();
  expect((await raw(page)).entries).toEqual(before.entries);expect((await raw(page)).rules).toEqual(before.rules);
  await expect(action).toBeVisible();
});
test('несколько готовых выплат: явный выбор открывает список, а не распределяет деньги',async({page})=>{
  const st=fixture({rules:[...fixture().rules,{id:'earlier',name:'Раньше',acc:'a',day:20,amt:200}]});
  await open(page,st);
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  const fold=page.locator('.pot-configured-pending'),action=fold.locator('.pending-action');
  await expect(action).toHaveText('Выбрать');
  const before=await raw(page);await action.click();
  expect(await fold.evaluate(el=>el.open)).toBeTruthy();
  await expect(fold.locator('[data-a=applyP]')).toHaveCount(2);
  await expect(action).toBeHidden();
  await expect(page.locator('#ov .payout-sheet')).toHaveCount(0);
  await page.evaluate(()=>window.__PS.rerender());expect(await fold.evaluate(el=>el.open)).toBeTruthy();
  await fold.locator('summary .pending-title').click();expect(await fold.evaluate(el=>el.open)).toBeFalsy();
  await expect(action).toBeVisible();expect((await raw(page)).entries).toEqual(before.entries);
});

test('пропуск: выбор других копилок закрывает дефицит без переноса, отмена обратима',async({page})=>{
  await open(page,fixture(),320);const occ=await currentKey(page),before=await raw(page);
  await launch(page,occ);const initial=await read(page),a=await input(page,'rA').inputValue(),b=await input(page,'rB').inputValue();
  expect(initial.sum).toBe(1000);
  await skip(page,'Копилка А').click();expect((await read(page)).life).toBe(Number(a));
  const redistribute=page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true});
  await redistribute.click();await expect(input(page,'rB')).toHaveValue('1000');
  await expect(page.locator('#po_cl')).toBeHidden();expect(await read(page)).toMatchObject({sum:1000,life:0,short:0});
  expect(await page.locator('#ov .sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await page.getByRole('button',{name:'Оставить на жизнь · Копилка А',exact:true}).click();
  await expect(input(page,'rB')).toHaveValue(b);expect((await read(page)).life).toBe(Number(a));
  await redistribute.click();await restore(page,'Копилка А').click();await expect(input(page,'rA')).toHaveValue(a);await expect(input(page,'rB')).toHaveValue(b);
  await skip(page,'Копилка А').click();await redistribute.click();
  await page.locator('#ov [data-a=close]').click();expect((await raw(page)).entries).toEqual(before.entries);expect(flags(await raw(page))).toEqual([]);
  await launch(page,occ);await skip(page,'Копилка А').click();await redistribute.click();await commit(page);
  const after=await raw(page);expect(transfers(after)).toEqual([expect.objectContaining({rule:'rB',amt:1000,to:'b'})]);
  expect(after.carry).toEqual([]);expect(flags(after)).toEqual([expect.objectContaining({rule:'rA',scope:occ,other:true})]);
  expect(after.rules).toEqual(before.rules);
  await page.reload();await page.waitForFunction(()=>window.__PS);expect((await page.evaluate(()=>window.__PS.pending())).filter(p=>p.occ===occ)).toHaveLength(0);
  await launch(page,occ,true);await expect(page.locator('.po-skipped')).toContainText('в другие копилки');await expect(input(page,'rA')).toHaveValue('0');await expect(input(page,'rB')).toHaveValue('1000');
  await commit(page);expect(transfers(await raw(page))).toEqual(transfers(after));
});

for(const dest of ['rules','a']){
  test('перераспределение в режиме всё в копилки, не возвращается в пропущенную ('+dest+')',async({page})=>{
    await open(page,fixture({rules:[{id:'rA',name:'А',acc:'a',day,amt:200},{id:'rB',name:'Б',acc:'b',day,amt:300}],payoutPrefs:{'day:25':{mode:'all',allRest:dest,shortfallPolicy:'carryNext'}}}),390);
    const occ=await currentKey(page);await launch(page,occ);
    await skip(page,'Копилка А').click();expect((await read(page)).life).toBeGreaterThan(0);
    await page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true}).click();
    expect(await read(page)).toMatchObject({sum:1000,life:0,short:0});await expect(input(page,'rB')).toHaveValue('1000');
    await page.locator('#po_inc').fill('1200');await expect(input(page,'rA')).toHaveValue('0');expect((await read(page)).sum).toBe(1200);
    await page.locator('#po_inc').fill('1000');await commit(page);
    const after=await raw(page);expect(transfers(after)).toEqual([expect.objectContaining({rule:'rB',amt:1000,to:'b'})]);
    expect(after.carry).toEqual([]);expect(flags(after)[0].other).toBe(true);
  });
}

test('несколько пропусков: резерв на жизнь другой копилки сохраняется, отмеченные переводы не трогаем',async({page})=>{
  const st=fixture({accounts:[...fixture().accounts,{id:'c',type:'save',name:'Копилка В',start:0},{id:'d',type:'save',name:'Копилка Г',start:0}],rules:[{id:'rA',name:'А',acc:'a',day,amt:250},{id:'rB',name:'Б',acc:'b',day,amt:1000},{id:'rC',name:'В',acc:'c',day,amt:250},{id:'rD',name:'Г',acc:'d',day,amt:250}]});
  await open(page,st);const occ=await currentKey(page);await launch(page,occ);
  const c=Number(await input(page,'rC').inputValue()),d=await input(page,'rD').inputValue();
  await input(page,'rD').locator('..').locator('.po_ck').check();
  await skip(page,'Копилка В').click();await skip(page,'Копилка А').click();
  await page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true}).click();
  await expect(input(page,'rD')).toHaveValue(d);await expect(input(page,'rC')).toHaveValue('0');expect((await read(page)).life).toBe(c);
  await commit(page);const f=await raw(page);
  expect(transfers(f).filter(e=>e.to==='a'||e.to==='c')).toHaveLength(0);
  expect(transfers(f).filter(e=>e.to==='d')).toHaveLength(1);
  expect(flags(f).find(v=>v.rule==='rA').other).toBe(true);expect(flags(f).find(v=>v.rule==='rC').other).toBeUndefined();
  expect(f.carry.every(x=>x.acc!=='a'&&x.acc!=='c')).toBe(true);
});

test('второй пропуск после перераспределения не резервирует одну сумму дважды',async({page})=>{
  const st=fixture({accounts:[...fixture().accounts,{id:'c',type:'save',name:'Копилка В',start:0}],rules:[{id:'rA',name:'А',acc:'a',day,amt:200},{id:'rB',name:'Б',acc:'b',day,amt:600},{id:'rC',name:'В',acc:'c',day,amt:600}]});
  await open(page,st);const occ=await currentKey(page);await launch(page,occ);
  const a=Number(await input(page,'rA').inputValue()),b=Number(await input(page,'rB').inputValue());
  await skip(page,'Копилка А').click();await page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true}).click();
  await skip(page,'Копилка Б').click();expect((await read(page)).life).toBe(b);
  await page.getByRole('button',{name:'Оставить на жизнь · Копилка А',exact:true}).click();expect((await read(page)).life).toBe(a+b);
  await expect(input(page,'rA')).toHaveValue('0');await expect(input(page,'rB')).toHaveValue('0');
});

test('по плану: перенос только освобождённой суммы, исходные деньги на жизнь не трогаем',async({page})=>{
  await open(page,fixture({rules:[{id:'rA',name:'А',acc:'a',day,amt:200},{id:'rB',name:'Б',acc:'b',day,amt:300}]}));
  const occ=await currentKey(page);await launch(page,occ);expect(await read(page)).toMatchObject({sum:500,life:500});
  await skip(page,'Копилка А').click();expect((await read(page)).life).toBe(700);
  await page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true}).click();
  await expect(input(page,'rB')).toHaveValue('500');expect(await read(page)).toMatchObject({sum:500,life:500,short:0});
  await commit(page);const s=await raw(page);expect(transfers(s)).toEqual([expect.objectContaining({rule:'rB',amt:500})]);expect(s.carry).toEqual([]);
});

for(const width of [320,390])for(const theme of ['light','dark'])test('заметная кнопка в другие копилки '+width+' '+theme,async({page},testInfo)=>{
  await page.emulateMedia({colorScheme:theme});await open(page,fixture(),width);
  const occ=await currentKey(page);await launch(page,occ);
  const choice=page.getByRole('button',{name:'В другие копилки · Копилка А',exact:true});await expect(choice).toHaveCount(0);
  await skip(page,'Копилка А').click();await expect(choice).toBeVisible();
  const g=await choice.evaluate(b=>{
    const st=getComputedStyle(b),box=b.getBoundingClientRect(),row=b.closest('.po-row').getBoundingClientRect();
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});canvas.width=canvas.height=1;
    const rgb=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)};
    const lum=c=>rgb(c).reduce((a,v,i)=>{v/=255;return a+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)},0);
    const l=lum(st.color),bg=lum(st.backgroundColor);
    return {h:box.height,w:box.width,rowW:row.width,border:st.borderTopStyle,background:st.backgroundColor,weight:st.fontWeight,font:parseFloat(st.fontSize),contrast:(Math.max(l,bg)+.05)/(Math.min(l,bg)+.05)};
  });
  expect(g.h).toBeGreaterThanOrEqual(44);expect(g.w).toBeGreaterThan(g.rowW*.7);expect(g.border).toBe('solid');expect(g.background).not.toBe('rgba(0, 0, 0, 0)');expect(g.weight).toBe('600');expect(g.font).toBeGreaterThanOrEqual(13);expect(g.contrast).toBeGreaterThanOrEqual(4.5);
  expect(await page.locator('#ov .sheet').evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBeTruthy();
  await choice.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('choice.png')});
  await choice.click();await expect(page.getByRole('button',{name:'Оставить на жизнь · Копилка А',exact:true})).toBeVisible();expect(await read(page)).toMatchObject({life:0,short:0});
  await restore(page,'Копилка А').click();await expect(choice).toHaveCount(0);
});
