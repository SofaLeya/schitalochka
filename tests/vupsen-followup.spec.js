const {test, expect} = require('@playwright/test');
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
  await page.getByRole('button',{name:'Поговорить с Вупсенем'}).click();
  const bot=page.locator('#vupsen-chat .vc-msg.bot').last(), hint=page.getByRole('button',{name:'Сколько у меня в копилке?'});
  const send=async q=>{await page.getByPlaceholder('Спроси Вупсеня…').fill(q);await page.getByRole('button',{name:'Отправить'}).click()};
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
