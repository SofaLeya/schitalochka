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
    incomes:[],recur:[],rules:[],carry:[],skips:[],yrSeen:2026,noSpend:['2026-12-31'],pet:{kind:'slime',name:'Моя Слизь',hue:110,visualStyle:'flat'},entries};
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00+03:00'));
  await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),state);
  await page.setViewportSize({width:320,height:700});
  await page.goto('/index.html');
  const entry=page.locator('.monster-panel .year-recap');
  const recap=page.locator('#year-forest');
  await expect(entry).toBeVisible();
  const pet=page.locator('.monster-panel .mbox');
  await expect(pet).toHaveAttribute('data-m','joy');
  await expect(entry.locator('[data-stat]')).toHaveCount(0);
  await entry.locator('[data-a="yearOpen"]').click();
  await expect(recap).toBeVisible();
  await expect(recap.locator('.year-pet-name')).toHaveText('Моя Слизь');
  await expect(recap.locator('.year-pet .flat-sprite')).toBeVisible();
  await expect(recap.locator('.year-pet .flat-sprite')).toHaveAttribute('filter','url(#hr110)');
  // Independent expected: 1000+1400-300-200-800-150=950. Summing daily floors gives 1900;
  // summing monthly floors gives 1100. January's 400 refund must not retroactively enter either period.
  await expect(recap.locator('[data-stat="life"] b')).toHaveText(/950\s*₽/);
  await expect(recap).toContainText(/с 2 октября/i);
  await expect(recap.locator('[data-stat="savings"] b')).toHaveText(/370\s*₽/); // 600-230; jar-to-jar is neutral
  await expect(recap.locator('[data-stat="in-plan"] b')).toHaveText('6 дней'); // Nov 15 really spent 1200
  await expect(recap.locator('[data-stat="no-spend"] b')).toHaveText('5 дней');
  // October 700, November 400. December has only refunds, no positive life spending to rank.
  await expect(recap.locator('[data-stat="best-month"] b')).toHaveText('ноябрь');
  await expect(recap.locator('#year-forest-title')).toHaveText('Твой 2026 ✨');
  await expect(recap.locator('.year-recap-stat')).toHaveCount(5);
  for(const row of await recap.locator('.year-recap-stat').all()){
    await row.scrollIntoViewIfNeeded();
    const rb=await row.boundingBox(), vb=await row.locator('b').boundingBox();
    expect(vb.x+vb.width).toBeLessThanOrEqual(rb.x+rb.width+1);
  }
  await recap.locator('[data-a="yrOk"]').click();
  await expect(recap).toBeHidden();
  await expect(entry).toHaveCount(0);
  await expect(pet).not.toHaveAttribute('data-m','joy');
});


test('annual report without a pet is optional, scrollable and returns to wallet',async({page})=>{
  const entries=Array.from({length:30},(_,i)=>({id:'s'+i,type:'e',amt:100,date:'2026-12-'+String(i+1).padStart(2,'0'),cat:'other',acc:'m'}));
  const state={v:1,setup:1,onb:1,simple:true,unameAsked:1,planAsked:1,nopet:true,yrClosedSeen:2026,g2L:1,cur:'RUB',dayLimit:500,planFrom:'2026-12-01',accounts:[{id:'m',type:'main',start:9000,name:'Карта'}],entries,incomes:[],recur:[],rules:[]};
  await page.clock.setFixedTime(new Date('2027-01-02T15:00:00+03:00'));
  await page.setViewportSize({width:390,height:844});
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('marker missing');
    await route.fulfill({response,body:html.replace(marker,'window.__yearCalls=0;var originalYearTip=yearTip;yearTip=function(...args){window.__yearCalls++;return originalYearTip.apply(this,args)};\n'+marker)});
  });
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},state);
  await page.goto('/index.html');
  const dialog=page.locator('#year-forest');
  const entry=page.getByRole('button',{name:'Посмотреть итоги'});
  await expect(entry).toBeVisible(); await expect(dialog).toBeHidden();
  expect(await page.evaluate(()=>window.__yearCalls)).toBe(0);
  await entry.click(); await expect(dialog).toBeVisible();
  expect(await page.evaluate(()=>window.__yearCalls)).toBe(1);
  await expect(dialog.locator('.year-pet')).toHaveCount(0);
  await expect(dialog.locator('[data-stat="savings"] b')).toHaveText('0 ₽');
  const trail=dialog.locator('.year-trail');
  expect(await trail.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth===el.clientWidth)).toBe(true);
  await trail.evaluate(el=>el.scrollTop=el.scrollHeight);
  await expect(dialog.locator('.year-path-label')).toHaveText('3 / 3');
  await dialog.getByRole('button',{name:'В кошелёк'}).click();await expect(dialog).toBeHidden();
  await expect(entry).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).yrClosedSeen)).toBe(2026);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).yrForestClosedYears)).toBeUndefined();
});
