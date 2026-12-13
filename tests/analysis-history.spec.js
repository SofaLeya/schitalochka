const {test,expect}=require('@playwright/test');

const buy=(id,amt,extra={})=>({id,amt,type:'e',cat:'conn',date:'2026-12-10',acc:'m',note:id,...extra});
const refund=(id,amt,extra={})=>buy(id,amt,{type:'i',cat:'refund',for:'order',date:'2026-12-12',...extra});
const row=(p,id)=>p.locator('#hlist button[data-id="'+id+'"]');
const summary=p=>p.locator('#hlist p').first();
const history=p=>p.locator('.tabs [data-v=hist]').click();
async function open(p,entries){
  await p.clock.setFixedTime(new Date(2026,11,13,12));
  await p.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await p.addInitScript(entries=>{
    if(localStorage.getItem('podkopka-v1'))return;
    localStorage.setItem('podkopka-v1',JSON.stringify({
      v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cardsOn:true,
      cur:'RUB',dayLimit:2000,planHistRestored:1,planHistRestoreRev:5,entries,rules:[],recur:[],incomes:[],rare:[],
      accounts:[{id:'m',name:'Карта',type:'main',start:10000},
        {id:'pot',name:'Отпуск',type:'save',start:5000},
        {id:'b',name:'Вторая карта',type:'other',live:true,start:3000}]
    }));
  },entries);
  await p.goto('/index.html');
}
async function analysis(p,section='trend'){
  await p.locator('#tabs [data-v=an]').click();
  await p.locator('[data-a=analysisSection][data-v='+section+']').click();
}
async function habits(p){
  await analysis(p);
  await p.locator('details').filter({has:p.locator('[data-a=smallHist]')}).locator('summary').first().click();
}
async function shot(p,name){
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  if(process.env.HISTORY_SHOTS)await p.locator('#toast').waitFor({state:'hidden'});
  if(process.env.HISTORY_SHOTS)await p.screenshot({path:process.env.HISTORY_SHOTS+'/'+name+'-'+p.viewportSize().width+'.png'});
}
for(const [width,height] of [[320,600],[390,740]])test.describe(width+'x'+height,()=>{
  test.use({viewport:{width,height}});
  test('Категория, столбик дня и обычная История',async({page:p})=>{
    await open(p,[buy('card',100,{note:'Интернет'}),buy('save',200,{note:'Телефон',acc:'pot'}),
      buy('bill',500,{rid:'monthly',note:'Обязательный платёж'})]);
    await analysis(p,'categories');
    const cat=p.locator('[data-a=catHist][data-v=conn]');
    await expect(cat.locator('.amt')).toHaveText('300 ₽');
    await cat.click();
    await expect(summary(p)).toContainText('Найдено: 2 · траты 300 ₽');
    await expect(row(p,'bill')).toHaveCount(0);
    await expect(row(p,'save')).toBeVisible();
    await shot(p,'category');
    await analysis(p);
    await p.locator('[data-a=dayHist][data-v="2026-12-10"]').click();
    await expect(summary(p)).toContainText('Найдено: 1 · траты 100 ₽');
    await history(p);
    await expect(p.locator('#hlist button[data-id]')).toHaveCount(3);
  });
  test('Точное название, нечёткий поиск и мелочи с частичной оплатой из копилки',async({page:p})=>{
    await open(p,[buy('one',150,{note:'Кофе'}),buy('two',150,{note:'кофе'}),
      buy('home',500,{note:'Кофе домой'}),buy('bill',50,{rid:'bill'}),
      buy('pot',70,{acc:'pot'}),buy('mixed',500,{note:'Обед',funding:[
        {acc:'m',amt:200,nat:200,cur:'RUB'},{acc:'pot',amt:300,nat:300,cur:'RUB'}]}),
      refund('partial',100,{for:'mixed',note:'Возврат части заказа'})]);
    await habits(p);
    await p.locator('[data-a=noteHist]').click();
    await expect(summary(p)).toContainText('Найдено: 2 · траты 300 ₽');
    await expect(row(p,'home')).toHaveCount(0);
    await shot(p,'coffee');
    await p.locator('#h_q').fill('коф');
    await expect(row(p,'home')).toBeVisible();
    await habits(p);
    await expect(p.locator('[data-a=smallHist]')).toContainText('48% трат на жизнь');
    await p.locator('[data-a=smallHist]').click();
    await expect(summary(p)).toContainText('Найдено: 3 · траты 460 ₽');
    await expect(row(p,'mixed')).toContainText('Всего 500 ₽');
    await expect(p.locator('#hlist')).toContainText('В расчёте на жизнь: 160 ₽');
    await shot(p,'small');
  });
  test('Декабрьский возврат до и после догрузки сентября и reload',async({page:p})=>{
    await open(p,[buy('order',1500,{date:'2026-09-10',note:'Наушники'}),
      buy('oct',100,{date:'2026-10-10'}),buy('nov',100,{date:'2026-11-10',note:'Обед'}),
      refund('recent',400,{note:'Частичный возврат'})]);
    for(let i=0;i<2;i++){
      if(i)await p.reload();
      await history(p);
      await expect(row(p,'order')).toHaveCount(0);
      await expect(row(p,'recent')).toBeVisible();
      await expect(p.locator('#hlist')).toContainText('К покупке «Наушники»');
      await shot(p,'december');
      for(let j=0;j<2;j++)await p.locator('[data-a=hMore]').click();
      await expect(row(p,'order')).toContainText('1 100 ₽');
      await expect(row(p,'recent')).toHaveCount(1);
      expect(await p.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).entries.find(x=>x.id==='recent').for)).toBe('order');
    }
  });
  for(const key of ['acc','per'])test('Возврат за пределами фильтра '+key,async({page:p})=>{
    await open(p,[buy('order',1500,{note:'Наушники'}),refund('outside',400,{acc:'b',note:'Частичный возврат'})]);
    await history(p);
    await p.locator('[data-a=hFilt]').click();
    await p.locator('#ov details[data-k='+key+'] summary').click();
    if(key==='acc')await p.selectOption('#h_acc','m');
    else await p.locator('#h_to').fill('2026-12-11');
    await p.locator('[data-a=hApply]').click();
    await expect(summary(p)).toContainText('Найдено: 1 · траты 1 100 ₽');
    await expect(summary(p)).not.toContainText('возвраты');
    await expect(p.locator('#hlist [data-id=outside]')).toHaveCount(0);
    await expect(p.locator('[data-refund-info=outside]')).toContainText('Справочно · возврат вне фильтра: 400 ₽');
    await shot(p,key);
  });
  test('Возвраты за месяц и весь период без двойного вычета',async({page:p})=>{
    await open(p,[buy('order',1500,{date:'2026-11-01',note:'Наушники'}),
      refund('nov',400,{date:'2026-11-12',note:'Первая часть'}),refund('dec',600,{note:'Вторая часть'})]);
    await history(p);
    await p.locator('[data-a=hFilt]').click();
    await p.locator('#ov details[data-k=acc] summary').click();
    await p.selectOption('#h_acc','m');
    await p.locator('[data-a=hApply]').click();
    await expect(summary(p)).toContainText('За весь период · Найдено: 3 · траты 500 ₽ · возвраты 1 000 ₽');
    await expect(p.locator('#hlist .mhead')).toHaveText([/Декабрь.*возвраты за месяц 600/,/Ноябрь.*возвраты за месяц 400/]);
    await shot(p,'totals');
    await p.locator('[data-a=hf][data-v=i]').click();
    await expect(summary(p)).toContainText('Найдено: 2 · возвраты 1 000 ₽');
    await expect(summary(p)).not.toContainText('поступления');
  });
  test('Доля мелочей до общего возврата',async({page:p})=>{
    await open(p,[buy('a',100),buy('b',100),buy('c',100),refund('general',200,{for:'none'})]);
    await habits(p);
    const small=p.locator('[data-a=smallHist]');
    await expect(small).toContainText('100% трат на жизнь');
    await small.scrollIntoViewIfNeeded();
    await shot(p,'percent');
    await small.click();
    await expect(summary(p)).toContainText('Найдено: 3 · траты 300 ₽');
  });
});
