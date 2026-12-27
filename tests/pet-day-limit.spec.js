const {test, expect} = require('@playwright/test');
const DAY='2026-12-27', base=8000;
const cap=(v,until='2027-02-09')=>({v,from:'2026-12-25',until,ordinary:base});
const purchase=(id,amt,date=DAY)=>({id,type:'e',cat:'other',amt,date,acc:'main',note:id});
const cashback={id:'cashback',type:'i',cat:'cashback',amt:300,date:DAY,acc:'main'};
async function boot(page,entries,temp,extra={},time='15:20:00'){
  await page.clock.setFixedTime(new Date(DAY+'T'+time)); await page.route(u=>! /^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  const state={v:1,onb:1,setup:1,simple:true,unameAsked:1,planAsked:1,cur:'RUB',dayLimit:base,planFrom:'2026-12-01',
    accounts:[{id:'main',type:'main',name:'Карта',start:33937}],entries,incomes:[],recur:[],rules:[],pet:{kind:'fluff',name:'Вупсень'},...extra};
  if(temp)state.dayLimitTemp=temp;
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},state);
  await page.goto('/index.html'); await expect(page.locator('h1')).toHaveText('Кошелёк');
  return page.locator('.monster');
}
test('Дневник и Вупсень: 2659 расходов, 300 кэшбэка, лимит 1475 вместо обычных 8000',async({page})=>{
  const card=await boot(page,[purchase('Аптека',2068),purchase('Дом',591),cashback],cap(1475));
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText('0 ₽');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 2 659 ₽ из 1 475 ₽. На 1 184 ₽ выше дневного плана.');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','worried');
  await page.getByText('История',{exact:true}).last().click();
  await expect(page.getByText('2 659 ₽ из 1 475 ₽',{exact:true}).first()).toBeVisible();
  await page.reload(); await page.getByText('Кошелёк',{exact:true}).last().click();
  await expect(card.locator('.bub').first()).toContainText('На 1 184 ₽ выше');
});
test('Нулевой действующий лимит — ограничение, а не повод подставить среднее',async({page})=>{
  const card=await boot(page,[purchase('Расход',250)],cap(0));
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 250 ₽ из 0 ₽. На 250 ₽ выше дневного плана.');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','worried');
});
test('При ровно выбранном временном лимите не хвалим за «всего»',async({page})=>{
  const card=await boot(page,[purchase('Расход',1475)],cap(1475));
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 1 475 ₽ из 1 475 ₽.');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','calm');
});
test('При малой трате или после завершения временного лимита похвала уместна',async({page})=>{
  const card=await boot(page,[purchase('Расход',200)],cap(1475));
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','joy');
  await page.evaluate(state=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.entries[0].amt=2659;s.dayLimitTemp=state;localStorage.setItem('podkopka-v1',JSON.stringify(s))},cap(1475,'2026-12-26'));
  await page.reload();
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','joy');
  await expect(card.locator('.bub').first()).toContainText('2 659 ₽');
});
test('На нулевом плане ночью питомец спит, а если днём трат нет — не показывает перерасход',async({page})=>{
  const card=await boot(page,[purchase('Расход',200)],cap(0),{},'03:00:00');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','hungry');
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.entries[0].date='2026-12-26';localStorage.setItem('podkopka-v1',JSON.stringify(s))});
  await page.clock.setFixedTime(new Date(DAY+'T15:20:00'));await page.reload();
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','joy');
  await expect(card.locator('.bub').first()).not.toContainText('выше дневного плана');
});

test('В день зарплаты не прячем кнопку прихода из-за перерасхода',async({page})=>{
  const card=await boot(page,[purchase('Расход',2659)],cap(1475),{
    incomes:[{id:'pay',name:'Зарплата',amt:10000,day:27,scheduled:DAY,sourceYM:'2026-12',acc:'main'}]
  });
  await expect(card).toContainText('Ждём пополнения');
  await expect(card.getByRole('button',{name:'Пришло',exact:true})).toBeVisible();
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','think');
});
test('Связанный возврат, в отличие от кэшбэка, уменьшает учитываемую трату',async({page})=>{
  const card=await boot(page,[purchase('чек',2000),{id:'r',type:'i',cat:'refund',amt:1000,for:'чек',date:DAY,acc:'main'}],cap(1475));
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 1 000 ₽ из 1 475 ₽.');
});
