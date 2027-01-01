const {test,expect}=require('@playwright/test');
const KEY='podkopka-v1';
test.use({timezoneId:'Europe/Moscow'});
const buy=(id,amt,date,extra={})=>({id,amt,date,type:'e',cat:'conn',acc:'m',note:id,...extra});
const entries=[
  buy('actual',100,'2026-12-10'),
  buy('future',900,'2026-12-11'),
  buy('jan',2000,'2027-01-03'),
];
async function open(page,simple,rows=entries){
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00+03:00'));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.addInitScript(({key,simple,rows})=>{
    if(localStorage.getItem(key))return;
    localStorage.setItem(key,JSON.stringify({
      v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple,nopet:true,cur:'RUB',
      dayLimit:200,planFrom:'2026-12-01',planHistRestored:1,planHistRestoreRev:5,
      accounts:[{id:'m',name:'Карта',type:'main',start:5000}],entries:rows,
      incomes:[],rules:[],recur:[],rare:[]
    }));
  },{key:KEY,simple,rows});
  await page.goto('/index.html');
}
const tile=(page,title)=>page.locator('.hero .stat').filter({has:page.locator('.lbl',{hasText:title})}).locator('b');
const tab=(page,name)=>page.locator('#tabs [data-v="'+name+'"]').click();
const overview=(page)=>page.locator('section.card').filter({has:page.getByRole('heading',{name:'Все расходы'})}).locator('.ux-value');
const category=page=>page.locator('[data-a=catHist][data-v=conn]');
const review=page=>page.locator('.card').filter({has:page.getByRole('heading',{name:'🔍 Разбор месяца'})});
const money=(n)=>new RegExp('^'+String(n).replace(/(\d)(?=(\d{3})+$)/g,'$1[\\s\\u00a0\\u202f]?')+'[\\s\\u00a0\\u202f]₽$');
for(const simple of [true,false]){
  test(`текущий факт, история и наступление даты (${simple?'простой':'полный'})`,async({page})=>{
    await open(page,simple);
    await expect(tile(page,'За месяц')).toHaveText(money(100));
    await expect(tile(page,'В среднем')).toHaveText(money(10));
    await expect(page.locator('.balrow .big')).toHaveText(money(4900));
    await tab(page,'an');
    await expect(overview(page)).toHaveText(money(100));
    await expect(review(page)).toContainText(/Потрачено\s*100 ₽/);
    await expect(page.locator('[data-summary=future-entries]')).toBeVisible();
    await page.locator('[data-a=analysisSection][data-v=trend]').click();
    const chart=page.locator('svg[aria-label="Расходы по дням месяца"]');
    await expect(chart.locator('rect[data-a=dayHist][data-v="2026-12-10"]')).toHaveCount(1);
    await expect(chart.locator('rect[data-a=dayHist][data-v="2026-12-11"]')).toHaveCount(0);
    // The eleventh day's actual column is empty, not merely disabled.
    await expect(chart.locator('rect:not([data-a])').nth(10)).toHaveAttribute('height','0.0');
    await page.locator('[data-a=analysisSection][data-v=categories]').click();
    await expect(category(page).locator('.amt')).toHaveText(money(100));
    await category(page).click();
    await expect(page.locator('#hlist [data-id=actual]')).toBeVisible();
    await expect(page.locator('#hlist [data-id=future]')).toHaveCount(0);
    // Обычная история по-прежнему содержит будущую запись.
    await tab(page,'hist');
    await expect(page.locator('#hlist [data-id=future]')).toBeVisible();
    expect((await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY)).entries).toHaveLength(3);
    await page.clock.setFixedTime(new Date('2026-12-11T12:00:00+03:00'));
    await page.reload();
    await expect(tile(page,'За месяц')).toHaveText(money(1000));
    await expect(tile(page,'В среднем')).toHaveText(money(91));
    await expect(page.locator('.balrow .big')).toHaveText(money(4000));
    await tab(page,'an');
    await expect(overview(page)).toHaveText(money(1000));
    await expect(page.locator('[data-summary=future-entries]')).toHaveCount(0);
  });
}
test('явно выбранный будущий месяц не выдаёт факт, но записи доступны в истории и TXT',async({page})=>{
  await open(page,true);
  await tab(page,'an');
  await page.locator('[data-a=mnext]').click();
  await expect(page.getByText('Этот месяц ещё не наступил. Фактических итогов пока нет.')).toBeVisible();
  await expect(page.locator('[data-summary=future-entries]')).toBeVisible();
  await expect(overview(page)).toHaveCount(0);
  await page.locator('[data-a=export]').click();
  const txt=await page.locator('#ex_out').inputValue();
  expect(txt).toContain('2000');
  expect(txt).toContain('Траты по дневному плану (с учётом привязанных и ожидаемых возвратов): 0.');
  expect(txt).toContain('В выгрузке есть записи с будущей датой.');
});
test('будущий возврат не уменьшает факт до своей даты, прошлый месяц не меняется',async({page})=>{
  await open(page,true,[buy('nov',300,'2026-11-30'),buy('actual',100,'2026-12-10'),buy('refund',60,'2026-12-11',{type:'i',cat:'refund',for:'actual'})]);
  await expect(tile(page,'За месяц')).toHaveText(money(100));
  await tab(page,'an');
  await expect(overview(page)).toHaveText(money(100));
  await page.locator('[data-a=mprev]').click();
  await expect(overview(page)).toHaveText(money(300));
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00+03:00'));
  await page.reload();
  await expect(tile(page,'За месяц')).toHaveText(money(40));
  await expect(page.locator('.balrow .big')).toHaveText(money(4660));
});
