const { test, expect } = require('@playwright/test');
const KEY='podkopka-v1', TODAY='2026-12-25', YM='2026-12', day=25;
test.use({timezoneId:'Europe/Moscow'});
const fixture=(extra={})=>({
  v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',dayLimit:500,planFrom:YM+'-01',
  accounts:[{id:'a1',type:'main',name:'Карта',start:5000},{id:'a2',type:'other',live:true,name:'Вторая карта',start:1000},{id:'k1',type:'save',name:'Копилка',start:100}],
  incomes:[{id:'i1',name:'Аванс',amt:1000,day,scheduled:TODAY,sourceYM:YM,acc:'a1'}],
  rules:[{id:'r1',name:'Копилка',amt:300,day,acc:'k1'}],entries:[],recur:[],carry:[],skips:[],ruleZero:{},pet:{kind:'fluff',name:'Вупсень'},...extra
});
async function open(page,state,width=390,date=TODAY){
  await page.setViewportSize({width,height:740});await page.clock.setFixedTime(new Date(date+'T12:00:00+03:00'));
  await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  await page.goto('/index.html');
  await expect(page.locator('.monster-panel')).toBeVisible();
}
const button=page=>page.locator('.monster-panel [data-a=walletMarkPay]');
const dlg=page=>page.locator('.dlg.po-inc-dlg');
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')));
test('Пришло в кошельке: фактическая сумма, дата, счёт, отмена и повторный вход',async({page})=>{
  await open(page,fixture(),320);
  const before=await stored(page);
  await expect(page.locator('.monster-panel')).toContainText('Ждём пополнения');
  await expect(button(page)).toHaveText('Пришло');
  await button(page).click();await expect(dlg(page)).toBeVisible();
  await expect(dlg(page).locator('.pi_amt')).toHaveValue('1000');
  await dlg(page).locator('.no').click();expect((await stored(page)).entries).toEqual([]);
  await button(page).click();await dlg(page).locator('.pi_amt').fill('900');
  await dlg(page).locator('.pi_date').fill('2026-12-24');
  await dlg(page).locator('.pi_acc').selectOption('a2');
  await dlg(page).locator('.yes').click();
  await expect(dlg(page)).toHaveCount(0);
  await expect(button(page)).toHaveCount(0);
  await expect(page.locator('.monster-panel')).not.toContainText('Ждём пополнения');
  const st=await stored(page);
  expect(st.entries).toEqual([expect.objectContaining({type:'i',iid:'i1',payYm:YM,amt:900,date:'2026-12-24',acc:'a2'})]);
  expect(st.rules).toEqual(before.rules);
  expect(st.carry).toEqual([]);
  await page.reload();await expect(button(page)).toHaveCount(0);
  expect((await stored(page)).entries).toEqual(st.entries);
  await page.locator('[data-a=tab][data-v=plan]').click();
  await page.getByRole('button',{name:'Доходы',exact:true}).click();
  await expect(page.getByText('Аванс',{exact:true}).first()).toBeVisible();
});
for(const width of [320,390])test('две выплаты: одна пришла, другая остаётся доступной '+width+'px',async({page})=>{
  const st=fixture({incomes:[...fixture().incomes,{id:'i2',name:'Вторая выплата',amt:2000,day,scheduled:TODAY,sourceYM:YM,acc:'a2'}]});
  await open(page,st,width);
  await page.setViewportSize({width,height:width===320?600:740});
  await button(page).click();
  await expect(dlg(page).locator('.yes')).toBeInViewport();
  await expect(dlg(page).locator('.no')).toBeInViewport();
  const fields=dlg(page).locator('.receipt-fields');
  expect(await fields.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await fields.evaluate(el=>el.scrollTop=el.scrollHeight);
  await expect(dlg(page).locator('.pi_amt').last()).toBeInViewport();
  await expect(dlg(page).locator('.yes')).toBeInViewport();
  const first=dlg(page).locator('.po-inc-fields').filter({hasText:'Аванс'});
  await first.locator('.pi_got').check();
  await first.locator('.pi_amt').fill('750');
  await dlg(page).locator('.yes').click();
  await expect(page.locator('.monster-panel')).toContainText('Ждём остальные');
  await expect(button(page)).toBeVisible();
  expect((await stored(page)).entries).toEqual([expect.objectContaining({iid:'i1',amt:750,acc:'a1'})]);
  await button(page).click();
  await expect(dlg(page).locator('.po-inc-fields')).toHaveCount(1);
  await expect(dlg(page)).toContainText('Вторая выплата');
  await dlg(page).locator('.yes').click();
  await expect(button(page)).toHaveCount(0);
  expect((await stored(page)).entries).toEqual([expect.objectContaining({iid:'i1',amt:750}),expect.objectContaining({iid:'i2',amt:2000,acc:'a2'})]);
});
test('поступление из истории привязывается без зачисления, чужой счёт не предлагается',async({page})=>{
  const entries=[{id:'good',type:'i',amt:990,date:TODAY,acc:'a1',cat:'salary',note:'История аванса'},{id:'other',type:'i',amt:1000,date:TODAY,acc:'a2',cat:'salary',note:'Другой доход'}];
  await open(page,fixture({entries}));
  const balance=await page.locator('.balrow .big').textContent();
  await button(page).click();
  await expect(dlg(page).locator('.pi_link')).toBeChecked();
  await dlg(page).locator('.pi_held').check();await expect(dlg(page).locator('.pi_link')).not.toBeChecked();
  await dlg(page).locator('.pi_link').check();await expect(dlg(page).locator('.pi_held')).not.toBeChecked();
  await expect(dlg(page)).toContainText('История аванса');
  await expect(dlg(page)).not.toContainText('Другой доход');
  await dlg(page).locator('.yes').click();
  await expect(button(page)).toHaveCount(0);
  const st=await stored(page);
  expect(st.entries).toEqual([expect.objectContaining({...entries[0],iid:'i1',payYm:YM}),expect.objectContaining(entries[1])]);
  await expect(page.locator('.balrow .big')).toHaveText(balance);
});
test('уже учтена в балансе: только отметка прихода, прошлые переводы не трогаем',async({page})=>{
  const tr={id:'old',type:'t',amt:300,date:TODAY,from:'a1',to:'k1',rule:'r1',payYm:YM};
  await open(page,fixture({entries:[tr]}));
  const balance=await page.locator('.balrow .big').textContent();
  await button(page).click();await dlg(page).locator('.pi_held').check();await dlg(page).locator('.yes').click();
  await expect(button(page)).toHaveCount(0);
  const st=await stored(page);expect(st.entries).toEqual([expect.objectContaining(tr),expect.objectContaining({type:'i',iid:'i1',amt:1000,nobal:true,inBal:true})]);
  await expect(page.locator('.balrow .big')).toHaveText(balance);
});
test('ранний приход и обычный день: нет предложения повторно зачислить',async({page})=>{
  await open(page,fixture({entries:[{id:'early',type:'i',iid:'i1',payYm:YM,amt:900,date:'2026-12-24',acc:'a1',cat:'salary'}]}));
  await expect(button(page)).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+03:00'));await page.reload();
  await expect(page.locator('.monster-panel')).toBeVisible();await expect(button(page)).toHaveCount(0);
  expect((await stored(page)).entries).toHaveLength(1);
});
test('сдвинутая выплата будущего месяца сохраняет номинальный период',async({page})=>{
  await open(page,fixture({incomes:[{id:'i1',name:'Январская зарплата',amt:1000,day:10,scheduled:TODAY,sourceYM:'2027-01',acc:'a1'}]}));
  await button(page).click();await dlg(page).locator('.yes').click();
  await expect(button(page)).toHaveCount(0);
  expect((await stored(page)).entries).toEqual([expect.objectContaining({iid:'i1',payYm:'2027-01',date:TODAY,amt:1000})]);
});

for(const simple of [false,true])test('валютная выплата без ошибочной записи, режим '+(simple?'учёт трат':'планирование'),async({page})=>{
  const st=fixture({simple,incomes:[{...fixture().incomes[0],cur:'EUR'}]});
  await open(page,st);
  if(simple){
    await expect(button(page)).toHaveCount(0);
    await expect(page.locator('.monster-panel')).toContainText('Запиши приход через «+»');
    await expect(page.locator('.tabs .plus')).toBeVisible();
  }else{
    await expect(button(page)).toHaveText('В Доходы');
    await button(page).click();
    await expect(page.locator('.income-hero')).toBeVisible();
  }
  expect((await stored(page)).entries).toEqual([]);
});
