const {test,expect}=require('@playwright/test');
const MARKER='})();\n/* Новая версия на сайте:';
test.use({timezoneId:'Europe/Moscow'});

async function probe(page, scenario){
  await page.clock.setFixedTime(new Date('2027-01-04T10:00:00+03:00'));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html$/,async route=>{
    const response=await route.fetch(),html=await response.text();
    const hook=`window.__periodProbe=function(o){
      T=o.before;PI_C=null;
      S.demo=false;S.simple=true;S.dayLimit=100;S.dayLimitTemp=null;S.irreg=false;
      S.planFrom='2026-12-01';S.accounts=[{id:'m',type:'main',start:10000}];
      S.incomes=[];S.rules=[];S.recur=[];S.rare=[];S.entries=o.entries;
      S.g2Stars=100;S.g2L=1;S.g2From=o.cut||null;S.g2Penalties={};S.g2PenaltyFrom='2026-12-01';
      S.planDayHistory=o.history;S.planDayHistoryApprox={};S.noSpend=o.noSpend;S.wkSeen=null;
      var before=g2(),goals=g2Goals(before),tip=weekTip(T,19);
      T=o.after;PI_C=null;
      var after=g2();S.g2Penalties=after.penalties;
      var repeated=g2(),laterTip=weekTip(T,10);
      return {before,after,repeated,goals,tip,laterTip};
    };\n`;
    if(!html.includes(MARKER))throw new Error('marker not found');
    await route.fulfill({response,body:html.replace(MARKER,hook+MARKER)});
  });
  await page.goto('/index.html');
  return page.evaluate(o=>window.__periodProbe(o),scenario);
}
const e=(date,amt,id='buy')=>({id,date,amt,acc:'m',type:'e',cat:'other'});
const r=(date,amt,link='none')=>({id:'refund',date,amt,acc:'m',type:'i',cat:'refund',for:link});
const dates=(n)=>Array.from({length:n},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'));
const week=['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'];
const history=days=>Object.fromEntries(days.map(day=>[day,100]));
for(const [label,refund,link,expected,earned] of [
  ['общий возврат в другом месяце той же недели',600,'none',400,true],
  ['привязанный возврат',600,'buy',400,true],
  ['полный возврат',1000,'none',0,true],
  ['возврат сверх траты',1200,'none',0,true],
  ['без возврата',0,'none',1000,false],
]){
  test(label,async({page})=>{
    const entries=[e(week[0],1000),...(refund?[r(week[4],refund,link)]:[])];
    const x=await probe(page,{before:week[6],after:'2027-01-04',entries,history:history(week),noSpend:week.slice(1).filter(d=>!entries.some(e=>e.date===d))});
    expect(x.goals.find(g=>g.t==='Неделя в плане')).toMatchObject({v:expected,of:700});
    expect(x.tip.html).toContain('Итог недели: '+(expected===1000?'1 000':String(expected))+' ₽');
    expect(x.laterTip.html).toContain('Итог недели: '+(expected===1000?'1 000':String(expected))+' ₽');
    if(refund&&link==='none')expect(x.tip.html).toContain('По категориям без общих возвратов');
    expect(x.before.weeks).toBe(0);
    expect(x.after.weeks).toBe(earned?1:0);
    expect(x.after.live-x.before.live).toBe(20+(earned?50:0));
    expect(x.after.penalties).toEqual(earned?{}:{[week[0]]:10});
    expect(x.repeated.weeks).toBe(x.after.weeks);
    expect(x.repeated.stars).toBe(x.after.stars);
    expect(x.repeated.penalties).toEqual(x.after.penalties);
    expect(x.after.days.find(d=>d.d===week[0]).st).toBe('over');
  });
}
test('общий январский возврат не уменьшает декабрьскую трату или закрытую неделю',async({page})=>{
  const days=dates(31),entries=[e('2026-12-21',1000),r('2027-01-04',900)];
  const x=await probe(page,{before:'2026-12-27',after:'2027-01-04',entries,history:history(days),noSpend:days.slice(20).filter(d=>d!=='2026-12-21')});
  expect(x.tip.html).toContain('Итог недели: 1 000 ₽');
  expect(x.after.weeks).toBe(0);
  expect(x.after.penalties['2026-12-21']).toBe(10);
});
test('месяц: 4000−2000=2000 из 3100, +200 только после закрытия, без дублей',async({page})=>{
  const days=dates(31),entries=[e(days[0],4000),r(days[1],2000)];
  const x=await probe(page,{before:days[30],after:'2027-01-01',entries,history:history(days),noSpend:days.slice(2)});
  expect(x.goals.find(g=>g.t==='Месяц в бюджете')).toMatchObject({v:2000,of:3100});
  expect(x.before.months).toBe(0);
  expect(x.after.months).toBe(1);
  expect(x.after.live-x.before.live).toBe(220); // +20 за завершившийся день без трат +200 за месяц
  expect(x.repeated.live).toBe(x.after.live);
});
test('неполный месяц сохраняет прежний порог подтверждённых дней',async({page})=>{
  const days=dates(31);
  const x=await probe(page,{before:days[30],after:'2027-01-01',entries:[e(days[0],4000),r(days[1],2000)],history:history(days),noSpend:days.slice(2,14)});
  expect(x.after.months).toBe(0);
});
