const { test, expect } = require('@playwright/test');
test('почасовой оклад без даты найма: полная норма пятидневки без календарных исключений',async({page})=>{
  await page.clock.setFixedTime(new Date(2027,6,1,12));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,'window.__salary=()=>incomeRowsForPeriod("2027-07").map(r=>({name:r.name,amt:r.amt}));\n'+marker)});
  });
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
  await page.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('podkopka-v1'));
    const source={kind:'tk',planMode:'auto',freq:'twice',basis:'month',amount:62000,net:true,tax:0,calendar:'none',shift:false,method:'hours',days:[1,2,3,4,5],hours:8,dates:[15,30],payrollSchedule:'dateOrder',share:50,start:'2025-01-01'};
    Object.assign(d,{demo:false,simple:false,planFrom:'2027-07-01',unameAsked:1,incomes:[
      {id:'a',name:'Без даты',amt:62000,day:15,source},
      {id:'b',name:'С датой',amt:62000,day:15,source:{...source,workStart:'2025-01-01'}},
      {id:'c',name:'Новый',amt:62000,day:15,source:{...source,workStart:'2027-07-16'}}
    ],entries:[],rules:[],recur:[],carry:[]});
    localStorage.setItem('podkopka-v1',JSON.stringify(d));
  });
  await page.reload();
  const rows=await page.evaluate(()=>window.__salary());
  expect(rows.filter(r=>r.name.startsWith('Без даты')).map(r=>r.amt)).toEqual([31000,31000]);
  expect(rows.filter(r=>r.name.startsWith('С датой')).map(r=>r.amt)).toEqual([31000,31000]);
  expect(rows.filter(r=>r.name.startsWith('Новый')).map(r=>r.amt)).toEqual([31000]);
  await page.click('[data-a=tab][data-v=plan]');
  await page.click('[data-a=ptab][data-v=m]');
  const salary=page.locator('.row').filter({has:page.locator('[data-a=editPlan][data-id=a]')});
  await expect(salary.filter({hasText:'Без даты'})).toHaveCount(2);
  await expect(salary.filter({hasText:'Без даты'}).first()).toContainText(/31\s*000/);
  await expect(salary.filter({hasText:'Без даты'}).last()).toContainText(/31\s*000/);
});

test('перенос рабочего дня 20 февраля относится только к календарю РФ',async({page})=>{
  await page.clock.setFixedTime(new Date(2027,1,1,12));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,`window.__salaryFeb=()=>{
      const base={gross:62000,tax:0,mode:'hours',days:[1,2,3,4,5],hours:8,stdHours:8,ownHours:false,earningYM:'2027-02'};
      return ['none','ru'].map(calendar=>['first','second'].map(part=>payrollExpected({id:'i',payroll:{...base,calendar,part}},'2027-02')));
    };\n`+marker)});
  });
  await page.goto('/index.html');
  // Обычная пятидневка: 11+9 рабочих дней; РФ: 88+63 часа.
  expect(await page.evaluate(()=>window.__salaryFeb())).toEqual([[34100,27900],[36132,25868]]);
});
