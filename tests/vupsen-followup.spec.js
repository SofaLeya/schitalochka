const {test, expect} = require('@playwright/test');
test.describe.configure({ mode: 'serial' });
const Vupsen = require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../assets/vupsen.js'),'utf8')+';Vupsen');

function fixture(){
  const jar=(id,name,balance)=>({id,name,cur:'RUB',balance,balText:balance+' ₽',goal:2000,goalText:'2000 ₽',goalLeft:2000-balance,goalLeftText:(2000-balance)+' ₽'});
  const data=[jar('ai','ИИ',325),jar('fee','Комиссии',700),jar('a','Отпуск',250),jar('b','Отпуск море',125)];
  let reads=0;
  Vupsen.attach({read:()=>({ok:true,limit:500,ordinary:500,spent:80,left:420,balance:1500}),piggies:()=>{reads++;return data}});
  const turn=question=>({question,answer:Vupsen.ask(question)});
  return {data,reads:()=>reads,turn};
}

test('ответ одним названием сохраняет исходный вопрос и читает свежую сумму',()=>{
  const {data,reads,turn}=fixture();
  for(const [question,intent] of [
    ['Сколько у меня в копилке?','balance'],
    ['Сколько не хватает до цели копилки?','goal-left'],
    ['Когда следующее пополнение копилки?','next-topup'],
    ['Сколько нужно отложить в копилку?','set-aside']
  ]){
    const previous=turn(question);
    expect(previous.answer.needClarify).toBe(true);
    const before=reads();
    data[0].balance++; data[0].balText=data[0].balance+' ₽';
    const result=Vupsen.ask('Ии',previous);
    expect(result.intent).toBe(intent);
    expect(result.piggy.id).toBe('ai');
    expect(result.amounts.balance).toBe(data[0].balance);
    expect(reads()-before).toBe(1);
    expect(Vupsen.ask('Ии',{question:'Ии',answer:result}).amounts).toBeNull();
  }
  expect(Vupsen.ask('Ии').amounts).toBeNull();
});

test('уточнение не подменяет новую тему, не берёт подстроку и не выбирает исчезнувшую копилку',()=>{
  const {turn,reads,data}=fixture();
  const previous=turn('Сколько у меня в копилке?');
  const before=reads();
  expect(Vupsen.ask('Сколько могу потратить сегодня?',previous).skill).toBe('day-limit');
  for(const q of ['как дела','сколько трачу за месяц']){
    const unrelated=Vupsen.ask(q,previous);
    expect(unrelated.amounts).toBeNull();
    expect(unrelated.followup).toBeUndefined();
  }
  expect(reads()).toBe(before);
  for (const q of ['И','Комисс','Комиссии и ИИ','не знаю']){
    const response=Vupsen.ask(q,previous);
    expect(response.needClarify).toBe(true);
    expect(response.amounts).toBeNull();
  }
  expect(Vupsen.ask('Комиссии',previous).piggy.id).toBe('fee');
  data[0].name='Новое имя';
  data.push({...data[0],name:'ИИ',id:'replacement'});
  expect(Vupsen.ask('Ии',previous).amounts).toBeNull();
  const ambiguous=turn('Сколько у меня в копилке Отпуск?');
  expect(ambiguous.answer.needClarify).toBe(true);
  expect(Vupsen.ask('Отпуск море',ambiguous).piggy.id).toBe('b');
  expect(Vupsen.ask('ИИ',ambiguous).amounts).toBeNull();
});

test('живой чат: подсказка → уточнение → Ии даёт баланс, очистка забывает вопрос', async({page})=>{
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,nopet:false,g2L:1,pet:{name:'Вупсень'},
    cur:'RUB',dayLimit:500,accounts:[{id:'m',name:'Карта',type:'main',start:1200},{id:'ai',name:'ИИ',type:'save',start:325},{id:'x',name:'Комиссии',type:'save',start:700}],incomes:[],recur:[],rules:[],entries:[],carry:[],skips:[],ruleZero:{}};
  await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
  await page.goto('/index.html');
  await page.getByRole('button',{name:'Открыть чат'}).click();
  const bot=page.locator('#vupsen-chat .vc-msg.bot').last(), hint=page.getByRole('button',{name:'Сколько у меня в копилке?'});
  const send=async q=>{await page.getByPlaceholder('Задай вопрос…').fill(q);await page.getByRole('button',{name:'Отправить'}).click()};
  await hint.click();
  await expect(bot).toContainText('Уточни копилку',{timeout:8500});
  await send('Ии');
  await expect(bot).toContainText('Копилка «ИИ»',{timeout:8500});
  await expect(bot).toContainText('325');
  await send('Сколько у меня в копилке?');
  await expect(bot).toContainText('Уточни копилку',{timeout:8500});
  await page.getByRole('button',{name:'Ещё',exact:true}).click();
  await page.getByRole('button',{name:'Очистить переписку'}).click();
  await send('Ии');
  await expect(bot).toContainText('Не понял вопрос',{timeout:8500});
});

function dialogHost(){
  const spends={ok:true,today:'2026-12-25',limit:2000,hasReal:true,hasDemo:false,
    todayDay:{date:'2026-12-25',future:false,empty:false,hasDemo:false,hasReal:true,life:200,all:200,lifeSpent:200},
    yestDay:{date:'2026-12-24',future:false,empty:false,hasDemo:false,hasReal:true,life:450,all:450,lifeSpent:450},
    month:{ym:'2026-12',life:950,all:950,avg:38,days:25,realLife:950,demoLife:0,hasReal:true,hasDemo:false,empty:false,future:false},
    prevMonth:{ym:'2026-11',life:800,all:800,avg:26,days:30,realLife:800,demoLife:0,hasReal:true,hasDemo:false,empty:false,future:false}};
  const jars=[
    {id:'sav',name:'Накопления',cur:'RUB',balance:3500,balText:'3500 ₽',goal:10000,goalText:'10000 ₽',goalLeft:6500,goalLeftText:'6500 ₽'},
    {id:'vac',name:'Отпуск',cur:'RUB',balance:12000,balText:'12000 ₽',goal:12000,goalText:'12000 ₽',goalLeft:0,goalLeftText:'0 ₽',goalReached:true}
  ];
  const ahead={ok:true,hasIncome:true,next:'2026-12-30',expected:2400,received:0,freeSum:1000,potSum:200,topSum:0,
    free:[{name:'Аренда',amt:1000}],pots:[{name:'Связь',amt:200}],tops:[],monthFree:[{name:'Аренда',amt:1000}],monthPot:[{name:'Связь',amt:200}],monthFreeSum:1000,monthPotSum:200};
  const calls={spend:0,ahead:0,outlook:0,piggies:0};
  const snap={ok:true,limit:2000,ordinary:2000,spent:200,left:1800,balance:8000,today:'2026-12-25',cur:'RUB',eurRate:100};
  Vupsen.attach({
    read:()=>snap,
    spend:()=>{calls.spend++;return spends},
    ahead:()=>{calls.ahead++;return ahead},
    piggies:()=>{calls.piggies++;return jars},
    outlook:()=>{calls.outlook++;return {ok:true,until:'2026-12-30',gap:false,safe:4000}},
    convert:(amount,cur)=>cur==='EUR'?(snap.eurRate>0?{ok:true,amount:amount*snap.eurRate}:{ok:false}):{ok:false},
    money:n=>n+' ₽',
    dateLabel:d=>d
  });
  const turn=question=>({question,answer:Vupsen.ask(question)});
  return {spends,jars,ahead,calls,snap,turn};
}

test('короткий диалог продолжает успешный ответ и считает заново',()=>{
  const {spends,jars,ahead,calls,snap,turn}=dialogHost();
  const month=turn('Сколько я потратила за этот месяц?');
  expect(month.answer.intent).toBe('spent-month');
  spends.prevMonth.life=640; spends.prevMonth.all=640;
  const prev=Vupsen.ask('А за прошлый?',month);
  expect(prev.intent).toBe('spent-prev-month');
  expect(prev.amounts.life).toBe(640);
  expect(prev.text).toContain('640');

  const yest=turn('Сколько потратила вчера?');
  snap.spent=275;
  const today=Vupsen.ask('А сегодня?',yest);
  expect(today.intent).toBe('spent-today');
  expect(today.amounts.spent).toBe(275);
  spends.yestDay.life=410; spends.yestDay.all=410;
  const back=Vupsen.ask('А вчера?',{question:'А сегодня?',answer:today});
  expect(back.intent).toBe('spent-yesterday');
  expect(back.amounts.life).toBe(410);

  const pay=turn('Когда следующая выплата?');
  expect(pay.answer.intent).toBe('next-payout');
  ahead.freeSum=700; ahead.free=[{name:'Аренда',amt:700}];
  const bills=Vupsen.ask('А какие платежи до неё?',pay);
  expect(bills.intent).toBe('bills-until');
  expect(bills.amounts.free).toBe(700);

  const bal=turn('Сколько у меня в копилке Накопления?');
  expect(bal.answer.piggy.id).toBe('sav');
  jars[0].goalLeft=6100; jars[0].goalLeftText='6100 ₽'; jars[0].balance=3900; jars[0].balText='3900 ₽';
  const goal=Vupsen.ask('А сколько до цели?',bal);
  expect(goal.intent).toBe('goal-left');
  expect(goal.piggy.id).toBe('sav');
  expect(goal.amounts.goalLeft).toBe(6100);

  const buy=turn('Могу купить вещь за 5000?');
  expect(buy.answer.skill).toBe('purchase');
  const cheaper=Vupsen.ask('А за 3000?',buy);
  expect(cheaper.skill).toBe('purchase');
  expect(cheaper.amounts.purchase).toBe(3000);
  expect(calls.outlook).toBeGreaterThan(1);
});

test('валюта покупки, другой показатель трат и период у копилки не теряются',()=>{
  const {turn,snap,calls}=dialogHost();
  const buy=turn('Могу купить вещь за 5000?');
  const euro=Vupsen.ask('А за 30 €?',buy);
  expect(euro.skill).toBe('purchase');
  expect(euro.amounts.purchase).toBe(3000);
  expect(euro.amounts.purchase).not.toBe(30);
  const fiveK=Vupsen.ask('А за 5к?',buy);
  expect(fiveK.amounts.purchase).toBe(5000);
  const frac=Vupsen.ask('А за 500,50 ₽?',buy);
  expect(frac.amounts.purchase).toBe(500.5);
  snap.eurRate=0;
  const noRate=Vupsen.ask('А за 30 €?',buy);
  expect(noRate.needClarify).toBeTruthy();
  expect(noRate.amounts).toBeNull();
  const unk=Vupsen.ask('А за 30 NOK?',buy);
  expect(unk.needClarify).toBeTruthy();
  expect(unk.amounts).toBeNull();
  const twoAmt=Vupsen.ask('А за 3000 и 5000?',buy);
  expect(twoAmt.needClarify).toBeTruthy();
  expect(twoAmt.amounts).toBeNull();
  for (const q of ['А зарплата 3000?','А доход 3000?','А перевести 3000?','А вернуть 3000?']) {
    const foreign=Vupsen.ask(q,buy);
    expect(foreign.needClarify,q).toBeTruthy();
    expect(foreign.amounts,q).toBeNull();
    expect(foreign.skill,q).toBeNull();
  }
  snap.eurRate=100;
  expect(Vupsen.ask('А за 30 €?',buy).amounts.purchase).toBe(3000);
  expect(Vupsen.ask('А за 5к?',buy).amounts.purchase).toBe(5000);
  expect(Vupsen.ask('А за 500,50 ₽?',buy).amounts.purchase).toBe(500.5);
  expect(Vupsen.ask('А за 3000?',buy).amounts.purchase).toBe(3000);
  expect(Vupsen.ask('Сколько я потратила вчера?',buy).intent).toBe('spent-yesterday');
  expect(Vupsen.ask('Почему у меня такой лимит?',buy).intent).toBe('why-limit');

  const avg=turn('Сколько в среднем трачу в день в этом месяце?');
  expect(avg.answer.intent).toBe('avg-month');
  const avgPrev=Vupsen.ask('А за прошлый?',avg);
  expect(avgPrev.needClarify).toBeTruthy();
  expect(avgPrev.amounts).toBeNull();
  expect(avgPrev.intent).not.toBe('spent-prev-month');
  expect(Vupsen.ask('Сколько я потратила за прошлый месяц?',avg).intent).toBe('spent-prev-month');

  const over=turn('На сколько я вышла за план сегодня?');
  expect(over.answer.intent).toBe('over-today');
  const overPrev=Vupsen.ask('А за прошлый?',over);
  expect(overPrev.needClarify).toBeTruthy();
  expect(overPrev.amounts).toBeNull();

  const named=turn('Сколько у меня в копилке Накопления?');
  const before=calls.piggies;
  const jan=Vupsen.ask('А сколько до цели Накопления в январе?',named);
  expect(jan.needClarify).toBeTruthy();
  expect(jan.amounts).toBeNull();
  expect(jan.piggy).toBeFalsy();
  expect(calls.piggies).toBeGreaterThan(before);
  expect(Vupsen.ask('А сколько до цели Накопления?',named).piggy.id).toBe('sav');
});

test('смена темы, две копилки, неоднозначность и «а завтра?» не берут старые параметры',()=>{
  const {calls,turn,jars}=dialogHost();
  const month=turn('Сколько я потратила за этот месяц?');
  const topic=Vupsen.ask('Почему у меня такой лимит?',month);
  expect(topic.intent).toBe('why-limit');
  const before=calls.spend;
  const tomorrow=Vupsen.ask('А завтра?',month);
  expect(tomorrow.needClarify).toBeTruthy();
  expect(tomorrow.amounts).toBeNull();
  expect(tomorrow.text).not.toMatch(/950|800|450/);
  expect(calls.spend).toBe(before);

  const vague=turn('Сколько у меня в копилке?');
  expect(vague.answer.needClarify).toBeTruthy();
  expect(Vupsen.ask('А за прошлый?',vague).amounts).toBeNull();

  const named=turn('Сколько у меня в копилке Накопления?');
  const two=Vupsen.ask('А сколько до цели Накопления и Отпуск?',named);
  expect(two.needClarify).toBeTruthy();
  expect(two.amounts).toBeNull();
  expect(two.piggy).toBeFalsy();
  expect(jars).toHaveLength(2);

  const pay=turn('Когда следующая выплата?');
  const friday=Vupsen.ask('А какие платежи до пятницы?',pay);
  expect(friday.needClarify).toBeTruthy();
  expect(friday.amounts).toBeNull();
});

test('живой чат: короткий follow-up, очистка забывает контекст', async({page})=>{
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,nopet:false,g2L:1,pet:{name:'Вупсень'},
    cur:'RUB',dayLimit:2000,planFrom:'2026-12-01',
    accounts:[{id:'m',name:'Карта',type:'main',start:20000}],
    incomes:[],recur:[],rules:[],
    entries:[
      {id:'nov',type:'e',amt:800,date:'2026-11-30',cat:'food',acc:'m'},
      {id:'dec',type:'e',amt:300,date:'2026-12-01',cat:'food',acc:'m'}
    ],carry:[],skips:[],ruleZero:{}};
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00'));
  await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
  await page.goto('/index.html');
  await page.getByRole('button',{name:'Открыть чат'}).click();
  const bot=page.locator('#vupsen-chat .vc-msg.bot').last();
  const send=async q=>{await page.getByPlaceholder('Задай вопрос…').fill(q);await page.getByRole('button',{name:'Отправить'}).click()};
  await send('Сколько я потратила за этот месяц?');
  await expect(bot).toContainText('В этом месяце',{timeout:8500});
  await send('А за прошлый?');
  await expect(bot).toContainText('В прошлом месяце',{timeout:8500});
  await expect(bot).toContainText('800');
  await page.getByRole('button',{name:'Ещё',exact:true}).click();
  await page.getByRole('button',{name:'Очистить переписку'}).click();
  await send('А за прошлый?');
  await expect(bot).toContainText('Не понял вопрос',{timeout:8500});
});

test('живой профиль: 30 € при курсе 100 дают 3000 ₽, без курса сумму не выдумывает', async({page})=>{
  const KEY='podkopka-v1';
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,nopet:true,g2L:1,
    cur:'RUB',dayLimit:2000,planFrom:'2026-12-01',mrate:{EUR:100},
    accounts:[{id:'main',name:'Карта',type:'main',start:20000}],
    incomes:[],recur:[],rules:[],entries:[],carry:[],skips:[],ruleZero:{}};
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00'));
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('marker missing');
    const probe = `window.__VP={fxMiss(){CUR.EUR=['€','Euro',0];RT=null;if(S.mrate)delete S.mrate.EUR}};\n`;
    await route.fulfill({ response, body: html.replace(marker, probe + marker) });
  });
  await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:KEY,state});
  await page.goto('/index.html?vupsen=1');
  await page.waitForFunction(()=>window.Vupsen&&window.VupsenHost&&window.__VP);
  const before=await page.evaluate(k=>localStorage.getItem(k),KEY);
  const buy=await page.evaluate(()=>Vupsen.ask('Могу купить вещь за 5000?'));
  const euro=await page.evaluate(prev=>Vupsen.ask('А за 30 €?',prev),{question:'Могу купить вещь за 5000?',answer:buy});
  expect(euro.amounts.purchase).toBe(3000);
  expect(euro.text).toContain(await page.evaluate(()=>window.VupsenHost.money(3000)));
  expect(euro.text).not.toMatch(/Покупка 30 ₽/);
  await page.evaluate(()=>window.__VP.fxMiss());
  const miss=await page.evaluate(prev=>Vupsen.ask('А за 30 €?',prev),{question:'Могу купить вещь за 5000?',answer:buy});
  expect(miss.needClarify).toBeTruthy();
  expect(miss.amounts).toBeNull();
  expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(before);
});
