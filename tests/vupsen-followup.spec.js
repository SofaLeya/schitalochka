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
  const snap={ok:true,limit:2000,ordinary:2000,spent:200,left:1800,balance:8000,today:'2026-12-25',cur:'RUB'};
  Vupsen.attach({
    read:()=>snap,
    spend:()=>{calls.spend++;return spends},
    ahead:()=>{calls.ahead++;return ahead},
    piggies:()=>{calls.piggies++;return jars},
    outlook:()=>{calls.outlook++;return {ok:true,until:'2026-12-30',gap:false,safe:4000}},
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
