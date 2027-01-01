const {test,expect}=require('@playwright/test');
test('offline navigation, offscreen days and time/profile changes',async({page,context})=>{
const state={v:1,setup:1,onb:1,simple:false,unameAsked:1,planAsked:1,cur:'RUB',dayLimit:1200,planFrom:'2026-03-01',planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'m',name:'Карта',type:'main',start:100000}],incomes:[],recur:[],rules:[],carry:[],skips:[],entries:Array.from({length:64},(_,i)=>({id:'s'+i,date:new Date(Date.UTC(2027,0,20-i)).toISOString().slice(0,10),type:'e',cat:'other',amt:10,acc:'m'}))};
await page.clock.setFixedTime(new Date('2027-01-19T13:00:00Z'));await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},state);await page.goto('/index.html');
const month=page.locator('.hero .stat').filter({hasText:'За месяц'}).locator('b');
await expect(month).toHaveText(/190\s*₽/);await context.setOffline(true);
await page.locator('#tabs [data-v=hist]').click();const late=page.locator('#hlist [data-id=s45]').first();await late.scrollIntoViewIfNeeded();await expect(late).toBeInViewport();await late.click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');
await page.locator('#tabs [data-v=home]').click();await expect(month).toHaveText(/190\s*₽/);
await page.clock.setFixedTime(new Date('2027-01-20T13:00:00Z'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await expect(month).toHaveText(/200\s*₽/);
await page.evaluate(()=>{let s=JSON.parse(localStorage.getItem('podkopka-v1'));s.entries[0].amt=60;const n=JSON.stringify(s);localStorage.setItem('podkopka-v1',n);window.dispatchEvent(new StorageEvent('storage',{key:'podkopka-v1',newValue:n}))});await expect(month).toHaveText(/250\s*₽/);
});
