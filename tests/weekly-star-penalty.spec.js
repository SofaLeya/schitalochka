const {test,expect}=require('@playwright/test');
const KEY='podkopka-v1', days=['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'];
const history=Object.fromEntries(days.map(day=>[day,100]));
function expenses(n,amt){return days.slice(0,n).map((date,i)=>({id:'expense-'+i,date,amt,acc:'m',type:'e',cat:'cafe'}))}
async function boot(page,o={}){
 await page.setViewportSize({width:320,height:740});
 await page.clock.setFixedTime(new Date(2027,0,4,12));
 await page.route(url=>!/^(localhost|127\.0\.0\.1)$/.test(url.hostname),route=>route.abort());
 await page.addInitScript(({key,o,history,entries})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cur:'RUB',dayLimit:100,accounts:[{id:'m',name:'Основная карта',type:'main',start:8000}],entries,recur:[],incomes:[],rules:[],rare:[],g2Stars:40,g2L:2,g2PenaltyFrom:entries[0].date,planDayHistory:history,pet:{kind:'fluff',bg:'sun',head:'coin'},...o}));},{key:KEY,o,history,entries:expenses(4,400)});
 await page.route(/\/index\.html$/,async route=>{
   const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
   if(!html.includes(marker))throw new Error('test fixture marker not found');
   const hook="window.__penaltyTest=function(stars){var p=stars==null?g2ProgressFromState(S):{L:0,stars:stars};g2ProgressLift(p);g2ProgressLift(p);save();render()};\n";
   await route.fulfill({response,body:html.replace(marker,hook+marker)});
 });
 await page.goto('/index.html');
}
const state=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
const progress=page=>page.locator('.prog .midsum');
test('closed over-budget week costs 10 once; unlocked coin stays',async({page})=>{
 await boot(page);await expect(progress(page)).toContainText('130 ★');
 expect(await state(page)).toMatchObject({g2Stars:40,g2L:2,g2Penalties:{[days[0]]:10}});
 await page.reload();await expect(progress(page)).toContainText('130 ★');
 await page.locator('.monster [data-a=petPick]').click();const dialog=page.getByRole('dialog');
 await dialog.getByRole('tab',{name:'Наряд'}).click();await expect(dialog.locator('.otile[data-a=petAcc][data-v=coin]')).not.toHaveClass(/\blk\b/);
});
test('the exact weekly budget still earns +50',async({page})=>{
 await boot(page,{g2L:1,g2Stars:0,entries:expenses(4,175)});await expect(progress(page)).toContainText('110 ★');
 expect((await state(page)).g2Penalties||{}).toEqual({});
});
for(const [label,o] of [['no retroactive debit',{g2PenaltyFrom:null}],['fewer than four days',{entries:expenses(3,400)}],['unknown day plan',{planDayHistory:Object.fromEntries(days.slice(0,6).map(day=>[day,100]))}]]){
 test(label,async({page})=>{await boot(page,o);await expect(progress(page)).toContainText('120 ★');expect((await state(page)).g2Penalties||{}).toEqual({});});
}
test('balance stops at zero, no debt into a future good day',async({page})=>{
 await boot(page,{g2Stars:5,g2L:1,g2From:'2027-01-04'});await expect(progress(page)).toContainText('40 ★');expect((await state(page)).g2Penalties).toEqual({[days[0]]:5});
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.entries.push({id:'next',date:'2027-01-04',amt:20,acc:'m',type:'e',cat:'cafe'});localStorage.setItem(key,JSON.stringify(s));},KEY);
 await page.clock.setFixedTime(new Date(2027,0,5,12));await page.reload();await expect(progress(page)).toContainText('30 ★');
});
test('archived history keeps the debit and removing the plan keeps the unlocked hat',async({page})=>{
 await boot(page,{entries:[],g2Penalties:{[days[0]]:10}});await expect(progress(page)).toContainText('130 ★');
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));delete s.dayLimit;s.planCalc=null;localStorage.setItem(key,JSON.stringify(s));},KEY);await page.reload();
 await expect(page.locator('.prog')).toHaveCount(0);
 await page.locator('.monster [data-a=petPick]').click();const dialog=page.getByRole('dialog');
 await dialog.getByRole('tab',{name:'Наряд'}).click();await expect(dialog.locator('.otile[data-v=coin]')).not.toHaveClass(/\blk\b/);
 expect(await state(page)).toMatchObject({g2Stars:40,g2L:2,g2Penalties:{[days[0]]:10}});
});
test('copies of the same penalty merge once and later stars can unlock a new level',async({page})=>{
 await boot(page,{entries:[],g2Stars:169,g2L:2,g2Penalties:{[days[0]]:10}});await expect(progress(page)).toContainText('1 ★');
 await page.evaluate(()=>window.__penaltyTest(null));
 expect(await state(page)).toMatchObject({g2Stars:169,g2L:2,g2Penalties:{[days[0]]:10}});
 await page.evaluate(()=>window.__penaltyTest(170));
 await expect(progress(page)).toContainText('Уровень 3');
 expect(await state(page)).toMatchObject({g2Stars:170,g2L:3,g2Penalties:{[days[0]]:10}});
});
