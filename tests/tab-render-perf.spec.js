const {test,expect}=require('@playwright/test');
// Count expensive full-ledger scans at the real navigation entry point instead
// of imposing hardware-dependent timing thresholds in CI.
test('navigation reuses equal reads within one view, not after a ledger edit',async({page})=>{
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',dayLimit:1200,planFrom:'2026-03-01',planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'m',name:'Карта',type:'main',start:100000}],incomes:[],recur:[],rules:[],carry:[],skips:[],entries:[{id:'e',type:'e',amt:100,date:'2027-01-02',cat:'other',acc:'m'}]};
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00Z'));
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const res=await route.fetch(),html=await res.text(),marker='})();\n/* Новая версия на сайте:';
    expect(html).toContain(marker);
    await route.fulfill({response:res,body:html.replace(marker,`
      window.navCounts={refs:[],bals:[]};
      const obr=buildRefLinks,oba=accountBalanceAt;
      buildRefLinks=function(d){if(currentViewReads())navCounts.refs.push(d);return obr.apply(this,arguments)};
      accountBalanceAt=function(a,d){if(currentViewReads())navCounts.bals.push(a.id+':'+d);return oba.apply(this,arguments)};
      window.correctFixture=()=>{S.entries.push({id:'re',type:'i',cat:'refund',for:'e',amt:60,date:'2027-01-04',acc:'m'});saveLocal()};
    `+marker)});
  });
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},seed);
  await page.goto('/index.html');
  const month=page.locator('.hero .stat').filter({hasText:'За месяц'}).locator('b');
  await expect(month).toHaveText(/100\s*₽/);
  const tab=async v=>{await page.evaluate(()=>{window.navCounts={refs:[],bals:[]}});await page.locator('#tabs [data-v="'+v+'"]').click();const {refs,bals}=await page.evaluate(()=>navCounts);expect(refs.length).toBeGreaterThan(0);expect(new Set(refs).size).toBe(refs.length);expect(new Set(bals).size).toBe(bals.length)};
  await tab('an'); await page.evaluate(()=>correctFixture()); await tab('home');
  await expect(month).toHaveText(/40\s*₽/);
  await expect(page.locator('.balrow .big')).toHaveText(/99\s*960\s*₽/);
  await tab('hist');await expect(page.locator('#hlist [data-id=e]').first()).toBeVisible();
  await tab('plan');await tab('home');await expect(month).toHaveText(/40\s*₽/);
});
