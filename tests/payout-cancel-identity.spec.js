const { test, expect } = require('@playwright/test');
const receipt = (id, iid, date, payYm, amt) =>
  ({id, iid, date, ...(payYm ? {payYm} : {}), amt, acc:'a1', type:'i', cat:'salary', note:id});

async function start(page, rows) {
  await page.clock.setFixedTime(new Date(2027,0,25,12));
  await page.route(u => !['localhost','127.0.0.1'].includes(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text(), marker='})();\n/* Новая версия на сайте:';
    expect(html).toContain(marker);
    await route.fulfill({response,body:html.replace(marker,'window.__checkCancelBalance=balance;\n'+marker)});
  });
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
  await page.evaluate(rows => {
    const d=JSON.parse(localStorage.getItem('podkopka-v1'));
    Object.assign(d,{demo:false,simple:false,planFrom:'2026-12-01',unameAsked:1,
      accounts:[{id:'a1',name:'Карта',type:'main',start:0}],
      incomes:[{id:'a',name:'Основная',amt:10000,day:25,acc:'a1'},
               {id:'b',name:'Вторая',amt:500,day:25,acc:'a1'}],entries:rows,rules:[],recur:[],carry:[]});
    localStorage.setItem('podkopka-v1',JSON.stringify(d));
    localStorage.setItem('sch-fold',JSON.stringify({markedMonth:false}));
  },rows);
  await page.reload();
  await page.click('[data-a=tab][data-v=plan]');
  await page.click('[data-a=ptab][data-v=m]');
}
const state = page => page.evaluate(() => ({
  balance:window.__checkCancelBalance(),
  entries:JSON.parse(localStorage.getItem('podkopka-v1')).entries.map(e=>e.id).sort()
}));
const button=page=>page.locator('button[data-a=toggle][data-k=i][data-id=a]').filter({hasText:'Отменить'});
for(const prior of ['2027-01-05','2026-12-25']){
  const old=prior==='2026-12-25';
  test(old?'отмена в декабрьском календаре при сегодняшнем январе':'поздняя декабрьская выплата не удаляется вместе с январской',async({page})=>{
    const dec=receipt('dec','a',prior,'2026-12',8000), jan=receipt('jan','a','2027-01-25','2027-01',10000);
    await start(page,[dec,jan,receipt('other','b','2027-01-25','2027-01',500)]);
    expect(await state(page)).toEqual({balance:18500,entries:['dec','jan','other']});
    if(old)await page.click('[data-a=planCalendarMonth][data-v="-1"]');
    await button(page).click();
    const expected={balance:old?10500:8500,entries:old?['jan','other']:['dec','other']};
    expect(await state(page)).toEqual(expected);
    await page.reload();
    expect(await state(page)).toEqual(expected);
    if(!old){
      await page.click('[data-a=tab][data-v=plan]');
      await page.click('[data-a=ptab][data-v=m]');
      await page.locator('button[data-a=toggle][data-k=i][data-id=a][data-v="2027-01"]').filter({hasText:'Пришло'}).click();
      await page.locator('.dlg input').fill('10000');
      await page.locator('.dlg .yes').click();
      const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).entries);
      expect(saved).toHaveLength(3);
      expect(saved.filter(e=>e.iid==='a'&&e.payYm==='2027-01')).toHaveLength(1);
      expect((await state(page)).balance).toBe(18500);
    }
  });
}
test('legacy: отменяется однозначная дата, а не все записи за месяц',async({page})=>{
  await start(page,[receipt('jan','a','2027-01-25',null,10000),receipt('ambiguous','a','2027-01-05',null,8000)]);
  await button(page).click();
  expect(await state(page)).toEqual({balance:8000,entries:['ambiguous']});
});
