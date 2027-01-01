const { test, expect } = require('@playwright/test');
test.use({ timezoneId: 'Europe/Moscow' });

test('annual recap: refunds across days/months, year boundary and net saving transfers', async ({page}) => {
  const purchase = (id,date,amt) => ({id,type:'e',cat:'other',acc:'main',date,amt});
  const refund = (id,date,amt,link) => ({id,type:'i',cat:'refund',acc:'main',date,amt,for:link});
  const move = (id,date,amt,from,to) => ({id,type:'t',date,amt,from,to});
  const oct='2026-10-02', nov='2026-11-15', jan='2027-01-01';
  const entries = [
    purchase('coat',oct,1000), refund('coat-return','2026-10-03',300,'coat'),
    refund('uncategorized','2026-11-05',800,'none'), purchase('bag',nov,1400),
    refund('bag-return','2026-12-02',200,'bag'), refund('other-return','2026-12-10',150,'none'),
    move('deposit',oct,600,'main','jar'), move('withdraw',nov,230,'jar','main'),
    move('internal',nov,50,'jar','jar2'),
    purchase('next-buy',jan,9999), refund('next-refund',jan,400,'coat'),
    // Enough genuine entries to trigger the recap, with no change to life expenses or day count.
    ...Array.from({length:24},(_,i)=>({id:'salary'+i,type:'i',cat:'other',date:oct,amt:1,acc:'main'}))
  ];
  const dates=[oct,'2026-10-03','2026-11-05',nov,'2026-12-02','2026-12-10','2026-12-31'];
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',
    dayLimit:1000,planFrom:oct,planDayHistory:Object.fromEntries(dates.map(d=>[d,1000])),
    accounts:[{id:'main',name:'Карта',type:'main',start:50000},{id:'jar',name:'Цель',type:'save',start:0},{id:'jar2',name:'Запас',type:'save',start:0}],
    incomes:[],recur:[],rules:[],carry:[],skips:[],yrSeen:2026,noSpend:['2026-12-31'],entries};
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00+03:00'));
  await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
  await page.setViewportSize({width:320,height:700});
  await page.goto('/index.html');
  const recap=page.locator('.monster-panel .bub').filter({has:page.locator('[data-a="yrOk"]')});
  await expect(recap).toBeVisible();
  // New Year's greeting has its own mood even when today's plan is exceeded.
  const pet=page.locator('.monster-panel .mbox');
  await expect(pet).toHaveAttribute('data-m','joy');
  const details=recap.locator('details.year-recap-details');
  await expect(details).not.toHaveAttribute('open','');
  await expect(details.locator('div')).toBeHidden();
  const collapsedHeight=(await recap.boundingBox()).height;
  await details.locator('summary').click();
  await expect(details.locator('div')).toBeVisible();
  expect((await recap.boundingBox()).height).toBeGreaterThan(collapsedHeight);
  // Independent expected: 1000+1400-300-200-800-150=950. Summing daily floors gives 1900;
  // summing monthly floors gives 1100. January's 400 refund must not retroactively enter either period.
  await expect(recap).toContainText(/на жизнь[^,.:;]*\b950\s*₽/i);
  await expect(recap).toContainText(/с 2 октября/i);
  await expect(recap).toContainText(/копилк[^.:;]*370\s*₽/i); // 600-230; jar-to-jar is neutral
  await expect(recap).toContainText(/в плане\s*6\s*д/i); // Nov 15 really spent 1200
  await expect(recap).toContainText(/без трат(?: на жизнь)?\s*5\s*д/i);
  // October 700, November 400. December has only refunds, no positive life spending to rank.
  await expect(recap).toContainText(/экономн[^.]*ноябрь/i);
  await recap.locator('[data-a="yrOk"]').click();
  await expect(recap).toHaveCount(0);
  await expect(pet).not.toHaveAttribute('data-m','joy');
});
