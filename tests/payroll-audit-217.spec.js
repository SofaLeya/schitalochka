const {test,expect}=require('@playwright/test');
const job={kind:'tk',planMode:'auto',basis:'month',freq:'twice',amount:100000,dates:[10,25],payrollSchedule:'dateOrder',method:'fixed',share:40,net:true,tax:0,calendar:'ru',shift:false,start:'2026-01-01',days:[1,2,3,4,5],restPolicy:'paidLeave',acc:'m'};
const state=(p={},extra={})=>({v:1,setup:1,onb:1,simple:false,unameAsked:1,planAsked:1,demo:false,cur:'RUB',ui:{vacYear:2027},accounts:[{id:'m',name:'Карта',type:'main',start:0}],entries:[],incomes:[{id:'job',name:'Маяк',source:{...job,...p}}],recur:[],rules:[],periods:[],mrate:{EUR:100},rucal:{},...extra});
async function open(page,s,date='2027-01-12'){
 await page.clock.setFixedTime(new Date(date+'T12:00:00Z'));
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async r=>{let response=await r.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';expect(html).toContain(marker);await r.fulfill({response,body:html.replace(marker,()=>`window.payProbe={
  rows:m=>incomeRows(m).map(r=>({key:payKey(r),slot:r.slot,date:r.scheduled,n:incomeNativeExpected(r,r.sourceYM),b:incomeBaseExpected(r,r.sourceYM),received:incomeReceived(r,r.sourceYM).length,closed:incomeOccurrenceClosed(r,m),vac:!!r.vacPay})),
  forecast:m=>cashGapCollect(60).ev.filter(r=>r.kind==='in'&&r.date.slice(0,7)===m).map(r=>[r.date,r.amt]),
  carry:d=>futureCarryTargets(d).map(t=>t.key), impact:p=>vacPaymentImpact(p), avg:()=>avgMonthIncInfoForSource(S.incomes[0],T),
  dateFor:from=>vacPayDate(from),preview:()=>{closeSheet(true);tab='plan';itab='vac';render()}, dates:from=>[vacPayDate(from),perEst({kind:'vac',from:from,to:from}).payDate]
 };\n`+marker)});});await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},s);
 await page.goto('/index.html');await page.waitForFunction(()=>window.payProbe);
}
for(const [mode,value] of [['pct',40],['fixed',20000]]){
 test('полставки: '+mode+' при отсутствии необязательной даты приёма',async({page})=>{
  await open(page,state({amount:50000,rateShare:.5,fullRateSalary:100000,hours:4,method:'hours',advance:{mode,value}}));
  const rows=await page.evaluate(()=>payProbe.rows('2027-01'));
  expect(rows.map(r=>r.n)).toEqual([20000,30000]);
 });
}
test('две выплаты одного работодателя: факт первой не блокирует вторую и её раскладку',async({page})=>{
 const e={id:'first',type:'i',cat:'salary',date:'2027-01-10',payYm:'2027-01',amt:40000,iid:'job',acc:'m'};
 await open(page,state({}, {entries:[e]}));
 expect(await page.evaluate(()=>payProbe.rows('2027-01').map(r=>r.received))).toEqual([1,0]);
 expect(await page.evaluate(()=>payProbe.forecast('2027-01'))).toContainEqual(['2027-01-25',60000]);
 expect(await page.evaluate(()=>payProbe.carry('2027-01-11'))).toContain('job@2027-01#1');
 await page.locator('[data-a=tab][data-v=plan]').click();await page.getByRole('button',{name:'Доходы',exact:true}).click();
 await page.locator('[data-a=incMonthDetail]').click();
 await page.locator('.income-payment').filter({has:page.getByRole('button',{name:'Пришло',exact:true})}).getByRole('button',{name:'Пришло',exact:true}).click();
 await page.locator('.dlg input').fill('60000');await page.locator('.dlg .yes').click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).entries.map(e=>e.amt))).toEqual([40000,60000]);
 await page.reload();expect(await page.evaluate(()=>payProbe.rows('2027-01').map(r=>r.received))).toEqual([1,1]);
});
const leave=(d,kind='vac')=>({id:'holiday',from:d,to:d,kind,status:'planned',sourceIds:['job'],policies:{job:kind==='vac'?'paidLeave':'prorate'}});
for(const hist of [true,false]){
 test('отпускные в EUR: '+(hist?'с историей':'плановая оценка'),async({page})=>{
  const entries=hist?['2026-10','2026-11','2026-12'].flatMap(m=>[10,25].map((d,i)=>({id:m+d,type:'i',cat:'salary',date:m+'-'+d,amt:50000,oc:'EUR',oa:500,acc:'m',iid:i?'job~slot1':'job',payYm:m}))):[];
  await open(page,state({cur:'EUR',amount:1000},{entries,periods:[leave('2027-02-15')]}));
  const avg=await page.evaluate(()=>payProbe.avg()),row=(await page.evaluate(()=>payProbe.rows('2027-02'))).find(r=>r.vac);
  expect(avg).toMatchObject({am:1000,fromPlan:!hist});expect(row).toMatchObject({n:34.13,b:3413});
  await page.evaluate(()=>payProbe.preview());await page.locator('.vac-period [data-a=vacMore]').first().click();await expect(page.locator('#ov .vac-panel').filter({hasText:'Отпускные'})).toContainText(/3\s400\s*₽/);
 });
}
test('перенесённая рабочая суббота уменьшает именно вторую выплату',async({page})=>{
 const p=leave('2027-02-20','unpaid');await open(page,state({}, {periods:[p]}));
 expect(await page.evaluate(()=>payProbe.rows('2027-02').map(r=>r.n))).toEqual([40000,54700]);
 expect((await page.evaluate(p=>payProbe.impact(p),p)).diff).toBe(-5300);
});
test('дата отпускных не попадает в длинную цепочку праздников',async({page})=>{
 await open(page,state({}, {periods:[leave('2027-01-13')]}));
 expect(await page.evaluate(()=>payProbe.dates('2027-01-13'))).toEqual(['2026-12-30','2026-12-30']);
 expect((await page.evaluate(()=>payProbe.rows('2026-12'))).find(r=>r.vac).date).toBe('2026-12-30');
 expect(await page.evaluate(()=>[null,'2027-02-31',''].map(payProbe.dateFor))).toEqual(['','','']);
});

test('ключ периода и перенесённый заработок: декабрьская запись только для первого январского слота',async({page})=>{
 const e={id:'early',type:'i',cat:'salary',date:'2026-12-30',payYm:'2027-01',amt:40000,iid:'job@2027-01#0',acc:'m'};
 await open(page,state({shift:true},{entries:[e]}));
 expect(await page.evaluate(()=>payProbe.rows('2026-12').filter(r=>r.received).map(r=>r.key))).toEqual(['job@2027-01#0']);
 expect(await page.evaluate(()=>payProbe.rows('2027-01').filter(r=>r.slot===1).map(r=>r.received))).toEqual([0]);
});
test('частичная ставка с налогом и давней датой найма: 100000 × 0,5 × 0,87 = 43500',async({page})=>{
 await open(page,state({net:false,tax:13,rateShare:.5,fullRateSalary:100000,hours:4,method:'hours',workStart:'2026-01-01',advance:{mode:'pct',value:40}}));
 expect(await page.evaluate(()=>payProbe.rows('2027-01').map(r=>r.n))).toEqual([17400,26100]);
});
test('старая история без исходной валютной суммы не становится заработком в EUR',async({page})=>{
 const entries=['2026-10','2026-11','2026-12'].map(m=>({id:m,type:'i',cat:'salary',date:m+'-25',amt:86000,acc:'m',iid:'job~slot1',payYm:m}));
 await open(page,state({cur:'EUR',amount:1000},{entries,periods:[leave('2027-02-15')]}));
 expect(await page.evaluate(()=>payProbe.avg())).toMatchObject({am:1000,fromPlan:true,n:0});
 expect((await page.evaluate(()=>payProbe.rows('2027-02'))).find(r=>r.vac)).toMatchObject({n:34.13,b:3413});
});
test('старый общий iid у недельного графика: оставляет оплаченной только одну неделю',async({page})=>{
 const inc=(d)=>({id:'legacy',type:'i',cat:'salary',date:d,payYm:'2027-01',amt:1000,iid:'job',acc:'m'});
 await open(page,state({kind:'ip',freq:'weekly',basis:'payment',amount:1000,start:'2027-01-01',shift:false},{entries:[inc('2027-01-15')]}));
 expect(await page.evaluate(()=>payProbe.rows('2027-01').filter(r=>r.received).map(r=>r.date))).toEqual(['2027-01-15']);
});
test('старый id с номинальной датой, без payYm: поздний приход надёжно относится к исходному месяцу после изменения переноса',async({page})=>{
 const e={id:'late',type:'i',cat:'salary',date:'2027-02-01',amt:40000,iid:'job~2027-01-10',acc:'m'};
 await open(page,state({shift:false},{entries:[e]}));
 expect(await page.evaluate(()=>['2027-01','2027-02'].flatMap(m=>payProbe.rows(m).filter(r=>r.received).map(r=>r.key)))).toEqual(['job@2027-01#0']);
});

test('два недельных начисления перенесены на одну дату: голый старый ID не закрывает ни одно',async({page})=>{
 const e={id:'legacy',type:'i',cat:'salary',date:'2026-12-30',payYm:'2027-01',amt:1000,iid:'job',acc:'m'};
 await open(page,state({kind:'ip',freq:'weekly',basis:'payment',amount:1000,start:'2027-01-01',shift:true},{entries:[e]}));
 const shifted=await page.evaluate(()=>payProbe.rows('2026-12').filter(r=>r.date==='2026-12-30'));
 expect(shifted).toHaveLength(2);expect(shifted.map(r=>r.received)).toEqual([0,0]);
});
test('старое имя второго слота и поздний факт в своём месяце не закрывают другие периоды',async({page})=>{
 const e={id:'late',type:'i',cat:'salary',date:'2027-01-28',amt:60000,iid:'old-remainder',acc:'m'};
 await open(page,state({secondId:'old-remainder'},{entries:[e]}));
 expect(await page.evaluate(()=>['2026-12','2027-01','2027-02'].flatMap(m=>payProbe.rows(m).filter(r=>r.received).map(r=>r.key)))).toEqual(['job@2027-01#1']);
});
