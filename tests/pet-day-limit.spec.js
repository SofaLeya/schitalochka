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

const refund=(id,amt,forId,date=DAY)=>({id,type:'i',cat:'refund',amt,for:forId,date,acc:'main'});
const oldHigh=purchase('История',243000,'2026-12-03');
const oldLow=purchase('История',12000,'2026-12-03');
const fullyReturned=[
  purchase('a',120),purchase('b',900),purchase('c',200),
  refund('ra',120,'a'),refund('rb',900,'b'),refund('rc',200,'c')
];
const funds={accounts:[{id:'main',type:'main',name:'Карта',start:500000}]};

test('14:42 — три полностью возвращённые покупки: ноль сегодня, месячный перерасход явно отдельно',async({page})=>{
  const card=await boot(page,[oldHigh,...fullyReturned],null,funds,'14:42:00');
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText('8 000 ₽');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня после возвратов 0 ₽. В среднем за месяц на 1 000 ₽ в день выше плана.');
  await expect(card.locator('[data-a=noSpend]')).toHaveCount(0);
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','think');
});

test('полный возврат с обычным месячным запасом и временным лимитом: нет ложного превышения',async({page})=>{
  const card=await boot(page,[oldLow,...fullyReturned],cap(1400),funds,'14:42:00');
  await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText('1 400 ₽');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня после возвратов 0 ₽.');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','happy');
});

test('днём только доход: нулевые траты, без притворных возвратов',async({page})=>{
  const card=await boot(page,[oldHigh,cashback],null,funds,'14:42:00');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня трат пока 0 ₽. В среднем за месяц на 1 000 ₽ в день выше плана.');
});

test('возврат частичный: превышение действующего временного лимита не скрывается',async({page})=>{
  const card=await boot(page,[oldHigh,purchase('a',1500),refund('ra',300,'a')],cap(500),funds,'14:42:00');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 1 200 ₽ из 500 ₽. На 700 ₽ выше дневного плана. В среднем за месяц тоже выше плана.');
});

test('месячные реплики при положительной трате и дневном запасе содержат период',async({page})=>{
  const card=await boot(page,[oldHigh,purchase('a',6000)],null,funds,'14:42:00');
  await expect(card.locator('.bub').first()).toContainText('В среднем за месяц');
  await expect(card.locator('.bub').first()).not.toContainText('выше дневного плана');
});

test('без трат после возврата в 15:20 — честная формулировка; после 21 звезда по прежнему правилу',async({page})=>{
  const card=await boot(page,[oldHigh,...fullyReturned],null,funds,'15:20:00');
  await expect(card.locator('.bub').first()).toContainText('Сегодня после возвратов 0 ₽.');
  await expect(card.locator('[data-a=noSpend]')).toHaveCount(0);
  await page.clock.setFixedTime(new Date(DAY+'T21:15:00'));await page.reload();
  await expect(card.locator('.bub').first()).toContainText('Сегодня после возвратов 0 ₽.');
  const star=card.locator('[data-a=noSpend]');await expect(star).toBeVisible();await star.click();
  await expect(star).toHaveCount(0);
  expect(await page.evaluate(d=>JSON.parse(localStorage.getItem('podkopka-v1')).noSpend.includes(d),DAY)).toBe(true);
});

test('в больничный не упрекаем за месячный перерасход при нуле после возвратов',async({page})=>{
  const card=await boot(page,[oldHigh,...fullyReturned],null,{...funds,periods:[{id:'s',kind:'sick',from:DAY,to:DAY,status:'done'}]},'14:42:00');
  await expect(card.locator('.bub').first()).toContainText('Сегодня после возвратов 0 ₽.');
  await expect(card.locator('.bub').first()).not.toContainText('выше плана');
  await expect(card.locator('.bub').first()).toContainText('выздоравливай');
});

test('обычный дневной перерасход остаётся дневным даже при возвращённой части покупки',async({page})=>{
  const card=await boot(page,[oldLow,purchase('a',9500),refund('ra',500,'a')],null,funds,'14:42:00');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня 9 000 ₽ из 8 000 ₽. На 1 000 ₽ выше дневного плана.');
});
test('трату вне дневного плана не выдаём за полное отсутствие покупок',async({page})=>{
  const card=await boot(page,[oldLow,purchase('b',900)],null,{...funds,rare:[{name:'b',cat:'other',amt:900,mon:1}]},'14:42:00');
  await expect(card.locator('.bub').first()).toHaveText('Сегодня по дневному плану трат 0 ₽.');
});
test('отпуск: честный ноль после возвратов, вместо месячного упрёка отдых',async({page})=>{
  const card=await boot(page,[oldHigh,...fullyReturned],null,{...funds,periods:[{id:'p',kind:'vac',from:DAY,to:DAY,status:'done'}]},'14:42:00');
  await expect(card.locator('.bub').first()).toContainText('Сегодня после возвратов 0 ₽.');
  await expect(card.locator('.bub').first()).not.toContainText('выше плана');
  await expect(card.locator('.bub').first()).toContainText('отдыхай');
});

for(const kinds of [['one_eye','fluff','cat','skel','puff'],['slime','rat','mouse','frog','duck'],['skelf','straw','cher','rozhastik','octopus'],['tonguey','puhlik','rozhok','ushastik','listik']]){
  test('small overspend: neutral for '+kinds.join(', '),async({page})=>{
  const card=await boot(page,[purchase('Расход',1734)],cap(1625),{pet:{kind:'one_eye',name:'Синтетика'}},'13:45:00');
  for(const kind of kinds){
    await page.evaluate(kind=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.pet.kind=kind;localStorage.setItem('podkopka-v1',JSON.stringify(s))},kind);
    await page.reload();
    await expect(card.locator('.mbox')).toHaveAttribute('data-m','neutral');
    const image=card.locator('.mbox image.gl-sprite');
    await expect(image).toHaveAttribute('href','assets/glossy/frames/'+kind+'/neutral.png');
    await expect(image).toHaveAttribute('data-gl-frame','neutral');
    expect(await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return img.naturalWidth>0},'assets/glossy/frames/'+kind+'/neutral.png')).toBe(true);
    await expect(card.locator('.bub').first()).toHaveText('Сегодня 1 734 ₽ из 1 625 ₽. На 109 ₽ выше дневного плана.');
    await expect(page.getByRole('button',{name:/На сегодня/}).locator('b')).toHaveText('0 ₽');
  }
});
}
test('ordinary limit: exact 10% is neutral, more is think, large is worried',async({page})=>{
  const card=await boot(page,[purchase('Расход',8800)],null,funds,'14:42:00');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','neutral');
  await expect(card.locator('.bub').first()).toContainText('На 800 ₽ выше дневного плана.');
  for(const [amt,mood] of [[8801,'think'],[12001,'worried']]){
    await page.evaluate(amt=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.entries[0].amt=amt;localStorage.setItem('podkopka-v1',JSON.stringify(s))},amt);
    await page.reload();
    await expect(card.locator('.mbox')).toHaveAttribute('data-m',mood);
    await expect(card.locator('.bub').first()).toContainText('выше дневного плана.');
  }
});
test('minor daily overspend remains neutral even with an independent monthly warning',async({page})=>{
  const card=await boot(page,[oldHigh,purchase('Расход',1734)],cap(1625),funds,'14:42:00');
  await expect(card.locator('.mbox')).toHaveAttribute('data-m','neutral');
  await expect(card.locator('.bub').first()).toContainText('На 109 ₽ выше дневного плана.');
  await expect(card.locator('.bub').first()).toContainText('В среднем за месяц тоже выше плана.');
});

test('neutral flat pose and neutral glossy pose are restored after petting',async({page})=>{
  const card=await boot(page,[purchase('Расход',1734)],cap(1625),{pet:{kind:'fluff',visualStyle:'flat'}},'14:42:00');
  for(const style of ['flat','glossy']){
    const frame=style==='flat'?'data-flat-frame':'data-gl-frame';
    const art=card.locator('.mbox ['+frame+']');
    await expect(art).toHaveAttribute(frame,'neutral');
    await card.locator('.mbox').click();
    await expect(art).toHaveAttribute(frame,'neutral',{timeout:6000});
    if(style==='flat'){
      await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('podkopka-v1'));s.pet.visualStyle='glossy';localStorage.setItem('podkopka-v1',JSON.stringify(s))});
      await page.reload();
    }
  }
});
